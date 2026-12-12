-- M5: saved projects.
--
-- Only invoices exist as a project type for now; 'business_plan' joins with the AI
-- planner (M7). Every plan may save projects; the count is limited by plans.limits.projects
-- (null = unlimited, with an abuse cap of 1,000 per user).

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('invoice')),
  title text not null check (char_length(title) between 1 and 200 and title = btrim(title)),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  schema_version integer not null default 1 check (schema_version between 1 and 1000),
  search tsvector generated always as (to_tsvector('simple', title)) stored,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_data_size check (pg_column_size(data) < 1048576)
);

create index projects_owner_updated_idx on public.projects (owner_id, updated_at desc);
create index projects_search_idx on public.projects using gin (search);

alter table public.projects enable row level security;
revoke all on public.projects from anon, authenticated;
grant select, delete on public.projects to authenticated;
-- Owners cannot choose owner_id or timestamps: those come from defaults and triggers.
grant insert (type, title, data, schema_version) on public.projects to authenticated;
grant update (title, data, schema_version, archived_at) on public.projects to authenticated;

create policy "Users read their own projects"
  on public.projects for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Users create their own projects"
  on public.projects for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Users update their own projects"
  on public.projects for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Users delete their own projects"
  on public.projects for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- updated_at is the version used by autosave to detect edits from another tab or device.
create or replace function public.touch_project()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

revoke execute on function public.touch_project() from public, anon, authenticated;

create trigger projects_touch
  before update on public.projects
  for each row execute function public.touch_project();

-- Plan limit on saved projects (archived ones count: they are still stored).
create or replace function public.enforce_projects_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  cap integer := coalesce(
    public.plan_limit(public.user_plan_id(new.owner_id), 'projects'),
    1000
  );
  current_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('projects:' || new.owner_id::text, 0));
  select count(*) into current_count from public.projects where owner_id = new.owner_id;
  if current_count >= cap then
    raise exception 'projects limit reached (%)', cap using errcode = 'P0001', hint = 'projects_limit';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_projects_limit() from public, anon, authenticated;

create trigger projects_enforce_limit
  before insert on public.projects
  for each row execute function public.enforce_projects_limit();

-- Project search for the command palette. security invoker: RLS still applies, and the
-- owner filter is repeated so the index is used. Terms match as prefixes ("inv" finds
-- "Invoice 12"); anything that is not a letter or digit separates terms.
create or replace function public.search_user_content(q text, max_results integer default 8)
returns table (id uuid, type text, title text, updated_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  with terms as (
    select to_tsquery('simple', string_agg(term || ':*', ' & ')) as query
    from regexp_split_to_table(lower(left(coalesce(q, ''), 200)), '[^[:alnum:]]+') as term
    where term <> ''
  )
  select p.id, p.type, p.title, p.updated_at
  from public.projects p, terms
  where terms.query is not null
    and p.owner_id = (select auth.uid())
    and p.archived_at is null
    and p.search @@ terms.query
  order by ts_rank(p.search, terms.query) desc, p.updated_at desc
  limit least(greatest(coalesce(max_results, 8), 1), 20);
$$;

revoke execute on function public.search_user_content(text, integer) from public, anon;
grant execute on function public.search_user_content(text, integer) to authenticated;

-- Activity learns about projects. Titles are not copied into history: the list looks
-- them up, so renaming or deleting a project is reflected there.
alter table public.activity_events drop constraint activity_events_kind_check;
alter table public.activity_events add constraint activity_events_kind_check
  check (kind in ('tool.used', 'project.created', 'project.edited'));
alter table public.activity_events drop constraint activity_events_subject_type_check;
alter table public.activity_events add constraint activity_events_subject_type_check
  check (subject_type in ('tool', 'project'));
