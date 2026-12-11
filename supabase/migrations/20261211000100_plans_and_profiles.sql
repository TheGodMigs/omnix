-- M2: plan catalogue and user profiles.
-- Every table: RLS enabled, explicit grants (Supabase grants broad defaults on public tables),
-- policies keyed on (select auth.uid()). See ARCHITECTURE.md §4.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-------------------------------------------------------------------------------
-- plans: configurable pricing and limits. Public read; writes only via the
-- dashboard / service role. `limits` keys are validated by the app (zod).
-------------------------------------------------------------------------------
create table public.plans (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,31}$'),
  name text not null check (char_length(name) between 1 and 40),
  tagline text not null check (char_length(tagline) between 1 and 140),
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'usd' check (currency = 'usd'),
  stripe_price_id text unique,
  limits jsonb not null check (jsonb_typeof(limits) = 'object'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger plans_set_updated_at
  before update on public.plans
  for each row execute function public.set_updated_at();

alter table public.plans enable row level security;

revoke all on public.plans from anon, authenticated;
grant select on public.plans to anon, authenticated;

create policy "Active plans are readable by everyone"
  on public.plans for select
  to anon, authenticated
  using (is_active);

insert into public.plans (id, name, tagline, price_cents, limits, sort_order) values
  ('free', 'Free', 'Everyday tools and a first business plan.', 0,
   '{"projects": 3, "monthly_credits": 50, "history_days": 30, "favorites": 20,
     "batch_files": 1, "exports": ["markdown"], "support": "email"}', 0),
  ('plus', 'Plus', 'More room for side projects and steady AI use.', 799,
   '{"projects": 25, "monthly_credits": 600, "history_days": 365, "favorites": null,
     "batch_files": 20, "exports": ["markdown"], "support": "email"}', 1),
  ('pro', 'Pro', 'For founders running real work through OMNIX.', 1999,
   '{"projects": null, "monthly_credits": 2000, "history_days": null, "favorites": null,
     "batch_files": 100, "exports": ["markdown", "pdf", "docx"], "support": "priority-email"}', 2);

-------------------------------------------------------------------------------
-- profiles: one row per auth user, created by trigger.
-------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  avatar_path text check (avatar_path is null or char_length(avatar_path) <= 255),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  onboarding jsonb not null default '{}'
    check (jsonb_typeof(onboarding) = 'object' and pg_column_size(onboarding) < 8192),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
-- Column-level: users may edit only these fields (id, avatar_path, timestamps are protected).
grant update (display_name, theme, onboarding) on public.profiles to authenticated;

create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Create the profile when an auth user is created. Display name comes from sign-up
-- metadata, trimmed and capped; blank becomes null.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 80), '')
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
