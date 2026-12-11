begin;
select plan(7);

select has_table('public', 'plans', 'plans table exists');
select is(
  (select relrowsecurity from pg_class where oid = 'public.plans'::regclass),
  true,
  'RLS is enabled on plans'
);

set local role anon;
select results_eq(
  'select id from public.plans order by sort_order',
  $$values ('free'), ('plus'), ('pro')$$,
  'anonymous visitors can read active plans in order'
);
select throws_ok(
  $$insert into public.plans (id, name, tagline, price_cents, limits) values ('x', 'X', 'x', 0, '{}')$$,
  '42501', null, 'anonymous visitors cannot insert plans'
);
select throws_ok(
  $$update public.plans set price_cents = 0 where id = 'pro'$$,
  '42501', null, 'anonymous visitors cannot change prices'
);

reset role;
update public.plans set is_active = false where id = 'plus';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select results_eq(
  'select id from public.plans order by sort_order',
  $$values ('free'), ('pro')$$,
  'inactive plans are hidden'
);
select throws_ok(
  $$delete from public.plans where id = 'free'$$,
  '42501', null, 'signed-in users cannot delete plans'
);

select * from finish();
rollback;
