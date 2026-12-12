begin;
select plan(26);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');

-- Written as the server (service role bypasses RLS; here: the table owner).
insert into public.billing_customers (user_id, stripe_customer_id) values
  ('11111111-1111-1111-1111-111111111111', 'cus_Alice'),
  ('22222222-2222-2222-2222-222222222222', 'cus_Bob');
insert into public.subscriptions
  (id, user_id, plan_id, stripe_price_id, status, current_period_start, current_period_end) values
  ('sub_Bob', '22222222-2222-2222-2222-222222222222', 'pro', 'price_pro', 'active', now() - interval '3 days', now() + interval '27 days');
insert into public.stripe_events (id, type) values ('evt_1', 'invoice.paid');

-- Server-side plan resolution (no signed-in user, as in cron and the service role).
select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'free', 'no subscription means Free');
select is(public.user_plan_id('22222222-2222-2222-2222-222222222222'), 'pro', 'an active subscription grants its plan');

insert into public.subscriptions
  (id, user_id, plan_id, stripe_price_id, status, current_period_start, current_period_end) values
  ('sub_Alice', '11111111-1111-1111-1111-111111111111', 'plus', 'price_plus', 'incomplete', now(), now() + interval '30 days');
select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'free', 'an incomplete (unpaid) checkout grants nothing');

update public.subscriptions set status = 'trialing' where id = 'sub_Alice';
select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'plus', 'trialing grants the plan');

update public.subscriptions set status = 'past_due', current_period_start = now() - interval '2 days' where id = 'sub_Alice';
select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'plus', 'past_due keeps the plan inside the 7-day grace period');

update public.subscriptions set current_period_start = now() - interval '8 days' where id = 'sub_Alice';
select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'free', 'past_due drops to Free after 7 days');

update public.subscriptions set status = 'unpaid' where id = 'sub_Alice';
select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'free', 'unpaid grants nothing');

update public.subscriptions set status = 'canceled' where id = 'sub_Alice';
select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'free', 'a canceled subscription drops to Free');

update public.subscriptions set status = 'active', cancel_at_period_end = true where id = 'sub_Alice';
select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'plus', 'cancelling at period end keeps the plan until then');

insert into public.subscriptions
  (id, user_id, plan_id, stripe_price_id, status, current_period_start, current_period_end) values
  ('sub_Alice2', '11111111-1111-1111-1111-111111111111', 'pro', 'price_pro', 'active', now(), now() + interval '30 days');
select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'pro', 'with two paid subscriptions the higher plan wins');
delete from public.subscriptions where id = 'sub_Alice2';

select is(public.plan_limit(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'projects'), 25,
  'plan limits follow the subscription (Plus: 25 projects)');

select throws_ok(
  $$insert into public.subscriptions (id, user_id, plan_id, stripe_price_id, status, current_period_start, current_period_end)
    values ('sub_X', '11111111-1111-1111-1111-111111111111', 'plus', 'p', 'lapsed', now(), now())$$,
  '23514', null, 'only Stripe subscription statuses are stored');
select throws_ok($$insert into public.stripe_events (id, type) values ('not-an-event', 'x')$$,
  '23514', null, 'event ids are Stripe event ids');

-- As Alice.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is(public.user_plan_id('11111111-1111-1111-1111-111111111111'), 'plus', 'a user can resolve their own plan');
select is(public.user_plan_id('22222222-2222-2222-2222-222222222222'), 'free', 'a user cannot learn someone else''s plan');
select results_eq('select stripe_customer_id from public.billing_customers', $$values ('cus_Alice')$$,
  'a user sees only their own billing customer');
select results_eq('select id from public.subscriptions', $$values ('sub_Alice')$$,
  'a user sees only their own subscriptions');
select throws_ok(
  $$insert into public.subscriptions (id, user_id, plan_id, stripe_price_id, status, current_period_start, current_period_end)
    values ('sub_Free', '11111111-1111-1111-1111-111111111111', 'pro', 'p', 'active', now(), now() + interval '1 year')$$,
  '42501', null, 'a user cannot give themselves a subscription');
select throws_ok($$update public.subscriptions set plan_id = 'pro' where id = 'sub_Alice'$$,
  '42501', null, 'a user cannot change their plan directly');
select throws_ok($$delete from public.subscriptions where id = 'sub_Alice'$$,
  '42501', null, 'a user cannot delete their subscription row');
select throws_ok($$insert into public.billing_customers (user_id, stripe_customer_id) values ('11111111-1111-1111-1111-111111111111', 'cus_Mine')$$,
  '42501', null, 'a user cannot link a Stripe customer');
select throws_ok($$update public.billing_customers set stripe_customer_id = 'cus_Bob'$$,
  '42501', null, 'a user cannot repoint their Stripe customer');
select throws_ok('select id from public.stripe_events', '42501', null, 'users cannot read webhook events');
select throws_ok($$insert into public.stripe_events (id, type) values ('evt_2', 'x')$$,
  '42501', null, 'users cannot record webhook events');

-- Visitors.
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select id from public.subscriptions', '42501', null, 'visitors cannot read subscriptions');
select throws_ok($$select public.user_plan_id('11111111-1111-1111-1111-111111111111')$$,
  '42501', null, 'visitors cannot resolve plans');

select * from finish();
rollback;
