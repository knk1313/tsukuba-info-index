insert into public.cities (slug, name, pref_code, city_code, sort_order) values
  ('tsukuba', 'つくば市', '08', '08220', 10),
  ('tsuchiura', '土浦市', '08', '08203', 20),
  ('ushiku', '牛久市', '08', '08219', 30),
  ('tsukubamirai', 'つくばみらい市', '08', '08235', 40),
  ('moriya', '守谷市', '08', '08224', 50),
  ('joso', '常総市', '08', '08211', 60),
  ('shimotsuma', '下妻市', '08', '08210', 70),
  ('ami', '阿見町', '08', '08443', 80),
  ('toride', '取手市', '08', '08217', 90),
  ('ryugasaki', '龍ケ崎市', '08', '08208', 100);

insert into public.categories (kind, slug, name, sort_order) values
  ('event', 'community', '地域イベント', 10),
  ('event', 'festival', '祭り・フェス', 20),
  ('event', 'music-culture', '音楽・文化', 30),
  ('event', 'sports', 'スポーツ', 40),
  ('event', 'kids', '子供向け', 50),
  ('event', 'exhibition-workshop', '展示・ワークショップ', 60),
  ('event', 'it-business', 'IT・ビジネス', 70),
  ('event', 'other', 'その他', 99),
  ('facility', 'library', '図書館', 10),
  ('facility', 'sports', '体育館・スポーツ施設', 20),
  ('facility', 'community-center', '公民館・交流センター', 30),
  ('facility', 'culture', '文化施設', 40),
  ('facility', 'study-space', '学習スペース', 50),
  ('facility', 'other', 'その他の公共施設', 99),
  ('spot', 'park', '公園', 10),
  ('spot', 'tourist', '観光スポット', 20),
  ('spot', 'viewpoint', '展望スポット', 30),
  ('spot', 'museum', '博物館・美術館', 40),
  ('spot', 'leisure', 'レジャー施設', 50),
  ('spot', 'nature', '自然スポット', 60),
  ('spot', 'other', 'その他のお出かけ先', 99),
  ('workspace', 'coworking', 'コワーキングスペース', 10),
  ('workspace', 'study-room', '自習スペース', 20),
  ('workspace', 'cafe', 'カフェ', 30),
  ('workspace', 'rental-space', 'レンタルスペース', 40),
  ('workspace', 'other', 'その他の作業場所', 99);

insert into public.areas (slug, name, description, boundary, towns) values
  ('kenkyu-gakuen', '研究学園', '研究学園、学園南、学園の森と、研究学園駅から半径1.2km',
    extensions.st_buffer(extensions.st_setsrid(extensions.st_makepoint(140.0828, 36.0816), 4326)::extensions.geography, 1200),
    array['研究学園', '学園南', '学園の森']),
  ('tsukuba-station', 'つくば駅周辺', '吾妻、竹園、東新井、千現と、つくば駅から半径1km',
    extensions.st_buffer(extensions.st_setsrid(extensions.st_makepoint(140.1112, 36.0826), 4326)::extensions.geography, 1000),
    array['吾妻', '竹園', '東新井', '千現']),
  ('tsukuba-univ', '筑波大学周辺', '天王台、天久保、春日、一の矢と、筑波大学の筑波キャンパスとその周り',
    extensions.st_makeenvelope(140.0900, 36.0920, 140.1180, 36.1280, 4326)::extensions.geography,
    array['天王台', '天久保', '春日', '一の矢']);

insert into public.area_cities (area_id, city_id)
select a.id, c.id from public.areas a cross join public.cities c where c.slug = 'tsukuba';
