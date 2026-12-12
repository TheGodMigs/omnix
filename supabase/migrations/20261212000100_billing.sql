-- M6: Stripe billing. Customers, subscriptions and processed webhook events.
-- Rows are written only by the server with the service role (webhook, checkout); users can
-- read their own customer and subscription rows and nothing else. See ARCHITECTURE.md §3.4.

-------------------------------------------------------------------------------
-- billing_customers: one Stripe customer per user.
-------------------------------------------------------------------------------
create table public.billing_customers (
  user_id uuid primary key references auth.users on delete cascade,
  stripe_customer_id text not null unique check (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  created_at timestamptz not null default now()
);

alter table public.billing_customers enable row level security;
revoke all on public.billing_customers from anon, authenticated;
grant select on public.billing_customers to authenticated;

create policy "Users read their own billing customer"
  on public.billing_customers for select
  to authenticated
  using (user_id = (select auth.uid()));

-------------------------------------------------------------------------------
-- subscriptions: mirror of the user's Stripe subscriptions, re-fetched from Stripe on
-- every relevant webhook, so the row is the latest state whatever order events arrive in.
-------------------------------------------------------------------------------
create table public.subscriptions (
  id text primary key check (id ~ '^sub_[A-Za-z0-9]+$'),
  user_id uuid not null references auth.users on delete cascade,
  plan_id text not null references public.plans,
  stripe_price_id text not null,
  status text not null check (status in (
    'incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused'
  )),
  current_period_start timestamptz not null,
  current_period_end timestamptz not null,
  -- Scheduled to end (customer cancelled): it keeps its plan until cancel_at.
  cancel_at_period_end boolean not null default false,
  cancel_at timestamptz,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index subscriptions_user_id_idx on public.subscriptions (user_id);

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;

create policy "Users read their own subscriptions"
  on public.subscriptions for select
  to authenticated
  using (user_id = (select auth.uid()));

-------------------------------------------------------------------------------
-- stripe_events: webhook idempotency. processed_at stays null until handling succeeded,
-- so a failed attempt is retried by Stripe and a finished one is skipped.
-------------------------------------------------------------------------------
create table public.stripe_events (
  id text primary key check (id ~ '^evt_[A-Za-z0-9]+$'),
  type text not null check (char_length(type) between 1 and 100),
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

alter table public.stripe_events enable row level security;
revoke all on public.stripe_events from anon, authenticated;
-- No policies: only the service role (which bypasses RLS) touches this table.

-------------------------------------------------------------------------------
-- Plan resolution now reads subscriptions. A subscription grants its plan while active or
-- trialing, and while past_due for 7 days after the unpaid period started (F-9 grace).
-- Signed-in callers can only learn their own plan; server contexts with no auth.uid()
-- (cron, service role) can resolve anyone's. Several paid subscriptions: the highest wins.
-------------------------------------------------------------------------------
create or replace function public.user_plan_id(user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select s.plan_id
      from public.subscriptions s
      join public.plans p on p.id = s.plan_id
      where s.user_id = user_plan_id.user_id
        and (auth.uid() is null or auth.uid() = user_plan_id.user_id)
        and (
          s.status in ('active', 'trialing')
          or (s.status = 'past_due' and s.current_period_start > now() - interval '7 days')
        )
      order by p.sort_order desc
      limit 1
    ),
    'free'
  );
$$;

revoke execute on function public.user_plan_id(uuid) from public, anon;
grant execute on function public.user_plan_id(uuid) to authenticated;
