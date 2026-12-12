-- M7: AI business planner and credit metering.
--
-- * projects gain the 'business_plan' type; its sections live in plan_sections (one row per
--   section, owner-only).
-- * Every AI request is metered in credits (1 credit = $0.001 of provider cost, ARCHITECTURE
--   §8). The monthly allowance comes from plans.limits.monthly_credits and is implicit: what
--   is left = allowance + the sum of this period's ledger deltas. No cron is needed.
-- * Requests reserve their worst-case cost first, then settle the actual cost (releasing the
--   rest) or are refunded in full when they fail. These functions are callable only by the
--   service role (the server), so users cannot settle or refund their own requests.

-------------------------------------------------------------------------------
-- Business plans
-------------------------------------------------------------------------------
alter table public.projects drop constraint projects_type_check;
alter table public.projects add constraint projects_type_check
  check (type in ('invoice', 'business_plan'));

create table public.plan_sections (
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  section_key text not null check (section_key ~ '^[a-z][a-z0-9_]{1,39}$'),
  content text not null default '' check (char_length(content) <= 30000),
  locked boolean not null default false,
  -- 'ai:<provider>/<model>@<prompt version>' or 'user'
  generated_by text check (generated_by is null or char_length(generated_by) <= 200),
  updated_at timestamptz not null default now(),
  primary key (project_id, section_key)
);

create index plan_sections_owner_idx on public.plan_sections (owner_id);

alter table public.plan_sections enable row level security;
revoke all on public.plan_sections from anon, authenticated;
grant select, delete on public.plan_sections to authenticated;
grant insert (project_id, section_key, content, locked, generated_by) on public.plan_sections to authenticated;
grant update (content, locked, generated_by) on public.plan_sections to authenticated;

create policy "Users read their own plan sections"
  on public.plan_sections for select to authenticated
  using ((select auth.uid()) = owner_id);

-- Sections can only be added to the user's own business plans.
create policy "Users add sections to their own business plans"
  on public.plan_sections for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = (select auth.uid()) and p.type = 'business_plan'
    )
  );

create policy "Users update their own plan sections"
  on public.plan_sections for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Users delete their own plan sections"
  on public.plan_sections for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- updated_at is the version manual edits are checked against (same idea as projects).
create trigger plan_sections_touch
  before update on public.plan_sections
  for each row execute function public.touch_project();

-- A plan has a fixed set of sections (ten today); the cap stops scripted row spam.
create or replace function public.enforce_plan_sections_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('plan_sections:' || new.project_id::text, 0));
  select count(*) into current_count from public.plan_sections where project_id = new.project_id;
  if current_count >= 20 then
    raise exception 'plan sections limit reached' using errcode = 'P0001', hint = 'plan_sections_limit';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_plan_sections_limit() from public, anon, authenticated;

create trigger plan_sections_enforce_limit
  before insert on public.plan_sections
  for each row execute function public.enforce_plan_sections_limit();

-- History learns about generated sections (which project only, never the text).
alter table public.activity_events drop constraint activity_events_kind_check;
alter table public.activity_events add constraint activity_events_kind_check
  check (kind in ('tool.used', 'project.created', 'project.edited', 'planner.section_generated'));

-------------------------------------------------------------------------------
-- Credits
-------------------------------------------------------------------------------
create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null check (feature ~ '^[a-z][a-z0-9_.]{1,59}$'),
  provider text not null check (char_length(provider) between 1 and 40),
  model text not null check (char_length(model) between 1 and 100),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  cost_microusd bigint check (cost_microusd >= 0),
  reserved_credits integer not null check (reserved_credits > 0),
  -- reserved while running; the amount actually charged once settled; 0 when refunded
  credits integer not null check (credits >= 0),
  status text not null check (status in ('reserved', 'succeeded', 'failed')),
  period_start timestamptz not null,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);

create index ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);

create table public.credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null,
  reason text not null check (reason in
    ('monthly_grant', 'ai_reserve', 'ai_settle', 'ai_refund', 'purchase', 'adjustment')),
  ref text check (ref is null or char_length(ref) <= 200),
  period_start timestamptz not null,
  created_at timestamptz not null default now()
);

create index credit_ledger_user_period_idx on public.credit_ledger (user_id, period_start);

alter table public.ai_usage enable row level security;
alter table public.credit_ledger enable row level security;
revoke all on public.ai_usage, public.credit_ledger from anon, authenticated;
grant select on public.ai_usage, public.credit_ledger to authenticated;

create policy "Users read their own AI usage"
  on public.ai_usage for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users read their own credit ledger"
  on public.credit_ledger for select to authenticated
  using ((select auth.uid()) = user_id);

