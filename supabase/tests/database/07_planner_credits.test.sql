begin;
select plan(42);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');

insert into public.projects (id, owner_id, type, title) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'business_plan', 'Alice plan'),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'invoice', 'Alice invoice'),
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'business_plan', 'Bob plan');
insert into public.plan_sections (project_id, owner_id, section_key, content) values
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'market', 'Bob market');

---------------------------------------------------------------------------
-- Credits, as the server (no signed-in user).
---------------------------------------------------------------------------
select is((select allowance from public.ai_allowance('11111111-1111-1111-1111-111111111111')), 50,
  'Free has a 50-credit allowance');
select is((select period_start from public.ai_allowance('11111111-1111-1111-1111-111111111111')),
  date_trunc('month', now() at time zone 'utc') at time zone 'utc',
  'Free allowance periods are calendar months (UTC)');

create temp table ids (name text primary key, id uuid);
insert into ids values ('r1', public.ai_reserve('11111111-1111-1111-1111-111111111111', 'planner.section', 'fake', 'm', 10, 400));
select is((select remaining from public.ai_allowance('11111111-1111-1111-1111-111111111111')), 40,
  'a reservation holds its credits');
select is(public.ai_settle((select id from ids where name = 'r1'), 1000, 500, 350, 4), 4,
  'settling charges the actual credits');
select is((select remaining from public.ai_allowance('11111111-1111-1111-1111-111111111111')), 46,
  'settling releases the unused part of the reservation');
select is(public.ai_settle((select id from ids where name = 'r1'), 1000, 500, 350, 4), null,
  'a request cannot be settled twice');
select is(public.ai_fail((select id from ids where name = 'r1')), false,
  'a settled request cannot be refunded');
select is((select remaining from public.ai_allowance('11111111-1111-1111-1111-111111111111')), 46,
  'repeated settle or refund calls change nothing');
select is((select status || ':' || credits || ':' || input_tokens || ':' || output_tokens
             from public.ai_usage where id = (select id from ids where name = 'r1')),
  'succeeded:4:1000:500', 'usage records the actual tokens and credits');

insert into ids values ('r2', public.ai_reserve('11111111-1111-1111-1111-111111111111', 'planner.section', 'fake', 'm', 6, 400));
select is(public.ai_fail((select id from ids where name = 'r2')), true, 'a failed request is refunded');
select is((select remaining from public.ai_allowance('11111111-1111-1111-1111-111111111111')), 46,
  'a refund returns every reserved credit');
select is(public.ai_settle((select id from ids where name = 'r2'), 1, 1, 1, 1), null,
  'a refunded request cannot be charged');

insert into ids values ('r3', public.ai_reserve('11111111-1111-1111-1111-111111111111', 'planner.section', 'fake', 'm', 3, 400));
select is(public.ai_settle((select id from ids where name = 'r3'), 0, 0, 0, 99), 3,
  'a request is never charged more than it reserved');

select throws_ok(
  $$select public.ai_reserve('11111111-1111-1111-1111-111111111111', 'planner.section', 'fake', 'm', 44, 400)$$,
  'P0001', 'AI allowance used up', 'reserving more than is left is refused');
select throws_ok(
  $$select public.ai_reserve('11111111-1111-1111-1111-111111111111', 'planner.section', 'fake', 'm', 0, 400)$$,
  '22023', null, 'a reservation must be positive');
select throws_ok(
  $$select public.ai_reserve('11111111-1111-1111-1111-111111111111', 'planner.section', 'fake', 'm', 2, 8)$$,
  'P0001', 'daily AI ceiling reached', 'the rolling 24-hour ceiling applies');

-- An abandoned reservation (the server stopped mid-request) is refunded by the next one.
insert into ids values ('r4', public.ai_reserve('11111111-1111-1111-1111-111111111111', 'planner.section', 'fake', 'm', 5, 400));
update public.ai_usage set created_at = now() - interval '11 minutes' where id = (select id from ids where name = 'r4');
insert into ids values ('r5', public.ai_reserve('11111111-1111-1111-1111-111111111111', 'planner.section', 'fake', 'm', 1, 400));
select is((select status from public.ai_usage where id = (select id from ids where name = 'r4')), 'failed',
  'a reservation older than 10 minutes is refunded');
select is((select remaining from public.ai_allowance('11111111-1111-1111-1111-111111111111')), 42,
  'only live and settled requests count against the allowance');

-- Paid plans: allowance and period follow the subscription.
insert into public.subscriptions
  (id, user_id, plan_id, stripe_price_id, status, current_period_start, current_period_end) values
  ('sub_Bob', '22222222-2222-2222-2222-222222222222', 'plus', 'price_plus', 'active',
   now() - interval '3 days', now() + interval '27 days');
select is((select allowance from public.ai_allowance('22222222-2222-2222-2222-222222222222')), 600,
  'Plus has a 600-credit allowance');
