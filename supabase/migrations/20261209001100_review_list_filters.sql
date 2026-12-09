create function public.admin_list_reviews(
  p_reason text default null,
  p_kind text default null,
  p_source text default null,
  p_limit integer default 50,
  p_offset integer default 0
) returns table (
  id uuid,
  reason text,
  created_at timestamptz,
  entity_public_id text,
  entity_name text,
  entity_kind text,
  source_slug text,
  source_name text,
  total_count bigint
)
language sql stable
security invoker
set search_path = ''
as $$
  select r.id, r.reason::text, r.created_at, e.public_id, e.name, e.kind::text, s.slug, s.name, count(*) over ()
  from public.review_queue r
  join public.entities e on e.id = r.entity_id
  left join lateral (
    select src.slug, src.name from public.entity_sources es join public.sources src on src.id = es.source_id
    where es.entity_id = e.id order by es.first_seen_at limit 1
  ) s on true
  where r.state = 'open'
    and public.is_admin()
    and (p_reason is null or p_reason = '' or r.reason::text = p_reason)
    and (p_kind is null or p_kind = '' or e.kind::text = p_kind)
    and (p_source is null or p_source = '' or s.slug = p_source)
  order by r.created_at, e.name
  limit greatest(least(p_limit, 500), 1) offset greatest(p_offset, 0)
$$;

create function public.admin_review_sources() returns table (slug text, name text, open_count bigint)
language sql stable
security invoker
set search_path = ''
as $$
  select src.slug, src.name, count(distinct r.id)
  from public.review_queue r
  join public.entity_sources es on es.entity_id = r.entity_id
  join public.sources src on src.id = es.source_id
  where r.state = 'open' and public.is_admin()
  group by 1, 2
  order by 3 desc, 2
$$;

revoke execute on function public.admin_list_reviews from public, anon;
revoke execute on function public.admin_review_sources from public, anon;
grant execute on function public.admin_list_reviews, public.admin_review_sources to authenticated;
