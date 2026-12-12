begin;
select plan(24);

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');

-- Bob owns a project, to prove isolation.
insert into public.projects (id, owner_id, type, title) values
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'invoice', 'Bob invoice');

select is(public.plan_limit('free', 'projects'), 3, 'the Free project limit comes from the plans table');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

-- Create
select lives_ok(
  $$insert into public.projects (type, title, data) values ('invoice', 'Acme March', '{"number":"INV-7"}')$$,
  'a user can save a project (owner_id defaults to auth.uid())');
select is((select owner_id from public.projects where title = 'Acme March'),
  '11111111-1111-1111-1111-111111111111'::uuid, 'the project belongs to the signed-in user');
select throws_ok(
  $$insert into public.projects (owner_id, type, title) values ('22222222-2222-2222-2222-222222222222', 'invoice', 'x')$$,
  '42501', null, 'a user cannot create a project for someone else');
select throws_ok(
  $$insert into public.projects (type, title, created_at) values ('invoice', 'x', '2000-01-01')$$,
  '42501', null, 'a user cannot set timestamps');
select throws_ok($$insert into public.projects (type, title) values ('spreadsheet', 'x')$$,
  '23514', null, 'only known project types are accepted');
select throws_ok($$insert into public.projects (type, title) values ('invoice', '   ')$$,
  '23514', null, 'titles cannot be blank');
select throws_ok($$insert into public.projects (type, title, data) values ('invoice', 'x', '[1,2]')$$,
  '23514', null, 'project data must be an object');

-- Read
select results_eq('select title from public.projects', $$values ('Acme March')$$,
  'a user sees only their own projects');

-- Update
select lives_ok($$update public.projects set title = 'Acme April', data = '{"number":"INV-8"}' where title = 'Acme March'$$,
  'a user can edit their own project');
select ok((select updated_at > created_at from public.projects where title = 'Acme April'),
  'editing moves updated_at forward (autosave version)');
select throws_ok($$update public.projects set owner_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'a user cannot give a project away');
select throws_ok($$update public.projects set updated_at = '2000-01-01'$$,
  '42501', null, 'a user cannot set updated_at');
update public.projects set title = 'hijacked' where id = 'bbbbbbbb-0000-0000-0000-000000000001';
delete from public.projects where id = 'bbbbbbbb-0000-0000-0000-000000000001';

-- Search
select results_eq($$select title from public.search_user_content('acme apr')$$, $$values ('Acme April')$$,
  'search matches title prefixes');
select is((select count(*)::int from public.search_user_content('bob')), 0,
  'search never returns other users'' projects');
select is((select count(*)::int from public.search_user_content('!!!')), 0,
  'a query with no words returns nothing');

-- Limit (Free: 3)
insert into public.projects (type, title) values ('invoice', 'Second'), ('invoice', 'Third');
update public.projects set archived_at = now() where title = 'Third';
select is((select count(*)::int from public.search_user_content('third')), 0,
  'archived projects are left out of search');
select throws_ok($$insert into public.projects (type, title) values ('invoice', 'Fourth')$$,
  'P0001', 'projects limit reached (3)', 'the 4th project is refused, archived ones included');

-- Delete
select lives_ok($$delete from public.projects where title = 'Second'$$, 'a user can delete their own project');
select lives_ok($$insert into public.projects (type, title) values ('invoice', 'Fourth')$$,
  'deleting frees a place under the limit');

-- Activity accepts project events
select lives_ok(
  $$insert into public.activity_events (kind, subject_type, subject_id)
    select 'project.created', 'project', id::text from public.projects where title = 'Fourth'$$,
  'project activity can be recorded');

reset role;
select is((select title from public.projects where id = 'bbbbbbbb-0000-0000-0000-000000000001'), 'Bob invoice',
  'another user cannot edit or delete Bob''s project');
select is(has_function_privilege('anon', 'public.search_user_content(text, integer)', 'execute'), false,
  'visitors cannot call project search');

set local role anon;
select throws_ok('select * from public.projects', '42501', null, 'visitors cannot read projects');
reset role;

select * from finish();
rollback;
