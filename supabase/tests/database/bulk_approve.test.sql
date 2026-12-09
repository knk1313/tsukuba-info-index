begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into public.entities (id, kind, status, name) values
  ('60000000-0000-0000-0000-000000000001', 'event', 'pending_review', 'テスト一括A'),
  ('60000000-0000-0000-0000-000000000002', 'event', 'pending_review', 'テスト一括B'),
  ('60000000-0000-0000-0000-000000000003', 'event', 'pending_review', 'テスト一括C');
insert into public.events (entity_id) values
  ('60000000-0000-0000-0000-000000000001'), ('60000000-0000-0000-0000-000000000002'), ('60000000-0000-0000-0000-000000000003');
insert into public.review_queue (id, entity_id, reason) values
  ('70000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'new'),
  ('70000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000002', 'new'),
  ('70000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000003', 'missing_required');

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000aa", "app_metadata": {}}';
select throws_ok(
  $$ select * from public.admin_approve_reviews(array['70000000-0000-0000-0000-000000000001']::uuid[]) $$,
  '42501', null, 'a non-admin cannot approve in bulk'
);

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000ad", "app_metadata": {"role": "admin"}}';
select is(
  (select count(*)::int from public.admin_list_reviews(p_reason => 'new', p_limit => 500) where entity_name like 'テスト一括%'),
  2, 'lists open reviews filtered by reason'
);
select is(
  (select count(*)::int from public.admin_list_reviews(p_reason => 'missing_required', p_limit => 500) where entity_name like 'テスト一括%'),
  1, 'the reason filter keeps other reasons out'
);
select results_eq(
  $$ select approved, skipped from public.admin_approve_reviews(array[
       '70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002',
       '70000000-0000-0000-0000-000000000003']::uuid[]) $$,
  $$ values (2, 1) $$,
  'approves plain new reviews and skips ones that need a closer look'
);
select is((select count(*)::int from public.entities where id in
  ('60000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002') and status = 'published'),
  2, 'bulk approval publishes the approved entities');
select is((select status::text from public.entities where id = '60000000-0000-0000-0000-000000000003'),
  'pending_review', 'an entity with a missing required value stays in review');
select results_eq(
  $$ select approved, skipped from public.admin_approve_reviews(array['70000000-0000-0000-0000-000000000001']::uuid[]) $$,
  $$ values (0, 1) $$,
  'an already approved review is skipped instead of failing the batch'
);
select throws_ok(
  $$ select * from public.admin_approve_reviews(array_fill('70000000-0000-0000-0000-000000000001'::uuid, array[501])) $$,
  '22023', null, 'refuses more than 500 reviews at once'
);

reset role;
select * from finish();
rollback;
