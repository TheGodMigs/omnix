-- M4: activity history retention by plan (plans.limits.history_days; null = unlimited).

-- Oldest activity a user may see. '-infinity' when their plan keeps history forever.
create or replace function public.history_cutoff(uid uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    now() - make_interval(days => public.plan_limit(public.user_plan_id(uid), 'history_days')),
    '-infinity'::timestamptz
  );
$$;

revoke execute on function public.history_cutoff(uuid) from public, anon;
grant execute on function public.history_cutoff(uuid) to authenticated;

-- Reads stop at the cutoff immediately, even before the nightly purge runs.
drop policy "Users read their own activity" on public.activity_events;
create policy "Users read their own recent activity"
  on public.activity_events for select to authenticated
  using (
    (select auth.uid()) = user_id
    and created_at >= (select public.history_cutoff((select auth.uid())))
  );

-- Deletes events older than each owner's retention window. Not callable by clients.
create or replace function public.purge_expired_activity()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.activity_events e
  where e.created_at < public.history_cutoff(e.user_id);
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke execute on function public.purge_expired_activity() from public, anon, authenticated;

-- Nightly purge at 03:17 UTC.
create extension if not exists pg_cron;
grant usage on schema cron to postgres;
select cron.schedule('purge-expired-activity', '17 3 * * *', 'select public.purge_expired_activity()');
