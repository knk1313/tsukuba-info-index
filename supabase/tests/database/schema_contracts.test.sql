begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

select is((select count(*)::int from public.cities), 10, 'seeds the ten target municipalities');
select is((select count(*)::int from public.areas), 3, 'seeds the three hand-defined areas');
select ok(
  (select extensions.st_covers(boundary, extensions.st_makepoint(140.1112, 36.0826)::extensions.geography)
     from public.areas where slug = 'tsukuba-station'),
  'tsukuba-station area covers Tsukuba Station'
);

select is(
  (select name from public.categories where kind = 'facility' and slug = 'childcare'),
  '児童館・子育て支援',
  'children''s centers and childcare support bases have a category of their own, so parents do not have to look through the other facilities'
);

insert into public.entities (id, kind, name) values ('00000000-0000-0000-0000-0000000000a1', 'spot', '遊具のある公園');
insert into public.places (entity_id, kind) values ('00000000-0000-0000-0000-0000000000a1', 'spot');
select lives_ok(
  $$ insert into public.place_amenities (place_id, amenity, value) values
       ('00000000-0000-0000-0000-0000000000a1', 'playground', 'yes'), ('00000000-0000-0000-0000-0000000000a1', 'sandbox', 'yes') $$,
  'a park can say that it has play equipment and a sandbox, so parents can search for them'
);
select throws_ok(
  $$ insert into public.place_amenities (place_id, amenity, value) values ('00000000-0000-0000-0000-0000000000a1', 'sauna', 'yes') $$,
  '23514',
  null,
  'an amenity that the site does not know is refused'
);

insert into public.sources (slug, name, url, fetch_method, license, attribution, commercial_use, permission_required)
values ('needs-permission', '許諾が要る情報源', 'https://example.com', 'html', '不明', 'example', 'unknown', true);

select throws_ok(
  $$ update public.sources set enabled = true where slug = 'needs-permission' $$,
  '23514',
  null,
  'refuses to enable a source that requires permission or has unclear commercial terms'
);

select lives_ok(
  $$ insert into public.sources (slug, name, url, fetch_method, license, attribution, commercial_use, permission_required, enabled)
     values ('open-data', 'オープンデータ', 'https://example.com/od', 'csv', 'CC BY 4.0', '出典：例', 'allowed', false, true) $$,
  'allows enabling a commercially usable source that needs no permission'
);

insert into public.entities (id, kind, status, name, published_at) values
  ('00000000-0000-0000-0000-000000000001', 'facility', 'published', '公開中の図書館', now()),
  ('00000000-0000-0000-0000-000000000002', 'facility', 'pending_review', '確認待ちの図書館', null),
  ('00000000-0000-0000-0000-000000000003', 'facility', 'stale', '古いかもしれない図書館', now()),
  ('00000000-0000-0000-0000-000000000004', 'event', 'extracted', '抽出済みのイベント', null);

insert into public.places (entity_id, kind, address) values
  ('00000000-0000-0000-0000-000000000001', 'facility', '住所1'),
  ('00000000-0000-0000-0000-000000000002', 'facility', '住所2'),
  ('00000000-0000-0000-0000-000000000003', 'facility', '住所3');

select throws_ok(
  $$ insert into public.places (entity_id, kind) values ('00000000-0000-0000-0000-000000000004', 'facility') $$,
  '23503',
  null,
  'refuses a place row whose kind does not match its entity'
);

select throws_ok(
  $$ insert into public.entities (kind, status, name) values ('event', 'published', '公開日時のない公開データ') $$,
  '23514',
  null,
  'refuses a published entity without published_at'
);

select ok(
  (select search_text like '%公開中の図書館%' from public.entities where id = '00000000-0000-0000-0000-000000000001'),
  'derives search_text from the name'
);

select ok(
  (select public_id ~ '^[0-9a-f]{10}$' from public.entities where id = '00000000-0000-0000-0000-000000000001'),
  'assigns a ten-character public id'
);

select is(
  (select count(*)::int from public.entities where id in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004') and search_text operator(extensions.&@~) '図書'),
  3,
  'finds entities by a two-character Japanese word'
);

set local role anon;

select results_eq(
  $$ select name from public.entities where id in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004') order by name $$,
  $$ values ('公開中の図書館'::text), ('古いかもしれない図書館'::text) $$,
  'anon reads only published and stale entities'
);

select is((select count(*)::int from public.places where entity_id in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000004')), 2, 'anon reads places only of public entities');
select is((select count(*)::int from public.review_queue), 0, 'anon reads nothing from the review queue');
select is((select count(*)::int from public.cities), 10, 'anon reads cities');

select throws_ok(
  $$ insert into public.entities (kind, name) values ('event', '匿名の書き込み') $$,
  '42501',
  null,
  'anon cannot write entities'
);

reset role;

select * from finish();
rollback;
