-- M3: favorites and activity history.

-------------------------------------------------------------------------------
-- Plan resolution. Everyone is on Free until subscriptions arrive (M6), which
-- replaces this function body. Used by limit checks below.
-------------------------------------------------------------------------------
create or replace function public.user_plan_id(user_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select 'free'::text;
$$;

create or replace function public.plan_limit(plan text, limit_key text)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  -- null = unlimited (a JSON null or a missing key both mean no cap)
  select (limits ->> limit_key)::integer from public.plans where id = plan;
$$;

revoke execute on function public.plan_limit(text, text) from public, anon;
grant execute on function public.plan_limit(text, text) to authenticated;
revoke execute on function public.user_plan_id(uuid) from public, anon;
grant execute on function public.user_plan_id(uuid) to authenticated;

-------------------------------------------------------------------------------
-- favorites: starred tools (projects join in M5).
-------------------------------------------------------------------------------
create table public.favorites (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('tool')),
  item_id text not null check (item_id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);

alter table public.favorites enable row level security;
revoke all on public.favorites from anon, authenticated;
grant select, insert, delete on public.favorites to authenticated;

create policy "Users read their own favorites"
  on public.favorites for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users add their own favorites"
  on public.favorites for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users remove their own favorites"
  on public.favorites for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Plan limit on favorites, enforced in the database (not only in the UI).
create or replace function public.enforce_favorites_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cap integer := public.plan_limit(public.user_plan_id(new.user_id), 'favorites');
  current_count integer;
begin
  if cap is null then
    return new;
  end if;
  -- Serialise concurrent inserts for the same user.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  select count(*) into current_count from public.favorites where user_id = new.user_id;
  if current_count >= cap then
    raise exception 'favorites limit reached (%)', cap using errcode = 'P0001', hint = 'favorites_limit';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_favorites_limit() from public, anon, authenticated;

create trigger favorites_enforce_limit
  before insert on public.favorites
  for each row execute function public.enforce_favorites_limit();

-------------------------------------------------------------------------------
-- activity_events: what happened, never file names or contents.
-------------------------------------------------------------------------------
create table public.activity_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('tool.used')),
  subject_type text check (subject_type in ('tool')),
  subject_id text check (subject_id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  meta jsonb not null default '{}'
    check (jsonb_typeof(meta) = 'object' and pg_column_size(meta) < 4096),
  created_at timestamptz not null default now()
);

create index activity_events_user_created_idx on public.activity_events (user_id, created_at desc);

alter table public.activity_events enable row level security;
revoke all on public.activity_events from anon, authenticated;
grant select, insert, delete on public.activity_events to authenticated;
-- Users cannot backdate events: created_at is not insertable.
revoke insert on public.activity_events from authenticated;
grant insert (kind, subject_type, subject_id, meta) on public.activity_events to authenticated;

create policy "Users read their own activity"
  on public.activity_events for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users record their own activity"
  on public.activity_events for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users clear their own activity"
  on public.activity_events for delete to authenticated
  using ((select auth.uid()) = user_id);
