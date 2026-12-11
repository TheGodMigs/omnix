begin;
select plan(9);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');

-- Inserted as the owner role so created_at can be backdated for the test.
insert into public.activity_events (user_id, kind, subject_type, subject_id, created_at) values
  ('11111111-1111-1111-1111-111111111111', 'tool.used', 'tool', 'recent', now() - interval '29 days'),
  ('11111111-1111-1111-1111-111111111111', 'tool.used', 'tool', 'expired', now() - interval '31 days'),
  ('22222222-2222-2222-2222-222222222222', 'tool.used', 'tool', 'bob-expired', now() - interval '45 days');

select ok(
  public.history_cutoff('11111111-1111-1111-1111-111111111111') between now() - interval '30 days 1 minute' and now() - interval '29 days 23 hours',
  'Free history is 30 days (from the plans table)');
select is(
  coalesce(now() - make_interval(days => public.plan_limit('pro', 'history_days')), '-infinity'::timestamptz),
  '-infinity'::timestamptz,
  'unlimited history maps to -infinity');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select results_eq('select subject_id from public.activity_events', $$values ('recent')$$,
  'events older than the plan allows are hidden at once');
select throws_ok('select public.purge_expired_activity()', '42501', null,
  'clients cannot run the purge');
reset role;

-- The local database may also hold rows from E2E runs, so check only this test's users.
select ok(public.purge_expired_activity() >= 2, 'the purge removes expired events for every user');
select is(
  (select count(*)::int from public.activity_events
    where user_id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')),
  1, 'recent events are kept');
select is(
  (select subject_id from public.activity_events where user_id = '11111111-1111-1111-1111-111111111111'),
  'recent', 'the kept event is the recent one');

select is((select count(*)::int from cron.job where jobname = 'purge-expired-activity'), 1,
  'the purge is scheduled nightly');
select is((select schedule from cron.job where jobname = 'purge-expired-activity'), '17 3 * * *',
  'at 03:17 UTC');

select * from finish();
rollback;