-- The allowance period: the paid plan's current billing period, otherwise the calendar
-- month (UTC). A new period starts with the full allowance.
create or replace function public.credit_period(user_id uuid)
returns table (period_start timestamptz, period_end timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  plan text := public.user_plan_id(credit_period.user_id);
  month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
begin
  if plan <> 'free' then
    return query
      select s.current_period_start, s.current_period_end
      from public.subscriptions s
      where s.user_id = credit_period.user_id
        and s.plan_id = plan
        and s.status in ('active', 'trialing', 'past_due')
        and s.current_period_start <= now()
        and s.current_period_end > now()
      order by s.current_period_start desc
      limit 1;
    if found then return; end if;
  end if;
  return query select month_start, month_start + interval '1 month';
end;
$$;

revoke execute on function public.credit_period(uuid) from public, anon, authenticated;
grant execute on function public.credit_period(uuid) to service_role;

-- What the user has left this period. Signed-in callers may only ask about themselves.
create or replace function public.ai_allowance(user_id uuid)
returns table (
  plan_id text,
  allowance integer,
  used integer,
  remaining integer,
  period_start timestamptz,
  period_end timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  plan text;
  cap integer;
  p_start timestamptz;
  p_end timestamptz;
  spent integer;
begin
  if auth.uid() is not null and auth.uid() <> ai_allowance.user_id then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  plan := public.user_plan_id(ai_allowance.user_id);
  cap := coalesce(public.plan_limit(plan, 'monthly_credits'), 0);
  select cp.period_start, cp.period_end into p_start, p_end
    from public.credit_period(ai_allowance.user_id) cp;
  select coalesce(-sum(l.delta), 0)::integer into spent
    from public.credit_ledger l
    where l.user_id = ai_allowance.user_id and l.period_start = p_start;
  return query select plan, cap, greatest(spent, 0), greatest(cap - spent, 0), p_start, p_end;
end;
$$;

revoke execute on function public.ai_allowance(uuid) from public, anon;
grant execute on function public.ai_allowance(uuid) to authenticated, service_role;

-- Internal: returns a reservation's credits. Used for failures and abandoned requests.
create or replace function public.ai_refund_usage(usage_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  u public.ai_usage;
begin
  select * into u from public.ai_usage where id = usage_id and status = 'reserved' for update;
  if not found then return false; end if;
  update public.ai_usage set status = 'failed', credits = 0, settled_at = now() where id = usage_id;
  insert into public.credit_ledger (user_id, delta, reason, ref, period_start)
    values (u.user_id, u.reserved_credits, 'ai_refund', u.id::text, u.period_start);
  return true;
end;
$$;

revoke execute on function public.ai_refund_usage(uuid) from public, anon, authenticated;

-- Reserves the request's worst-case credits. Raises (hint ai_credits / ai_daily_cap) when the
-- allowance or the rolling 24-hour ceiling would be exceeded. Returns the ai_usage id.
create or replace function public.ai_reserve(
  user_id uuid,
  feature text,
  provider text,
  model text,
  credits integer,
  daily_cap integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  stale uuid;
  left_now integer;
  p_start timestamptz;
  today integer;
  usage_id uuid;
begin
  if credits is null or credits <= 0 then
    raise exception 'credits must be positive' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('credits:' || ai_reserve.user_id::text, 0));

  -- A request that never settled (the server stopped mid-stream) gives its credits back.
  for stale in
    select u.id from public.ai_usage u
    where u.user_id = ai_reserve.user_id and u.status = 'reserved'
      and u.created_at < now() - interval '10 minutes'
  loop
    perform public.ai_refund_usage(stale);
  end loop;

  select a.remaining, a.period_start into left_now, p_start
    from public.ai_allowance(ai_reserve.user_id) a;
  if left_now < credits then
    raise exception 'AI allowance used up' using errcode = 'P0001', hint = 'ai_credits';
  end if;

  select coalesce(sum(u.credits), 0)::integer into today
    from public.ai_usage u
    where u.user_id = ai_reserve.user_id
      and u.status in ('reserved', 'succeeded')
      and u.created_at > now() - interval '24 hours';
  if daily_cap is not null and today + credits > daily_cap then
    raise exception 'daily AI ceiling reached' using errcode = 'P0001', hint = 'ai_daily_cap';
  end if;

  insert into public.ai_usage
    (user_id, feature, provider, model, reserved_credits, credits, status, period_start)
    values (ai_reserve.user_id, ai_reserve.feature, ai_reserve.provider, ai_reserve.model,
            credits, credits, 'reserved', p_start)
    returning id into usage_id;
  insert into public.credit_ledger (user_id, delta, reason, ref, period_start)
    values (ai_reserve.user_id, -credits, 'ai_reserve', usage_id::text, p_start);
  return usage_id;
end;
$$;

revoke execute on function public.ai_reserve(uuid, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.ai_reserve(uuid, text, text, text, integer, integer) to service_role;

-- Records the actual usage and releases the unused part of the reservation. Charges at most
-- what was reserved. Returns the credits charged, or null if the request was already settled
-- or refunded (so a retry can never charge twice).
create or replace function public.ai_settle(
  usage_id uuid,
  input_tokens integer,
  output_tokens integer,
  cost_microusd bigint,
  credits integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  u public.ai_usage;
  charged integer;
begin
  select * into u from public.ai_usage where id = usage_id and status = 'reserved' for update;
  if not found then return null; end if;
  charged := least(greatest(coalesce(credits, 0), 0), u.reserved_credits);
  update public.ai_usage
    set status = 'succeeded',
        input_tokens = greatest(coalesce(ai_settle.input_tokens, 0), 0),
        output_tokens = greatest(coalesce(ai_settle.output_tokens, 0), 0),
        cost_microusd = greatest(coalesce(ai_settle.cost_microusd, 0), 0),
        credits = charged,
        settled_at = now()
    where id = usage_id;
  if u.reserved_credits > charged then
    insert into public.credit_ledger (user_id, delta, reason, ref, period_start)
      values (u.user_id, u.reserved_credits - charged, 'ai_settle', u.id::text, u.period_start);
  end if;
  return charged;
end;
$$;

revoke execute on function public.ai_settle(uuid, integer, integer, bigint, integer) from public, anon, authenticated;
grant execute on function public.ai_settle(uuid, integer, integer, bigint, integer) to service_role;

-- Refunds a failed request in full. Returns false if it was already settled or refunded.
create or replace function public.ai_fail(usage_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select public.ai_refund_usage(usage_id);
$$;

revoke execute on function public.ai_fail(uuid) from public, anon, authenticated;
grant execute on function public.ai_fail(uuid) to service_role;
