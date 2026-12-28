begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

create function pg_temp.a_place(p_public_id text, p_status public.entity_status default 'published') returns uuid
language sql
as $$
  insert into public.entities (public_id, kind, status, name, published_at, last_verified_at)
  values (p_public_id, 'facility', p_status, 'テスト施設', '2026-01-01 00:00+09', '2026-06-01 00:00+09')
  returning id
$$;

create function pg_temp.an_event(p_public_id text) returns uuid
language sql
as $$
  insert into public.entities (public_id, kind, status, name, published_at)
  values (p_public_id, 'event', 'published', 'テストの催し', '2026-01-01 00:00+09')
  returning id
$$;

create function pg_temp.revised(p_entity uuid, p_at timestamptz, p_changes jsonb, p_reason text default 'source changed') returns uuid
language sql
as $$
  insert into public.entity_revisions (entity_id, actor, reason, changes, created_at)
  values (p_entity, 'system', p_reason, p_changes, p_at)
  returning entity_id
$$;

create function pg_temp.changed_on(p_public_id text) returns text
language sql
as $$
  select to_char(changed_at at time zone 'Asia/Tokyo', 'YYYY-MM-DD')
  from public.entity_content_changes() where public_id = p_public_id
$$;

select pg_temp.a_place('c000000001');
select is(pg_temp.changed_on('c000000001'), '2026-01-01', 'a record that never changed keeps the day it was published, whenever its source was last matched');

select pg_temp.revised(pg_temp.a_place('c000000002'), '2026-02-01', '{"hours_text": {"before": "9時から", "after": "10時から"}}');
select is(pg_temp.changed_on('c000000002'), '2026-02-01', 'a change of a shown value moves the date');

select pg_temp.revised(pg_temp.revised(pg_temp.a_place('c000000003'), '2026-02-01', '{"name": {"before": "旧", "after": "新"}}'), '2026-03-01', '{}', 'not found in source');
select is(pg_temp.changed_on('c000000003'), '2026-02-01', 'a source that lost the record changes nothing on the page, so the change before it still counts');

select pg_temp.revised(pg_temp.a_place('c0000000f1'), '2026-03-01', '[]');
select is(pg_temp.changed_on('c0000000f1'), '2026-01-01', 'a note that is not an object is skipped, so one odd row never takes the dates away from every page');

select pg_temp.revised(pg_temp.a_place('c000000004'), '2026-03-01', '{"status": {"before": "stale", "after": "published"}}', 'found in source again');
select is(pg_temp.changed_on('c000000004'), '2026-01-01', 'a move of the status is not a change of the content; a page that returns after being archived is missed on purpose');

select pg_temp.revised(pg_temp.a_place('c000000005'), '2026-03-01', '{"kept": "00000000-0000-0000-0000-000000000009", "place_id": {"before": null, "after": "x"}}');
select is(pg_temp.changed_on('c000000005'), '2026-01-01', 'a value that this function does not know is taken as not shown, so a new kind of note never invents a change');

select pg_temp.revised(pg_temp.a_place('c000000006'), '2026-03-01', '{"fee_text": {"before": "無料", "after": "無料"}, "summary": {"after": null}}');
select is(pg_temp.changed_on('c000000006'), '2026-01-01', 'the same value on both sides, or nothing on both sides, is no change');

select pg_temp.revised(pg_temp.a_place('c000000007'), '2025-12-01', '{"name": {"before": null, "after": "テスト施設"}}', 'created');
select is(pg_temp.changed_on('c000000007'), '2026-01-01', 'what was changed before the page was public counts from the day it was published');

select pg_temp.revised(pg_temp.a_place('c000000008'), '2026-03-01', '{"amenities": {"before": {"wifi": "yes"}, "after": {"wifi": "yes", "power": "unknown", "meeting_room": "yes", "free_entry": "no"}}}');
select is(pg_temp.changed_on('c000000008'), '2026-01-01', 'an unknown amenity, or one that no page shows, is not a change');

select pg_temp.revised(pg_temp.a_place('c000000009'), '2026-03-01', '{"amenities": {"before": {"parking": "unknown"}, "after": {"parking": "no"}}}');
select is(pg_temp.changed_on('c000000009'), '2026-03-01', 'an amenity that became known is a change');

select pg_temp.revised(pg_temp.a_place('c00000000a'), '2026-03-01', '{"latitude": {"before": null, "after": 36.1}, "longitude": {"before": null, "after": 140.1}}', 'located by address');
select is(pg_temp.changed_on('c00000000a'), '2026-03-01', 'the point of a place moves its map, even when it was found from the address');

