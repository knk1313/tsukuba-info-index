begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into public.entities (id, public_id, kind, status, name, published_at, category_id, field_origins) values
  ('60000000-0000-0000-0000-000000000001', 'f000000001', 'facility', 'published', '中心の図書館', now(),
    (select id from public.categories where kind = 'facility' and slug = 'library'), '{"latitude": {"by": "open_data"}}'),
  ('60000000-0000-0000-0000-000000000002', 'f000000002', 'spot', 'published', '遠めの公園', now(),
    (select id from public.categories where kind = 'spot' and slug = 'park'), '{"latitude": {"by": "rule", "matched": "address"}}'),
  ('60000000-0000-0000-0000-000000000003', 'f000000003', 'spot', 'published', '近い公園', now(),
    (select id from public.categories where kind = 'spot' and slug = 'park'), '{}'),
  ('60000000-0000-0000-0000-000000000004', 'f000000004', 'spot', 'pending_review', '未公開の公園', null,
    (select id from public.categories where kind = 'spot' and slug = 'park'), '{}'),
  ('60000000-0000-0000-0000-000000000005', 'f000000005', 'spot', 'published', '遠すぎる公園', now(),
    (select id from public.categories where kind = 'spot' and slug = 'park'), '{}'),
  ('60000000-0000-0000-0000-000000000006', 'f000000006', 'event', 'published', '図書館の催し', now(), null, '{}'),
  ('60000000-0000-0000-0000-000000000007', 'f000000007', 'facility', 'published', '位置の分からない施設', now(), null, '{}');
insert into public.places (entity_id, kind, location) values
  ('60000000-0000-0000-0000-000000000001', 'facility', extensions.st_makepoint(141.0, 37.0)::extensions.geography),
  ('60000000-0000-0000-0000-000000000002', 'spot', extensions.st_makepoint(141.0, 37.009)::extensions.geography),
  ('60000000-0000-0000-0000-000000000003', 'spot', extensions.st_makepoint(141.0, 37.0045)::extensions.geography),
  ('60000000-0000-0000-0000-000000000004', 'spot', extensions.st_makepoint(141.0, 37.001)::extensions.geography),
  ('60000000-0000-0000-0000-000000000005', 'spot', extensions.st_makepoint(141.0, 37.03)::extensions.geography),
  ('60000000-0000-0000-0000-000000000007', 'facility', null);
insert into public.events (entity_id, place_id) values
  ('60000000-0000-0000-0000-000000000006', '60000000-0000-0000-0000-000000000001');

set local role anon;

select results_eq(
  $$ select name from public.nearby_places('f000000001', 'park') $$,
  $$ values ('近い公園'::text), ('遠めの公園'::text) $$,
  'lists the published places of the category within two kilometres, nearest first'
);
select is(
  (select round(distance_m / 100) from public.nearby_places('f000000001', 'park') limit 1), 5::double precision,
  'gives the straight distance in metres'
);
select results_eq(
  $$ select name from public.nearby_places('f000000006', 'park', 1) $$,
  $$ values ('近い公園'::text) $$,
  'an event is measured from its venue, and the limit is kept'
);
select results_eq(
  $$ select name from public.nearby_places('f000000003', 'park') $$,
  $$ values ('遠めの公園'::text) $$,
  'a place is not near itself'
);
select is((select count(*)::int from public.nearby_places('f000000007', 'park')), 0, 'a place without a location has nothing nearby');
select is(
  public.get_entity('f000000002') -> 'place' ->> 'latitude', null,
  'a point derived from the address is not published as the exact location'
);
select isnt(
  public.get_entity('f000000001') -> 'place' ->> 'latitude', null,
  'a point from the source is published'
);

reset role;
update public.events set location = extensions.st_makepoint(141.0, 37.03)::extensions.geography
  where entity_id = '60000000-0000-0000-0000-000000000006';
select results_eq(
  $$ select name from public.nearby_places('f000000006', 'park', 1) $$,
  $$ values ('近い公園'::text) $$,
  'an old copy of the venue location kept in the event is not used while the venue has a location'
);
select * from finish();
rollback;
