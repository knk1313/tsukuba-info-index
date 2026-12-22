begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into public.entities (id, kind, status, name, published_at, city_id) values
  ('30000000-0000-0000-0000-000000000001', 'event', 'published', '終了テスト 今日終わった講座', now(), (select id from public.cities where slug = 'moriya')),
  ('30000000-0000-0000-0000-000000000002', 'event', 'published', '終了テスト 今日の終わりまでの催し', now(), (select id from public.cities where slug = 'moriya')),
  ('30000000-0000-0000-0000-000000000003', 'event', 'published', '終了テスト 来週の祭り', now(), (select id from public.cities where slug = 'moriya')),
  ('30000000-0000-0000-0000-000000000004', 'event', 'published', '終了テスト 毎週の教室', now(), (select id from public.cities where slug = 'moriya')),
  ('30000000-0000-0000-0000-000000000005', 'event', 'published', '終了テスト 終わりの時刻が分からない催し', now(), (select id from public.cities where slug = 'moriya')),
  ('30000000-0000-0000-0000-000000000006', 'event', 'published', '境目テスト 夜から日付をまたぐ催し', now(), (select id from public.cities where slug = 'moriya')),
  ('30000000-0000-0000-0000-000000000007', 'event', 'published', '境目テスト 今日が最終日の展示', now(), (select id from public.cities where slug = 'moriya')),
  ('30000000-0000-0000-0000-000000000008', 'event', 'published', '境目テスト 明日の催し', now(), (select id from public.cities where slug = 'moriya'));

insert into public.events (entity_id) values
  ('30000000-0000-0000-0000-000000000001'), ('30000000-0000-0000-0000-000000000002'),
  ('30000000-0000-0000-0000-000000000003'), ('30000000-0000-0000-0000-000000000004'),
  ('30000000-0000-0000-0000-000000000005'), ('30000000-0000-0000-0000-000000000006'),
  ('30000000-0000-0000-0000-000000000007'), ('30000000-0000-0000-0000-000000000008');

insert into public.event_occurrences (event_id, starts_on, ends_on, start_time, end_time)
select v.id::uuid, d.today + v.days, d.today + v.days, v.start_time::time, v.end_time::time
from (select (now() at time zone 'Asia/Tokyo')::date as today) d
cross join (values
  ('30000000-0000-0000-0000-000000000001', 0, '00:00', '00:00'),
  ('30000000-0000-0000-0000-000000000002', 0, '00:00', '24:00'),
  ('30000000-0000-0000-0000-000000000003', 7, '10:00', '11:00'),
  ('30000000-0000-0000-0000-000000000004', 0, '00:00', '00:00'),
  ('30000000-0000-0000-0000-000000000004', 5, '10:00', '11:00'),
  ('30000000-0000-0000-0000-000000000005', 0, '00:00', null)
) as v (id, days, start_time, end_time);

insert into public.event_occurrences (event_id, starts_on, ends_on, start_time, end_time)
select v.id::uuid, d.today + v.from_day, d.today + v.to_day, v.start_time::time, v.end_time::time
from (select (now() at time zone 'Asia/Tokyo')::date as today) d
cross join (values
  ('30000000-0000-0000-0000-000000000006', 0, 0, '23:59:59', '00:00'),
  ('30000000-0000-0000-0000-000000000006', 3, 3, '23:59:59', '00:00'),
  ('30000000-0000-0000-0000-000000000007', -2, 0, '00:00', '00:00'),
  ('30000000-0000-0000-0000-000000000008', 1, 1, '10:00', '11:00')
) as v (id, from_day, to_day, start_time, end_time);

set local role anon;

select results_eq(
  $$ select name from public.search_events(p_q => '終了テスト') $$,
  $$ values ('終了テスト 今日の終わりまでの催し'::text), ('終了テスト 終わりの時刻が分からない催し'::text),
            ('終了テスト 毎週の教室'::text), ('終了テスト 来週の祭り'::text), ('終了テスト 今日終わった講座'::text) $$,
  'an event that already ended today is listed after every event one can still go to, instead of at the top of the list'
);

select is(
  (select total_count from public.search_events(p_q => '終了テスト') limit 1),
  5::bigint,
  'an event that ended today is still listed and counted until it is taken off the site the next day'
);

select is(
  (select next_starts_on from public.search_events(p_q => '終了テスト 毎週の教室')),
  (now() at time zone 'Asia/Tokyo')::date + 5,
  'an event held again later shows its next date once the date of today is over'
);

select is(
  (select next_starts_on from public.search_events(
    p_q => '終了テスト 毎週の教室',
    p_to => (now() at time zone 'Asia/Tokyo')::date)),
  (now() at time zone 'Asia/Tokyo')::date,
  'a list of today still shows the date of today for an event that is over for today and held again later'
);

select is(
  (select next_starts_on from public.search_events(p_q => '終了テスト 終わりの時刻が分からない催し')),
  (now() at time zone 'Asia/Tokyo')::date,
  'an event with no known end time is not taken for ended until its day is over'
);

select is(
  (select count(*)::int from public.search_events(p_q => '終了テスト', p_sort => 'new', p_limit => 3)),
  3,
  'sorting by newest still pages through the same events'
);

select is(
  (select next_starts_on from public.search_events(p_q => '境目テスト 夜から日付をまたぐ催し')),
  (now() at time zone 'Asia/Tokyo')::date,
  'an event whose end time is earlier than its start time ends on the next day, so it is not taken for over before it starts'
);

select is(
  (select name from public.search_events(p_q => '境目テスト') offset 2 limit 1),
  '境目テスト 明日の催し',
  'an event held over several days is not over until its last day is, since its card shows no times'
);

select * from finish();
rollback;
