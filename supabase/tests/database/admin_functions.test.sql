begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into public.entities (id, kind, status, verification, name, city_id, field_origins, published_at) values
  ('20000000-0000-0000-0000-000000000001', 'event', 'pending_review', 'ai_extracted', 'テスト冬祭り',
    (select id from public.cities where slug = 'moriya'), '{"venue_name": {"by": "ai"}}', null),
  ('20000000-0000-0000-0000-000000000002', 'facility', 'published', 'open_data', 'テスト公民館',
    (select id from public.cities where slug = 'tsuchiura'), '{}', now()),
  ('20000000-0000-0000-0000-000000000003', 'event', 'pending_review', 'ai_extracted', 'テストお知らせ', null, '{}', null),
  ('20000000-0000-0000-0000-000000000004', 'facility', 'published', 'open_data', 'テスト公民館（重複）', null, '{}', now());
insert into public.events (entity_id, venue_name) values
  ('20000000-0000-0000-0000-000000000001', 'AIが読んだ会場'),
  ('20000000-0000-0000-0000-000000000003', null);
insert into public.places (entity_id, kind, address) values
  ('20000000-0000-0000-0000-000000000002', 'facility', '茨城県土浦市1'),
  ('20000000-0000-0000-0000-000000000004', 'facility', '茨城県土浦市1');
insert into public.review_queue (id, entity_id, reason) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'new'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'evidence_mismatch'),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', 'new');
insert into public.duplicate_candidates (id, entity_a, entity_b, score) values
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000004', 0.8);

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000aa", "app_metadata": {"role": "editor"}}';

select throws_ok(
  $$ select public.admin_approve_review('30000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'a signed-in user who is not an admin cannot approve'
);

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000000ad", "app_metadata": {"role": "admin"}}';

select lives_ok(
  $$ select public.admin_approve_review(
       '30000000-0000-0000-0000-000000000001',
       '{"venue_name": "守谷市中央公民館", "occurrences": [{"starts_on": "2030-01-05", "start_time": "10:00"}]}'::jsonb,
       '公式サイトで確かめた') $$,
  'an admin approves a review with corrections'
);

select is((select status::text from public.entities where id = '20000000-0000-0000-0000-000000000001'), 'published',
  'approval publishes the entity');
select isnt((select last_verified_at from public.entities where id = '20000000-0000-0000-0000-000000000001'), null,
  'approval records when a human verified it');
select is((select verification::text from public.entities where id = '20000000-0000-0000-0000-000000000001'),
  'human_verified', 'approval marks the entity as verified by a human');
select is((select venue_name from public.events where entity_id = '20000000-0000-0000-0000-000000000001'),
  '守谷市中央公民館', 'corrections replace the extracted value');
select is((select field_origins -> 'venue_name' ->> 'by' from public.entities where id = '20000000-0000-0000-0000-000000000001'),
  'human', 'corrected fields are marked as confirmed by a human');
select is((select ends_on from public.event_occurrences where event_id = '20000000-0000-0000-0000-000000000001'),
  '2030-01-05'::date, 'an occurrence without an end date ends on its start date');
select ok((select all_day = false from public.events where entity_id = '20000000-0000-0000-0000-000000000001'),
  'a start time makes the event not all-day');
select is((select count(*)::int from public.review_queue where entity_id = '20000000-0000-0000-0000-000000000001' and state = 'open'),
  0, 'approval also closes the other open reviews of the same entity');
select is(
  (select changes -> 'venue_name' ->> 'before' from public.entity_revisions
   where entity_id = '20000000-0000-0000-0000-000000000001' and reason = 'corrected during review'),
  'AIが読んだ会場', 'the revision keeps the value before the correction');

select throws_ok(
  $$ select public.admin_approve_review('30000000-0000-0000-0000-000000000001') $$,
  '55000', null, 'a resolved review cannot be approved twice'
);

select lives_ok($$ select public.admin_reject_review('30000000-0000-0000-0000-000000000003', 'イベントではない') $$,
  'an admin rejects a new entity');
select is((select status::text from public.entities where id = '20000000-0000-0000-0000-000000000003'), 'archived',
  'rejecting a new entity archives it instead of deleting it');

select throws_ok(
  $$ select public.admin_update_entity('20000000-0000-0000-0000-000000000002', '{"occurrences": []}'::jsonb) $$,
  '22023', null, 'fields of another kind cannot be edited'
);

select lives_ok(
  $$ select public.admin_update_entity('20000000-0000-0000-0000-000000000002',
       '{"amenities": {"wifi": "yes"}, "latitude": 36.0826, "longitude": 140.1112}'::jsonb) $$,
  'an admin edits amenities and location'
);
select is((select count(*)::int from public.entity_areas ea join public.areas a on a.id = ea.area_id
  where ea.entity_id = '20000000-0000-0000-0000-000000000002' and a.slug = 'tsukuba-station'), 1,
  'editing the location recomputes the areas');

select lives_ok(
  $$ select public.admin_decide_duplicate('40000000-0000-0000-0000-000000000001', 'same',
       '20000000-0000-0000-0000-000000000002') $$,
  'an admin merges a duplicate by keeping one'
);
select is((select status::text from public.entities where id = '20000000-0000-0000-0000-000000000004'), 'archived',
  'the duplicate that is not kept is archived');

select lives_ok(
  $$ select public.admin_create_entity('workspace', 'テスト作業室', '{"address": "茨城県つくば市1", "amenities": {"wifi": "yes"}}'::jsonb) $$,
  'an admin registers a workspace by hand'
);
select is(
  (select r.reason::text from public.review_queue r join public.entities e on e.id = r.entity_id
   where e.name = 'テスト作業室' and r.state = 'open'),
  'new', 'a hand-registered entity waits in the review queue before it is published'
);

reset role;
select * from finish();
rollback;