select ok((select period_start > now() - interval '4 days' from public.ai_allowance('22222222-2222-2222-2222-222222222222')),
  'a paid allowance period is the billing period');
insert into ids values ('b1', public.ai_reserve('22222222-2222-2222-2222-222222222222', 'planner.section', 'fake', 'm', 5, 400));

---------------------------------------------------------------------------
-- As Alice.
---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select remaining from public.ai_allowance('11111111-1111-1111-1111-111111111111')), 42,
  'a user can read their own allowance');
select throws_ok($$select * from public.ai_allowance('22222222-2222-2222-2222-222222222222')$$,
  '42501', null, 'a user cannot read someone else''s allowance');
select throws_ok(
  $$select public.ai_reserve('11111111-1111-1111-1111-111111111111', 'planner.section', 'fake', 'm', 1, 400)$$,
  '42501', null, 'users cannot call ai_reserve');
select throws_ok($$select public.ai_settle((select id from public.ai_usage where status = 'reserved' limit 1), 0, 0, 0, 0)$$,
  '42501', null, 'users cannot settle their own requests');
select throws_ok($$select public.ai_fail((select id from public.ai_usage where status = 'reserved' limit 1))$$,
  '42501', null, 'users cannot refund their own requests');
select throws_ok(
  $$insert into public.credit_ledger (user_id, delta, reason, period_start) values ('11111111-1111-1111-1111-111111111111', 1000, 'adjustment', now())$$,
  '42501', null, 'users cannot grant themselves credits');
select throws_ok($$update public.ai_usage set credits = 0$$,
  '42501', null, 'users cannot change their usage records');
select is((select count(*)::integer from public.ai_usage where user_id <> '11111111-1111-1111-1111-111111111111'), 0,
  'users see only their own AI usage');
select is((select count(*)::integer from public.credit_ledger where user_id <> '11111111-1111-1111-1111-111111111111'), 0,
  'users see only their own ledger');

-- Plan sections.
insert into public.plan_sections (project_id, section_key, content) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'market', 'Alice market');
select results_eq('select content from public.plan_sections', $$values ('Alice market')$$,
  'a user sees only their own plan sections');
select throws_ok(
  $$insert into public.plan_sections (project_id, section_key, content) values ('bbbbbbbb-0000-0000-0000-000000000001', 'risks', 'x')$$,
  '42501', null, 'a user cannot add sections to someone else''s plan');
select throws_ok(
  $$insert into public.plan_sections (project_id, owner_id, section_key, content) values ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'risks', 'x')$$,
  '42501', null, 'a user cannot write sections as someone else');
select throws_ok(
  $$insert into public.plan_sections (project_id, section_key, content) values ('aaaaaaaa-0000-0000-0000-000000000002', 'market', 'x')$$,
  '42501', null, 'sections belong to business plans only');
update public.plan_sections set content = 'hacked' where project_id = 'bbbbbbbb-0000-0000-0000-000000000001';
delete from public.plan_sections where project_id = 'bbbbbbbb-0000-0000-0000-000000000001';
reset role;
select is((select content from public.plan_sections where project_id = 'bbbbbbbb-0000-0000-0000-000000000001'),
  'Bob market', 'a user cannot change or delete someone else''s sections');
set local role authenticated;
select throws_ok(
  $$update public.plan_sections set owner_id = '22222222-2222-2222-2222-222222222222' where section_key = 'market'$$,
  '42501', null, 'a section cannot be given away');
select throws_ok(
  $$insert into public.plan_sections (project_id, section_key, content) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Bad Key', 'x')$$,
  '23514', null, 'section keys are slugs');
select throws_ok(
  $$insert into public.plan_sections (project_id, section_key, content) values ('aaaaaaaa-0000-0000-0000-000000000001', 'long_one', repeat('x', 30001))$$,
  '23514', null, 'sections are capped at 30,000 characters');
select lives_ok(
  $$insert into public.plan_sections (project_id, section_key, content)
    select 'aaaaaaaa-0000-0000-0000-000000000001', 'extra_' || g, '' from generate_series(1, 19) g$$,
  'a plan can hold up to 20 sections');
select throws_ok(
  $$insert into public.plan_sections (project_id, section_key, content) values ('aaaaaaaa-0000-0000-0000-000000000001', 'one_more', '')$$,
  'P0001', 'plan sections limit reached', 'a plan cannot hold more than 20 sections');

---------------------------------------------------------------------------
-- Visitors.
---------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select * from public.plan_sections', '42501', null, 'visitors cannot read plan sections');
select throws_ok('select * from public.credit_ledger', '42501', null, 'visitors cannot read the ledger');
select throws_ok($$select * from public.ai_allowance('11111111-1111-1111-1111-111111111111')$$,
  '42501', null, 'visitors cannot read allowances');

select * from finish();
rollback;
