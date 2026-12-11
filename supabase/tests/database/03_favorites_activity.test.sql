begin;
select plan(17);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');

-- Bob has a favorite and an event to prove isolation.
insert into public.favorites (user_id, item_type, item_id) values ('22222222-2222-2222-2222-222222222222', 'tool', 'qr-code');
insert into public.activity_events (user_id, kind, subject_type, subject_id) values
  ('22222222-2222-2222-2222-222222222222', 'tool.used', 'tool', 'qr-code');

select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'free', 'everyone is on Free until M6');
select is(public.plan_limit('free', 'favorites'), 20, 'Free favorites limit comes from the plans table');
select is(public.plan_limit('pro', 'favorites'), null, 'null means unlimited');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

-- Favorites
select lives_ok($$insert into public.favorites (item_type, item_id) values ('tool', 'merge-pdf')$$,
  'a user can star a tool (user_id defaults to auth.uid())');
select results_eq('select item_id from public.favorites', $$values ('merge-pdf')$$,
  'a user sees only their own favorites');
select throws_ok(
  $$insert into public.favorites (user_id, item_type, item_id) values ('22222222-2222-2222-2222-222222222222', 'tool', 'x')$$,
  '42501', null, 'a user cannot star on behalf of someone else');
select throws_ok($$insert into public.favorites (item_type, item_id) values ('tool', 'Bad Slug!')$$,
  '23514', null, 'item ids must be slugs');
delete from public.favorites where user_id = '22222222-2222-2222-2222-222222222222';

insert into public.favorites (item_type, item_id)
  select 'tool', 'tool-' || g from generate_series(1, 19) g;
select is((select count(*)::int from public.favorites), 20, 'a Free user can hold 20 favorites');
select throws_ok($$insert into public.favorites (item_type, item_id) values ('tool', 'one-too-many')$$,
  'P0001', 'favorites limit reached (20)', 'the 21st favorite is refused by the database');

-- Activity
select lives_ok(
  $$insert into public.activity_events (kind, subject_type, subject_id) values ('tool.used', 'tool', 'merge-pdf')$$,
  'a user can record their own activity');
select throws_ok(
  $$insert into public.activity_events (kind, subject_type, subject_id, created_at) values ('tool.used', 'tool', 'x', '2000-01-01')$$,
  '42501', null, 'a user cannot backdate activity');
select throws_ok(
  $$insert into public.activity_events (kind) values ('file.uploaded')$$,
  '23514', null, 'only known activity kinds are accepted');
select throws_ok(
  $$insert into public.activity_events (kind, meta) values ('tool.used', jsonb_build_object('blob', repeat('x', 5000)))$$,
  '23514', null, 'activity metadata is size-limited');
select throws_ok(
  $$update public.activity_events set subject_id = 'other'$$,
  '42501', null, 'activity cannot be edited');
select results_eq('select subject_id from public.activity_events', $$values ('merge-pdf')$$,
  'a user sees only their own activity');
delete from public.activity_events;

reset role;
select is((select count(*)::int from public.activity_events where user_id = '22222222-2222-2222-2222-222222222222'), 1,
  'clearing history does not touch other users');
select is((select count(*)::int from public.favorites where user_id = '22222222-2222-2222-2222-222222222222'), 1,
  'deleting favorites does not touch other users');

select * from finish();
rollback;
