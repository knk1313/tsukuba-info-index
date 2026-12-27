create or replace function public.get_entity(p_public_id text) returns jsonb
language sql stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'public_id', e.public_id,
    'kind', e.kind,
    'status', e.status,
    'name', e.name,
    'summary', e.summary,
    'city', case when c.id is null then null else jsonb_build_object('slug', c.slug, 'name', c.name) end,
    'category', case when g.id is null then null else jsonb_build_object('slug', g.slug, 'name', g.name) end,
    'areas', coalesce((
      select jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name) order by a.name)
      from public.entity_areas ea join public.areas a on a.id = ea.area_id where ea.entity_id = e.id
    ), '[]'::jsonb),
    'last_verified_at', e.last_verified_at,
    'last_fetched_at', e.last_fetched_at,
    'first_seen_at', e.first_seen_at,
    'event', (
      select jsonb_build_object(
        'event_status', ev.event_status,
        'venue_name', ev.venue_name,
        'address', ev.address,
        'is_free', ev.is_free,
        'fee_text', ev.fee_text,
        'audiences', ev.audiences,
        'official_url', ev.official_url,
        'application_url', ev.application_url,
        'place_public_id', (select pe.public_id from public.entities pe where pe.id = ev.place_id and pe.status in ('published', 'stale')),
        'place_kind', (select pe.kind from public.entities pe where pe.id = ev.place_id and pe.status in ('published', 'stale')),
        'occurrences', coalesce((
          select jsonb_agg(jsonb_build_object(
            'starts_on', o.starts_on, 'ends_on', o.ends_on, 'start_time', o.start_time, 'end_time', o.end_time
          ) order by o.starts_on, o.start_time)
          from public.event_occurrences o where o.event_id = ev.entity_id
        ), '[]'::jsonb)
      )
      from public.events ev where ev.entity_id = e.id
    ),
    'place', (
      select jsonb_build_object(
        'address', p.address,
        'latitude', case when e.field_origins -> 'latitude' ->> 'matched' is distinct from 'address'
          then extensions.st_y(p.location::extensions.geometry) end,
        'longitude', case when e.field_origins -> 'latitude' ->> 'matched' is distinct from 'address'
          then extensions.st_x(p.location::extensions.geometry) end,
        'hours_text', p.hours_text,
        'closed_days_text', p.closed_days_text,
        'is_free', p.is_free,
        'fee_text', p.fee_text,
        'reservation_text', p.reservation_text,
        'conditions_text', p.conditions_text,
        'access_text', p.access_text,
        'official_url', p.official_url,
        'amenities', coalesce((
          select jsonb_object_agg(pa.amenity, pa.value) from public.place_amenities pa where pa.place_id = p.entity_id
        ), '{}'::jsonb)
      )
      from public.places p where p.entity_id = e.id
    ),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', s.name, 'url', es.source_url, 'retrieved_at', es.last_seen_at, 'license', s.license,
        'attribution', s.attribution
      ) order by s.name)
      from public.entity_sources es join public.sources s on s.id = es.source_id where es.entity_id = e.id
    ), '[]'::jsonb)
  )
  from public.entities e
  left join public.cities c on c.id = e.city_id
  left join public.categories g on g.id = e.category_id
  where e.public_id = p_public_id and e.status in ('published', 'stale')
$$;

create function public.nearby_places(p_public_id text, p_category text, p_limit integer default 6)
returns table (
  public_id text,
  kind public.entity_kind,
  name text,
  city_name text,
  category_name text,
  area_names text[],
  address text,
  hours_text text,
  fee_text text,
  is_free boolean,
  amenities jsonb,
  distance_m double precision
)
language sql stable
security invoker
set search_path = ''
as $$
  with origin as (
    select e.id, coalesce(
      p.location, case when e.field_origins ? 'latitude' then ev.location end, venue.location, ev.location
    ) as location
    from public.entities e
    left join public.places p on p.entity_id = e.id
    left join public.events ev on ev.entity_id = e.id
    left join public.places venue on venue.entity_id = ev.place_id
    where e.public_id = p_public_id and e.status in ('published', 'stale')
  )
  select e.public_id, e.kind, e.name, c.name, g.name,
    array(
      select a.name from public.entity_areas ea join public.areas a on a.id = ea.area_id
      where ea.entity_id = e.id order by a.name
    ),
    p.address, p.hours_text, p.fee_text, p.is_free,
    coalesce(
      (select jsonb_object_agg(pa.amenity, pa.value) from public.place_amenities pa where pa.place_id = e.id),
      '{}'::jsonb
    ),
    extensions.st_distance(p.location, origin.location)
  from origin
  join public.places p on extensions.st_dwithin(p.location, origin.location, 2000)
  join public.entities e on e.id = p.entity_id and e.id <> origin.id
  join public.categories g on g.id = e.category_id and g.slug = p_category
  left join public.cities c on c.id = e.city_id
  where e.status in ('published', 'stale')
  order by extensions.st_distance(p.location, origin.location), e.name
  limit greatest(least(p_limit, 20), 1)
$$;

revoke execute on function public.nearby_places from public;
grant execute on function public.nearby_places to anon, authenticated;

create function private.drop_location_of_old_address()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.address is distinct from old.address
    and new.location is not distinct from old.location
    and exists (
      select 1 from public.entities e
      where e.id = new.entity_id and e.field_origins -> 'latitude' ->> 'matched' = 'address'
    )
  then
    new.location := null;
  end if;
  return new;
end;
$$;

revoke execute on function private.drop_location_of_old_address from public, anon, authenticated;

create trigger drop_location_of_old_address
before update of address on public.places
for each row execute function private.drop_location_of_old_address();
