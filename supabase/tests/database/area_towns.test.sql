begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

select results_eq(
  $$ select slug, towns from public.areas order by slug $$,
  $$ values
    ('kenkyu-gakuen'::text, array['研究学園', '学園南', '学園の森']::text[]),
    ('tsukuba-station', array['吾妻', '竹園', '東新井', '千現']),
    ('tsukuba-univ', array['天王台', '天久保', '春日', '一の矢']) $$,
  'each Tsukuba area lists the towns whose addresses belong to it'
);

insert into public.entities (id, kind, status, name, city_id) values
  ('60000000-0000-0000-0000-000000000001', 'spot', 'pending_review', '町名テスト公園', (select id from public.cities where slug = 'tsukuba')),
  ('60000000-0000-0000-0000-000000000002', 'spot', 'pending_review', '町名テスト広場', (select id from public.cities where slug = 'tsukuba')),
  ('60000000-0000-0000-0000-000000000003', 'facility', 'pending_review', '土浦の同名町テスト', (select id from public.cities where slug = 'tsuchiura')),
  ('60000000-0000-0000-0000-000000000004', 'spot', 'pending_review', '範囲テスト公園', (select id from public.cities where slug = 'tsukuba')),
  ('60000000-0000-0000-0000-000000000005', 'event', 'pending_review', '会場テスト祭り', (select id from public.cities where slug = 'tsukuba')),
  ('60000000-0000-0000-0000-000000000006', 'event', 'pending_review', '住所テスト講座', (select id from public.cities where slug = 'tsukuba'));

insert into public.places (entity_id, kind, address) values
  ('60000000-0000-0000-0000-000000000001', 'spot', '茨城県つくば市竹園一丁目10番1'),
  ('60000000-0000-0000-0000-000000000002', 'spot', 'つくば市学園南2-1'),
  ('60000000-0000-0000-0000-000000000003', 'facility', '茨城県土浦市竹園1-1');
insert into public.places (entity_id, kind, address, location) values
  ('60000000-0000-0000-0000-000000000004', 'spot', 'つくば市北条1',
    extensions.st_setsrid(extensions.st_makepoint(140.1112, 36.0826), 4326)::extensions.geography);

create function pg_temp.areas_of(p_id uuid) returns text[] language sql as $$
  select coalesce(array_agg(a.slug order by a.slug), '{}') from public.entity_areas ea
  join public.areas a on a.id = ea.area_id where ea.entity_id = p_id
$$;

select is(pg_temp.areas_of('60000000-0000-0000-0000-000000000001'), array['tsukuba-station'],
  'a place whose address names a town of an area joins that area when it is saved');
select is(pg_temp.areas_of('60000000-0000-0000-0000-000000000002'), array['kenkyu-gakuen'],
  'an address without the prefecture still matches by the town after the city name');
select is(pg_temp.areas_of('60000000-0000-0000-0000-000000000003'), '{}'::text[],
  'a town of the same name in another city does not join an area of Tsukuba');
select is(pg_temp.areas_of('60000000-0000-0000-0000-000000000004'), array['tsukuba-station'],
  'a location inside the area boundary still joins the area when the address names no town of it');

update public.places set address = 'つくば市天久保3-1' where entity_id = '60000000-0000-0000-0000-000000000001';
select is(pg_temp.areas_of('60000000-0000-0000-0000-000000000001'), array['tsukuba-univ'],
  'changing the address moves the place to the area of the new town');

insert into public.events (entity_id, place_id) values
  ('60000000-0000-0000-0000-000000000005', '60000000-0000-0000-0000-000000000002');
insert into public.events (entity_id, address) values
  ('60000000-0000-0000-0000-000000000006', 'つくば市吾妻1-10-1');
select is(pg_temp.areas_of('60000000-0000-0000-0000-000000000005'), array['kenkyu-gakuen'],
  'an event held at a linked place takes the area of that place');
select is(pg_temp.areas_of('60000000-0000-0000-0000-000000000006'), array['tsukuba-station'],
  'an event with its own address joins the area of that town');

update public.places set address = 'つくば市研究学園5-1' where entity_id = '60000000-0000-0000-0000-000000000002';
update public.places set address = 'つくば市春日1-1' where entity_id = '60000000-0000-0000-0000-000000000002';
select is(pg_temp.areas_of('60000000-0000-0000-0000-000000000005'), array['tsukuba-univ'],
  'moving the linked place moves the events held there too');

update public.areas set towns = towns || array['北条'] where slug = 'kenkyu-gakuen';
select is(pg_temp.areas_of('60000000-0000-0000-0000-000000000004'), array['kenkyu-gakuen', 'tsukuba-station'],
  'changing the towns of an area reassigns places already saved');

set local role anon;
select throws_ok(
  $$ select private.refresh_entity_areas('60000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'the public key cannot run the reassignment directly'
);
reset role;

select * from finish();
rollback;