select pg_temp.revised(pg_temp.an_event('c00000000b'), '2026-03-01', '{"latitude": {"before": null, "after": 36.1}, "longitude": {"before": null, "after": 140.1}}');
select is(pg_temp.changed_on('c00000000b'), '2026-01-01', 'the point of an event is not shown on its page');

select pg_temp.revised(pg_temp.an_event('c00000000c'), '2026-03-01', '{"event_status": {"before": "unknown", "after": "scheduled"}}');
select is(pg_temp.changed_on('c00000000c'), '2026-01-01', 'an event that was unknown and is now scheduled looks the same');

select pg_temp.revised(pg_temp.an_event('c00000000d'), '2026-03-01', '{"event_status": {"before": "scheduled", "after": "cancelled"}}');
select is(pg_temp.changed_on('c00000000d'), '2026-03-01', 'an event that was called off is a change');

select pg_temp.revised(pg_temp.an_event('c00000000e'), '2026-03-10 12:00+09', '{"occurrences": {
  "before": [{"starts_on": "2026-03-20", "ends_on": "2026-03-20", "start_time": "10:00", "end_time": null}, {"starts_on": "2026-03-09", "ends_on": "2026-03-09", "start_time": null, "end_time": null}],
  "after": [{"starts_on": "2026-03-20", "ends_on": "2026-03-20", "start_time": "10:00", "end_time": null}]}}');
select is(pg_temp.changed_on('c00000000e'), '2026-01-01', 'a source that drops the days already over changes nothing, since the page lists only the days still to come');

select pg_temp.revised(pg_temp.an_event('c00000000f'), '2026-03-10 12:00+09', '{"occurrences": {
  "before": [{"starts_on": "2026-03-10", "ends_on": "2026-03-10", "start_time": "10:00", "end_time": null}],
  "after": [{"starts_on": "2026-03-10", "ends_on": "2026-03-10", "start_time": "13:00", "end_time": null}]}}');
select is(pg_temp.changed_on('c00000000f'), '2026-03-10', 'a new start time of a day that is not over is a change, on the day itself too');

select pg_temp.revised(pg_temp.an_event('c000000010'), '2026-03-10 12:00+09', '{"occurrences": {
  "before": [{"starts_on": "2026-03-20", "ends_on": "2026-03-20"}, {"starts_on": "2026-03-21", "ends_on": "2026-03-21"}],
  "after": [{"starts_on": "2026-03-21", "ends_on": "2026-03-21"}, {"starts_on": "2026-03-20", "ends_on": "2026-03-20"}]}}');
select is(pg_temp.changed_on('c000000010'), '2026-01-01', 'the same days in another order are no change');

create temporary table shown_field on commit drop as
select 'd0000000' || lpad(n::text, 2, '0') as public_id, field from unnest(array[
  'name', 'summary', 'city_slug', 'category_slug', 'address', 'hours_text', 'closed_days_text', 'is_free', 'fee_text',
  'reservation_text', 'conditions_text', 'access_text', 'official_url', 'venue_name', 'audiences', 'application_url'
]) with ordinality as f (field, n);
select pg_temp.revised(pg_temp.a_place(public_id), '2026-04-01', jsonb_build_object(field, '{"before": null, "after": "値"}'::jsonb)) from shown_field;
select is(
  (select string_agg(field, ', ') from shown_field where pg_temp.changed_on(public_id) is distinct from '2026-04-01'),
  null,
  'every value that the pipeline or the admin page records and a page shows counts as a change'
);

select pg_temp.a_place('c0000000a1', 'stale');
select pg_temp.a_place('c0000000a2', 'archived');
select pg_temp.a_place('c0000000a3', 'pending_review');

set local role anon;

select results_eq(
  $$ select public_id from public.entity_content_changes() where public_id like 'c0000000a%' order by public_id $$,
  $$ values ('c0000000a1'::text) $$,
  'anonymous visitors get the dates of published and stale records, and nothing about the others'
);
select results_eq(
  $$ select array(select jsonb_object_keys(to_jsonb(c)) order by 1) from public.entity_content_changes() c where public_id = 'c0000000a1' $$,
  $$ values (array['changed_at', 'public_id']) $$,
  'only the id and the date leave the history'
);
select results_eq(
  $$ select public_id from public.entity_content_changes() where public_id in ('c000000001', 'c000000002', 'c000000003')
     order by public_id limit 1 offset 1 $$,
  $$ values ('c000000002'::text) $$,
  'gives one row for each record, so it can be read in pages in the order of the id'
);
select is((select count(*)::int from public.entity_revisions), 0, 'the history itself stays closed to anonymous visitors');

reset role;
select * from finish();
rollback;
