begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into public.entities (id, kind, status, name) values
  ('60000000-0000-0000-0000-000000000001', 'event', 'pending_review', 'テスト一括A'),
  ('60000000-0000-0000-0000-000000000002', 'event', 'pending_review', 'テスト一括B'),
  ('60000000-0000-0000-0000-000000000003', 'event', 'pending_review', 'テスト一括C'),
  ('60000000-0000-0000-0000-000000000004', 'event', 'pending_review', 'テスト一括D');
insert into public.entities (id, kind, status, name, published_at) values
  ('60000000-0000-0000-0000-000000000005', 'event', 'published', 'テスト一括E', now());
insert into public.events (entity_id) values
  ('60000000-0000-0000-0000-000000000001'), ('60000000-0000-0000-0000-000000000002'), ('60000000-0000-0000-0000-000000000003'),
  ('60000000-0000-0000-0000-000000000004'), ('60000000-0000-0000-0000-000000000005');
insert into public.review_queue (id, entity_id, reason) values
  ('70000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'new'),
  ('70000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000002', 'new'),
  ('70000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000003', 'missing_required'),
  ('70000000-0000-0000-0000-000000000004', '60000000-0000-0000-0000-000000000004', 'evidence_mismatch'),
  ('70000000-0000-0000-0000-000000000005', '60000000-0000-0000-0000-000000000005', 'important_change');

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
       '70000000-0000-0000-0000-000000000003', '70000000-0000-0000-0000-000000000004',
       '70000000-0000-0000-0000-000000000005']::uuid[]) $$,
  $$ values (4, 1) $$,
  'approves new reviews, evidence mismatches and important changes as they are, and skips ones that need a closer look'
);
select is((select state::text from public.review_queue where id = '70000000-0000-0000-0000-000000000005'),
  'approved', 'an important change on a published entity is closed by bulk approval since its values are already applied');
select is((select status::text from public.entities where id = '60000000-0000-0000-0000-000000000004'),
  'published', 'an entity whose evidence did not match is published by bulk approval with its values as they are');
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
