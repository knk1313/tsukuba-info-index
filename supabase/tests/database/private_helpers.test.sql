begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select hasnt_function('public', 'is_public_entity', array['uuid'], 'the public-entity check is not in the API schema');
select has_function('private', 'is_public_entity', array['uuid'], 'the public-entity check lives in the private schema');

insert into public.entities (id, kind, status, name, published_at) values
  ('80000000-0000-0000-0000-000000000001', 'facility', 'published', 'テスト公開館', now()),
  ('80000000-0000-0000-0000-000000000002', 'facility', 'pending_review', 'テスト非公開館', null);
insert into public.places (entity_id, kind) values
  ('80000000-0000-0000-0000-000000000001', 'facility'),
  ('80000000-0000-0000-0000-000000000002', 'facility');

set local role anon;
select is(
  (select count(*)::int from public.places where entity_id in
    ('80000000-0000-0000-0000-000000000001', '80000000-0000-0000-0000-000000000002')),
  1, 'row security still uses the moved check to hide unpublished places'
);
select is(
  (select count(*)::int from information_schema.routines
   where routine_schema = 'public' and routine_name = 'is_public_entity'),
  0, 'anonymous visitors cannot see the check as an API function'
);
reset role;

select * from finish();
rollback;
