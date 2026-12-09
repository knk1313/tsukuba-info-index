begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into public.entities (id, kind, status, name, published_at, city_id, category_id) values
  ('50000000-0000-0000-0000-000000000001', 'facility', 'published', 'テスト駅前図書館', now(),
    (select id from public.cities where slug = 'tsukuba'),
    (select id from public.categories where kind = 'facility' and slug = 'library')),
  ('50000000-0000-0000-0000-000000000002', 'facility', 'published', 'テスト郊外図書館', now(),
    (select id from public.cities where slug = 'tsukuba'),
    (select id from public.categories where kind = 'facility' and slug = 'library')),
  ('50000000-0000-0000-0000-000000000003', 'facility', 'pending_review', 'テスト未公開図書館', null,
    (select id from public.cities where slug = 'tsukuba'), null);
insert into public.places (entity_id, kind) values
  ('50000000-0000-0000-0000-000000000001', 'facility'),
  ('50000000-0000-0000-0000-000000000002', 'facility'),
  ('50000000-0000-0000-0000-000000000003', 'facility');
insert into public.entity_areas (entity_id, area_id) values
  ('50000000-0000-0000-0000-000000000001', (select id from public.areas where slug = 'tsukuba-station')),
  ('50000000-0000-0000-0000-000000000003', (select id from public.areas where slug = 'tsukuba-station'));

set local role anon;

select results_eq(
  $$ select name from public.search_places('facility', p_q => 'テスト', p_areas => array['tsukuba-station']) $$,
  $$ values ('テスト駅前図書館'::text) $$,
  'an area filter keeps only published places inside the area'
);

select is(
  (select count from public.region_counts('tsukuba-station') where kind = 'facility' and category_slug = 'library'),
  1::bigint, 'area counts include only published entities inside the area'
);

select ok(
  (select count >= 2 from public.region_counts('tsukuba') where kind = 'facility' and category_slug = 'library'),
  'city counts include every published entity of the city'
);

select is((select count(*)::int from public.region_counts('nowhere')), 0, 'an unknown region has no counts');

reset role;

select throws_ok(
  $$ insert into public.areas (slug, name, boundary) values ('tsukuba', '重なる名前',
       extensions.st_buffer(extensions.st_makepoint(140.1, 36.1)::extensions.geography, 100)) $$,
  '23505', null, 'an area cannot reuse a city slug because they share the /areas URL space'
);

select * from finish();
rollback;
