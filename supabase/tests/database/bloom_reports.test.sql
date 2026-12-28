begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into public.sources (id, slug, name, url, fetch_method, license, attribution, commercial_use, permission_required, enabled)
values ('00000000-0000-0000-0000-0000000000b1', 'bloom-example', '市「開花情報」', 'https://example.com', 'html', '事実とリンクだけ', '市', 'allowed', false, true);

insert into public.bloom_reports (guide, spot, variety, observed_on, stage, words, source_id, source_url) values
  ('sakura', 'example-park', null, '2027-03-27', 'opening', '3分咲き', '00000000-0000-0000-0000-0000000000b1', 'https://example.com');

select throws_ok(
  $$ insert into public.bloom_reports (guide, spot, variety, observed_on, stage, words, source_id, source_url) values
       ('sakura', 'example-park', null, '2027-03-27', 'peak', '満開', '00000000-0000-0000-0000-0000000000b1', 'https://example.com') $$,
  '23505', null,
  'a source has one state for a place on one day, also when it does not name the kind of tree'
);
select lives_ok(
  $$ insert into public.bloom_reports (guide, spot, variety, observed_on, stage, words, source_id, source_url) values
       ('sakura', 'example-park', '枝垂れ桜', '2027-03-27', 'peak', '満開', '00000000-0000-0000-0000-0000000000b1', 'https://example.com') $$,
  'two kinds of tree at one place can be in different states on the same day'
);
select throws_ok(
  $$ insert into public.bloom_reports (guide, spot, observed_on, stage, words, source_id, source_url) values
       ('sakura', 'other-park', '2027-03-27', 'half', '5分咲き', '00000000-0000-0000-0000-0000000000b1', 'https://example.com') $$,
  '23514', null,
  'a stage that the map has no colour for is refused'
);
select throws_ok(
  $$ insert into public.bloom_reports (guide, spot, observed_on, stage, words, source_id, source_url) values
       ('sakura', 'other-park', '2027-03-27', 'peak', '満開', '00000000-0000-0000-0000-0000000000b1', 'javascript:alert(1)') $$,
  '23514', null,
  'a report links only to a web page'
);

insert into public.bloom_reports (guide, spot, observed_on, stage, words, source_id, source_url, withdrawn_at) values
  ('sakura', 'other-park', '2027-04-05', 'peak', '満開', '00000000-0000-0000-0000-0000000000b1', 'https://example.com', now());

set local role anon;
select is(
  (select count(*)::int from public.bloom_reports where spot = 'other-park'), 0,
  'a report that the city took back is kept for the record but visitors never see it'
);
select is((select count(*)::int from public.bloom_reports), 2, 'visitors can read the reports without logging in');
select throws_ok(
  $$ insert into public.bloom_reports (guide, spot, observed_on, stage, words, source_id, source_url) values
       ('sakura', 'other-park', '2027-03-27', 'peak', '満開', '00000000-0000-0000-0000-0000000000b1', 'https://example.com') $$,
  '42501', null,
  'visitors cannot write a report'
);
select throws_ok(
  $$ update public.bloom_reports set stage = 'over' $$,
  '42501', null,
  'visitors cannot change a report'
);
reset role;
select table_privs_are(
  'public', 'bloom_reports', 'anon', array['SELECT'],
  'the table itself lets visitors read, since a Supabase project no longer opens a new table to the site'
);

select * from finish();
rollback;
