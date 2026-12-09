drop function public.search_events(text, text[], text[], date, date, boolean, text, integer, integer);
drop function public.search_places(public.entity_kind, text, text[], text[], text[], boolean, text, integer, integer);

create function public.search_events(
  p_q text default null,
  p_cities text[] default null,
  p_categories text[] default null,
  p_from date default null,
  p_to date default null,
  p_free boolean default null,
  p_sort text default 'date',
  p_limit integer default 20,
  p_offset integer default 0,
  p_areas text[] default null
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
           coalesce(p_to, date '9999-12-31') as d_to
  ),
  matched as (
    select e.*, ev.venue_name, ev.is_free, ev.fee_text, ev.event_status::text as event_status, ev.audiences,
      next_occ.starts_on as next_starts_on, next_occ.ends_on as next_ends_on,
      next_occ.start_time as next_start_time, next_occ.end_time as next_end_time
    from public.entities e
    join public.events ev on ev.entity_id = e.id
    cross join bounds b
    cross join lateral (
      select o.starts_on, o.ends_on, o.start_time, o.end_time
      from public.event_occurrences o
      where o.event_id = e.id and o.ends_on >= b.d_from and o.starts_on <= b.d_to
      order by o.starts_on, o.start_time nulls first
      limit 1
    ) next_occ
    where e.kind = 'event'
      and e.status in ('published', 'stale')
      and (p_q is null or p_q = '' or e.search_text operator(extensions.&@~) p_q)
      and (p_cities is null or cardinality(p_cities) = 0
        or e.city_id in (select c.id from public.cities c where c.slug = any (p_cities)))
      and (p_categories is null or cardinality(p_categories) = 0
        or e.category_id in (select g.id from public.categories g where g.kind = 'event' and g.slug = any (p_categories)))
      and (p_free is null or ev.is_free = p_free)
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
  left join public.cities c on c.id = m.city_id
  left join public.categories g on g.id = m.category_id
  order by
    case when p_sort = 'new' then m.published_at end desc nulls last,
    m.next_starts_on, m.next_start_time nulls first, m.name
  limit greatest(least(p_limit, 100), 1) offset greatest(p_offset, 0)
$$;

create function public.search_places(
  p_kind public.entity_kind,
  p_q text default null,
  p_cities text[] default null,
  p_categories text[] default null,
  p_amenities text[] default null,
  p_free boolean default null,
  p_sort text default 'name',
  p_limit integer default 20,
  p_offset integer default 0,
  p_areas text[] default null
) returns table (
  public_id text,
  name text,
  city_slug text,
  city_name text,
  category_slug text,
  category_name text,
  area_names text[],
  address text,
  hours_text text,
  fee_text text,
  is_free boolean,
  amenities jsonb,
  last_verified_at timestamptz,
  published_at timestamptz,
  source_names text[],
  total_count bigint
)
language sql stable
security invoker
set search_path = ''
as $$
  select e.public_id, e.name, c.slug, c.name, g.slug, g.name,
    array(
      select a.name from public.entity_areas ea join public.areas a on a.id = ea.area_id
      where ea.entity_id = e.id order by a.name
    ),
    p.address, p.hours_text, p.fee_text, p.is_free,
    coalesce(
      (select jsonb_object_agg(pa.amenity, pa.value) from public.place_amenities pa where pa.place_id = e.id),
      '{}'::jsonb
    ),
    e.last_verified_at, e.published_at,
    array(
      select distinct s.name from public.entity_sources es join public.sources s on s.id = es.source_id
      where es.entity_id = e.id order by s.name
    ),
    count(*) over ()
  from public.entities e
  join public.places p on p.entity_id = e.id
  left join public.cities c on c.id = e.city_id
  left join public.categories g on g.id = e.category_id
  where e.kind = p_kind
    and e.status in ('published', 'stale')
    and (p_q is null or p_q = '' or e.search_text operator(extensions.&@~) p_q)
    and (p_cities is null or cardinality(p_cities) = 0 or c.slug = any (p_cities))
    and (p_categories is null or cardinality(p_categories) = 0 or g.slug = any (p_categories))
    and (p_free is null or p.is_free = p_free)
    and (p_areas is null or cardinality(p_areas) = 0 or exists (
      select 1 from public.entity_areas ea join public.areas ar on ar.id = ea.area_id
      where ea.entity_id = e.id and ar.slug = any (p_areas)))
    and (
      p_amenities is null or cardinality(p_amenities) = 0
      or (
        select count(*) from public.place_amenities pa
        where pa.place_id = e.id and pa.amenity = any (p_amenities) and pa.value = 'yes'
      ) = cardinality(p_amenities)
    )
  order by
    case when p_sort = 'new' then e.published_at end desc nulls last,
    c.sort_order, e.name
  limit greatest(least(p_limit, 100), 1) offset greatest(p_offset, 0)
$$;

create function public.list_regions() returns table (
  slug text,
  name text,
  region_type text,
  description text,
  sort_order integer
)
language sql stable
security invoker
set search_path = ''
as $$
  select c.slug, c.name, 'city', null::text, c.sort_order from public.cities c
  union all
  select a.slug, a.name, 'area', a.description, 1000 from public.areas a
  order by 5, 2
$$;

create function public.region_counts(p_slug text) returns table (
  kind text,
  category_slug text,
  category_name text,
  count bigint
)
language sql stable
security invoker
set search_path = ''
as $$
  select e.kind::text, g.slug, g.name, count(*)
  from public.entities e
  left join public.categories g on g.id = e.category_id
  where e.status in ('published', 'stale')
    and (
      e.city_id = (select c.id from public.cities c where c.slug = p_slug)
      or exists (
        select 1 from public.entity_areas ea join public.areas ar on ar.id = ea.area_id
        where ea.entity_id = e.id and ar.slug = p_slug
      )
    )
    and (
      e.kind <> 'event'
      or exists (
        select 1 from public.event_occurrences o
        where o.event_id = e.id and o.ends_on >= (now() at time zone 'Asia/Tokyo')::date
      )
    )
  group by 1, 2, 3
  order by 1, 4 desc
$$;

create or replace function public.areas_slug_not_city() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.cities where slug = new.slug) then
    raise exception 'area slug % is already used by a city', new.slug using errcode = '23505';
  end if;
  return new;
end;
$$;

create trigger areas_slug_not_city before insert or update of slug on public.areas
for each row execute function public.areas_slug_not_city();

grant execute on function public.search_events to anon, authenticated;
grant execute on function public.search_places to anon, authenticated;
grant execute on function public.list_regions to anon, authenticated;
grant execute on function public.region_counts to anon, authenticated;
