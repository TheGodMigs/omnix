begin;
select plan(14);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111',
   'authenticated', 'authenticated', 'alice@test.local', '{"display_name":"  Alice  "}'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222',
   'authenticated', 'authenticated', 'bob@test.local', '{"display_name":"   "}'),
  ('00000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333',
   'authenticated', 'authenticated', 'carol@test.local',
   jsonb_build_object('display_name', repeat('x', 200)));

-- Trigger behaviour
select is((select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Alice', 'sign-up creates a profile with a trimmed display name');
select is((select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  null, 'a blank display name is stored as null');
select is((select char_length(display_name) from public.profiles where id = '33333333-3333-3333-3333-333333333333'),
  80, 'overlong display names are capped at 80 characters');

-- As Alice
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select results_eq('select id from public.profiles',
  $$values ('11111111-1111-1111-1111-111111111111'::uuid)$$,
  'a user can read only their own profile');
select lives_ok(
  $$update public.profiles set display_name = 'Alicia', theme = 'dark' where id = '11111111-1111-1111-1111-111111111111'$$,
  'a user can update their own name and theme');
select is((select display_name from public.profiles), 'Alicia', 'the update is visible to the owner');

update public.profiles set display_name = 'Hacked' where id = '22222222-2222-2222-2222-222222222222';
select throws_ok(
  $$update public.profiles set id = '44444444-4444-4444-4444-444444444444' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'a user cannot change their profile id');
select throws_ok(
  $$update public.profiles set avatar_path = 'x' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'a user cannot set avatar_path directly');
select throws_ok(
  $$insert into public.profiles (id) values ('44444444-4444-4444-4444-444444444444')$$,
  '42501', null, 'a user cannot insert profiles');
select throws_ok(
  $$delete from public.profiles where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'a user cannot delete profiles');
select throws_ok(
  $$update public.profiles set theme = 'neon' where id = '11111111-1111-1111-1111-111111111111'$$,
  '23514', null, 'theme values are constrained');

-- Anonymous
reset role;
set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'anonymous visitors cannot read profiles');

reset role;
select is((select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  null, 'another user''s profile was not modified');
select is(
  (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass),
  true, 'RLS is enabled on profiles');

select * from finish();
rollback;
