insert into public.categories (kind, slug, name, sort_order) values
  ('facility', 'childcare', '児童館・子育て支援', 45)
on conflict do nothing;
