create or replace function public.search_events(
  p_q text default null,
  p_cities text[] default null,
  p_categories text[] default null,
  p_from date default null,
  p_to date default null,
  p_free boolean default null,
  p_sort text default 'date',
  p_limit integer default 20,
  p_offset integer default 0,
  p_areas text[] default null,
  p_place text default null
) returns table (
  public_id text,
  name text,
  city_slug text,
  city_name text,
  category_slug text,
  category_name text,
  venue_name text,
  is_free boolean,
  fee_text text,
  event_status text,
  next_starts_on date,
  next_ends_on date,
  next_start_time time,
  next_end_time time,
  audiences text[],
  last_verified_at timestamptz,
  published_at timestamptz,
  source_names text[],
  total_count bigint
)
language sql stable
security invoker
set search_path = ''
as $$
  with bounds as (
    select coalesce(p_from, (now() at time zone 'Asia/Tokyo')::date) as d_from,
           coalesce(p_to, date '9999-12-31') as d_to,
           now() at time zone 'Asia/Tokyo' as local_now
  ),
  matched as (
    select e.*, ev.venue_name, ev.is_free, ev.fee_text, ev.event_status::text as event_status, ev.audiences,
      next_occ.starts_on as next_starts_on, next_occ.ends_on as next_ends_on,
      next_occ.start_time as next_start_time, next_occ.end_time as next_end_time, next_occ.ended
    from public.entities e
    join public.events ev on ev.entity_id = e.id
    cross join bounds b
    cross join lateral (
      select o.starts_on, o.ends_on, o.start_time, o.end_time,
        case
          when o.starts_on = o.ends_on and o.start_time is not null and o.end_time is not null
            then o.ends_on + o.end_time + case when o.end_time < o.start_time then interval '1 day' else interval '0' end
          else o.ends_on + time '24:00'
        end <= b.local_now as ended
      from public.event_occurrences o
      where o.event_id = e.id and o.ends_on >= b.d_from and o.starts_on <= b.d_to
      order by ended, o.starts_on, o.start_time nulls first
      limit 1
    ) next_occ
    where e.kind = 'event'
      and e.status in ('published', 'stale')
      and (p_q is null or p_q = '' or e.search_text operator(extensions.&@~) extensions.pgroonga_query_escape(p_q))
      and (p_cities is null or cardinality(p_cities) = 0
        or e.city_id in (select c.id from public.cities c where c.slug = any (p_cities)))
      and (p_categories is null or cardinality(p_categories) = 0
        or e.category_id in (select g.id from public.categories g where g.kind = 'event' and g.slug = any (p_categories)))
      and (p_free is null or ev.is_free = p_free)
      and (p_place is null or ev.place_id = (select pe.id from public.entities pe where pe.public_id = p_place))
      and (p_areas is null or cardinality(p_areas) = 0 or exists (
        select 1 from public.entity_areas ea join public.areas ar on ar.id = ea.area_id
        where ea.entity_id = e.id and ar.slug = any (p_areas)))
  )
  select m.public_id, m.name, c.slug, c.name, g.slug, g.name, m.venue_name, m.is_free, m.fee_text, m.event_status,
    m.next_starts_on, m.next_ends_on, m.next_start_time, m.next_end_time, m.audiences, m.last_verified_at,
    m.published_at,
    array(
      select distinct s.name from public.entity_sources es join public.sources s on s.id = es.source_id
      where es.entity_id = m.id order by s.name
    ),
    count(*) over ()
  from matched m
  cross join bounds b
  left join public.cities c on c.id = m.city_id
  left join public.categories g on g.id = m.category_id
  order by
    case when p_sort = 'new' then m.published_at end desc nulls last,
    m.ended,
    case when m.next_starts_on >= b.d_from then m.next_starts_on else least(m.next_ends_on, b.d_from + 7) end,
    m.next_ends_on, m.next_start_time nulls first, m.name, m.public_id
  limit greatest(least(p_limit, 100), 1) offset greatest(p_offset, 0)
$$;
