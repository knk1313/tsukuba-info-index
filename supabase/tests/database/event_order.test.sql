begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.entities (id, kind, status, name, published_at, city_id) values
  ('20000000-0000-0000-0000-000000000001', 'event', 'published', '並び順テスト 一年中の健診', now(), (select id from public.cities where slug = 'moriya')),
  ('20000000-0000-0000-0000-000000000002', 'event', 'published', '並び順テスト 明日の祭り', now(), (select id from public.cities where slug = 'moriya')),
  ('20000000-0000-0000-0000-000000000003', 'event', 'published', '並び順テスト あさって終わる展示', now(), (select id from public.cities where slug = 'moriya')),
  ('20000000-0000-0000-0000-000000000004', 'event', 'published', '並び順テスト 八日後の講座', now() + interval '1 day', (select id from public.cities where slug = 'moriya')),
  ('20000000-0000-0000-0000-000000000005', 'event', 'published', '並び順テスト 今日の朝市', now(), (select id from public.cities where slug = 'moriya')),
  ('20000000-0000-0000-0000-000000000006', 'event', 'published', '並び順テスト 来月まで続く催し', now(), (select id from public.cities where slug = 'moriya'));

insert into public.events (entity_id) values
  ('20000000-0000-0000-0000-000000000001'), ('20000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000003'), ('20000000-0000-0000-0000-000000000004'),
  ('20000000-0000-0000-0000-000000000005'), ('20000000-0000-0000-0000-000000000006');

insert into public.event_occurrences (event_id, starts_on, ends_on) values
  ('20000000-0000-0000-0000-000000000001', '2030-01-01', '2030-12-31'),
  ('20000000-0000-0000-0000-000000000002', '2030-03-11', '2030-03-11'),
  ('20000000-0000-0000-0000-000000000003', '2030-03-01', '2030-03-12'),
  ('20000000-0000-0000-0000-000000000004', '2030-03-18', '2030-03-18'),
  ('20000000-0000-0000-0000-000000000005', '2030-03-10', '2030-03-10'),
  ('20000000-0000-0000-0000-000000000006', '2030-02-01', '2030-04-20');

set local role anon;

select results_eq(
  $$ select name from public.search_events(p_q => '並び順テスト', p_from => '2030-03-10') $$,
  $$ values ('並び順テスト 今日の朝市'::text), ('並び順テスト 明日の祭り'::text), ('並び順テスト あさって終わる展示'::text),
            ('並び順テスト 来月まで続く催し'::text), ('並び順テスト 一年中の健診'::text), ('並び順テスト 八日後の講座'::text) $$,
  'an event that is already running is listed at the day it ends, or a week ahead when it runs longer than that, so year-long items do not fill the top of the list ahead of the events of the coming days'
);

select results_eq(
  $$ select name from public.search_events(p_q => '並び順テスト', p_from => '2030-03-10', p_limit => 2, p_offset => 3) $$,
  $$ values ('並び順テスト 来月まで続く催し'::text), ('並び順テスト 一年中の健診'::text) $$,
  'among running events placed a week ahead, the one that ends first comes first'
);

select results_eq(
  $$ select name from public.search_events(p_q => '並び順テスト', p_from => '2030-03-16', p_to => '2030-03-17') $$,
  $$ values ('並び順テスト 来月まで続く催し'::text), ('並び順テスト 一年中の健診'::text) $$,
  'a date range still lists the running events that overlap it'
);

select is(
  (select next_starts_on from public.search_events(p_q => '並び順テスト 一年中の健診', p_from => '2030-03-10')),
  '2030-01-01'::date,
  'the order changes only where a running event is listed, not the dates shown for it'
);

select results_eq(
  $$ select name from public.search_events(p_q => '並び順テスト', p_from => '2030-03-09', p_to => '2030-03-12') $$,
  $$ values ('並び順テスト 今日の朝市'::text), ('並び順テスト 明日の祭り'::text), ('並び順テスト あさって終わる展示'::text),
            ('並び順テスト 来月まで続く催し'::text), ('並び順テスト 一年中の健診'::text) $$,
  'inside a date range, a running event that ends within the range is listed at the day it ends, among the events of that day'
);

select is(
  (select name from public.search_events(p_q => '並び順テスト', p_from => '2030-03-10', p_sort => 'new', p_limit => 1)),
  '並び順テスト 八日後の講座',
  'sorting by newest still puts the most recently published event first, whatever its date'
);

select results_eq(
  $$ select name from public.search_events(p_q => '並び順テスト', p_from => '2030-03-10') $$,
  $$ select name from public.search_events(p_q => '並び順テスト', p_from => '2030-03-10') $$,
  'the order is the same every time, since the public id settles ties between events with the same dates and name'
);

select * from finish();
rollback;
