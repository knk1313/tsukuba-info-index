begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select set_config('test.libraries_in_' || replace(region, '-', '_'), coalesce(
  (select count from public.region_counts(region) where kind = 'facility' and category_slug = 'library'), 0)::text, true)
from unnest(array['tsukuba-station', 'tsukuba']) as region;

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
  current_setting('test.libraries_in_tsukuba_station')::bigint + 1,
  'area counts grow only by published entities inside the area, whatever is already stored'
);

select is(
  (select count from public.region_counts('tsukuba') where kind = 'facility' and category_slug = 'library'),
  current_setting('test.libraries_in_tsukuba')::bigint + 2,
  'city counts grow by every published entity of the city and by no unpublished one'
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
