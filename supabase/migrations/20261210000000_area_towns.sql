alter table public.areas add column towns text[] not null default '{}';

update public.areas set towns = array['研究学園', '学園南', '学園の森'] where slug = 'kenkyu-gakuen';
update public.areas set towns = array['吾妻', '竹園', '東新井', '千現'] where slug = 'tsukuba-station';
update public.areas set towns = array['天王台', '天久保', '春日', '一の矢'] where slug = 'tsukuba-univ';

update public.areas set description = '研究学園、学園南、学園の森と、研究学園駅から半径1.2km' where slug = 'kenkyu-gakuen';
update public.areas set description = '吾妻、竹園、東新井、千現と、つくば駅から半径1km' where slug = 'tsukuba-station';
update public.areas set description = '天王台、天久保、春日、一の矢と、筑波大学の筑波キャンパスとその周り' where slug = 'tsukuba-univ';

create function private.address_in_towns(p_address text, p_city_name text, p_towns text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select exists (
    select 1 from unnest(p_towns) as town
    where regexp_replace(normalize(p_address, nfkc), '^\s*(茨城県)?\s*' || p_city_name || '\s*', '') like town || '%'
  )
$$;

create function private.entity_area_ids(p_entity_id uuid)
returns setof uuid
language sql
stable
set search_path = ''
as $$
  with spots as (
    select e.city_id, c.name as city_name, p.address, p.location
    from public.entities e
    join public.cities c on c.id = e.city_id
    join public.places p on p.entity_id = e.id
    where e.id = p_entity_id
    union all
    select e.city_id, c.name, ev.address, ev.location
    from public.entities e
    join public.cities c on c.id = e.city_id
    join public.events ev on ev.entity_id = e.id
    where e.id = p_entity_id
    union all
    select e.city_id, c.name, p.address, p.location
    from public.entities e
    join public.cities c on c.id = e.city_id
    join public.events ev on ev.entity_id = e.id
    join public.places p on p.entity_id = ev.place_id
    where e.id = p_entity_id
  )
  select distinct a.id
  from public.areas a
  join spots s on true
  where (s.location is not null and extensions.st_covers(a.boundary, s.location))
     or (s.address is not null
         and exists (select 1 from public.area_cities ac where ac.area_id = a.id and ac.city_id = s.city_id)
         and private.address_in_towns(s.address, s.city_name, a.towns))
$$;

create function private.refresh_entity_areas(p_entity_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.entity_areas where entity_id = p_entity_id;
  insert into public.entity_areas (entity_id, area_id)
  select p_entity_id, area_id from private.entity_area_ids(p_entity_id) as area_id;
end;
$$;

create function private.refresh_all_entity_areas()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    select entity_id from public.places union select entity_id from public.events
  loop
    perform private.refresh_entity_areas(v_id);
  end loop;
end;
$$;

revoke execute on function private.address_in_towns, private.entity_area_ids, private.refresh_entity_areas,
  private.refresh_all_entity_areas from public, anon, authenticated;

create function private.on_place_saved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event uuid;
begin
  perform private.refresh_entity_areas(new.entity_id);
  for v_event in select entity_id from public.events where place_id = new.entity_id loop
    perform private.refresh_entity_areas(v_event);
  end loop;
  return null;
end;
$$;

create function private.on_event_saved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.refresh_entity_areas(new.entity_id);
  return null;
end;
$$;

create function private.on_entity_city_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.refresh_entity_areas(new.id);
  return null;
end;
$$;

create function private.on_areas_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.refresh_all_entity_areas();
  return null;
end;
$$;

revoke execute on function private.on_place_saved, private.on_event_saved, private.on_entity_city_changed,
  private.on_areas_changed from public, anon, authenticated;

create trigger places_assign_areas
after insert or update of address, location on public.places
for each row execute function private.on_place_saved();

create trigger events_assign_areas
after insert or update of address, location, place_id on public.events
for each row execute function private.on_event_saved();

create trigger entities_assign_areas
after update of city_id on public.entities
for each row when (old.city_id is distinct from new.city_id) execute function private.on_entity_city_changed();

create trigger areas_reassign
after update of towns, boundary on public.areas
for each statement execute function private.on_areas_changed();

create trigger area_cities_reassign
after insert or delete on public.area_cities
for each statement execute function private.on_areas_changed();

create or replace function public.admin_apply_changes(p_entity_id uuid, p_changes jsonb, p_reason text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_kind public.entity_kind;
  v_before jsonb;
  v_after jsonb;
  v_key text;
  v_entity_fields text[] := array['name', 'summary', 'city_slug', 'category_slug'];
  v_place_fields text[] := array['address', 'latitude', 'longitude', 'hours_text', 'closed_days_text', 'is_free',
    'fee_text', 'reservation_text', 'conditions_text', 'access_text', 'official_url', 'amenities'];
  v_event_fields text[] := array['event_status', 'venue_name', 'address', 'is_free', 'fee_text', 'audiences',
    'official_url', 'application_url', 'occurrences'];
  v_allowed text[];
  v_changes jsonb := '{}'::jsonb;
  v_origins jsonb;
  v_occurrence jsonb;
  v_amenity record;
begin
  perform public.require_admin();
  if p_changes is null or p_changes = '{}'::jsonb then
    return '{}'::jsonb;
  end if;
  select kind into v_kind from public.entities where id = p_entity_id for update;
  if v_kind is null then
    raise exception 'entity not found' using errcode = 'P0002';
  end if;
  v_allowed := v_entity_fields || case when v_kind = 'event' then v_event_fields else v_place_fields end;
  for v_key in select jsonb_object_keys(p_changes) loop
    if not v_key = any (v_allowed) then
      raise exception 'field % cannot be edited for %', v_key, v_kind using errcode = '22023';
    end if;
  end loop;
  if (p_changes ? 'latitude') <> (p_changes ? 'longitude') then
    raise exception 'latitude and longitude must be changed together' using errcode = '22023';
  end if;

  v_before := public.admin_snapshot(p_entity_id);

  update public.entities e set
    name = case when p_changes ? 'name' then p_changes ->> 'name' else e.name end,
    summary = case when p_changes ? 'summary' then nullif(p_changes ->> 'summary', '') else e.summary end,
    city_id = case when p_changes ? 'city_slug'
      then (select id from public.cities where slug = p_changes ->> 'city_slug') else e.city_id end,
    category_id = case when p_changes ? 'category_slug'
      then (select id from public.categories where kind = v_kind and slug = p_changes ->> 'category_slug')
      else e.category_id end
  where e.id = p_entity_id;

  if v_kind = 'event' then
    update public.events ev set
      event_status = case when p_changes ? 'event_status'
        then (p_changes ->> 'event_status')::public.event_status else ev.event_status end,
      venue_name = case when p_changes ? 'venue_name' then nullif(p_changes ->> 'venue_name', '') else ev.venue_name end,
      address = case when p_changes ? 'address' then nullif(p_changes ->> 'address', '') else ev.address end,
      is_free = case when p_changes ? 'is_free' then (p_changes ->> 'is_free')::boolean else ev.is_free end,
      fee_text = case when p_changes ? 'fee_text' then nullif(p_changes ->> 'fee_text', '') else ev.fee_text end,
      audiences = case when p_changes ? 'audiences'
        then array(select jsonb_array_elements_text(p_changes -> 'audiences')) else ev.audiences end,
      official_url = case when p_changes ? 'official_url'
        then nullif(p_changes ->> 'official_url', '') else ev.official_url end,
      application_url = case when p_changes ? 'application_url'
        then nullif(p_changes ->> 'application_url', '') else ev.application_url end
    where ev.entity_id = p_entity_id;
    if p_changes ? 'occurrences' then
      delete from public.event_occurrences where event_id = p_entity_id;
      for v_occurrence in select * from jsonb_array_elements(p_changes -> 'occurrences') loop
        insert into public.event_occurrences (event_id, starts_on, ends_on, start_time, end_time)
        values (
          p_entity_id,
          (v_occurrence ->> 'starts_on')::date,
          coalesce((v_occurrence ->> 'ends_on')::date, (v_occurrence ->> 'starts_on')::date),
          (v_occurrence ->> 'start_time')::time,
          (v_occurrence ->> 'end_time')::time
        );
      end loop;
      update public.events ev set
        starts_at = (select min(o.starts_on + coalesce(o.start_time, time '00:00')) at time zone 'Asia/Tokyo'
          from public.event_occurrences o where o.event_id = p_entity_id),
        ends_at = (select max(o.ends_on + coalesce(o.end_time, time '23:59')) at time zone 'Asia/Tokyo'
          from public.event_occurrences o where o.event_id = p_entity_id),
        all_day = not exists (
          select 1 from public.event_occurrences o where o.event_id = p_entity_id and o.start_time is not null
        )
      where ev.entity_id = p_entity_id;
    end if;
  else
    update public.places p set
      address = case when p_changes ? 'address' then nullif(p_changes ->> 'address', '') else p.address end,
      location = case
        when p_changes ? 'latitude' and jsonb_typeof(p_changes -> 'latitude') = 'null' then null
        when p_changes ? 'latitude' then extensions.st_setsrid(extensions.st_makepoint(
          (p_changes ->> 'longitude')::float8, (p_changes ->> 'latitude')::float8), 4326)::extensions.geography
        else p.location end,
      hours_text = case when p_changes ? 'hours_text' then nullif(p_changes ->> 'hours_text', '') else p.hours_text end,
      closed_days_text = case when p_changes ? 'closed_days_text'
        then nullif(p_changes ->> 'closed_days_text', '') else p.closed_days_text end,
      is_free = case when p_changes ? 'is_free' then (p_changes ->> 'is_free')::boolean else p.is_free end,
      fee_text = case when p_changes ? 'fee_text' then nullif(p_changes ->> 'fee_text', '') else p.fee_text end,
      reservation_text = case when p_changes ? 'reservation_text'
        then nullif(p_changes ->> 'reservation_text', '') else p.reservation_text end,
      conditions_text = case when p_changes ? 'conditions_text'
        then nullif(p_changes ->> 'conditions_text', '') else p.conditions_text end,
      access_text = case when p_changes ? 'access_text'
        then nullif(p_changes ->> 'access_text', '') else p.access_text end,
      official_url = case when p_changes ? 'official_url'
        then nullif(p_changes ->> 'official_url', '') else p.official_url end
    where p.entity_id = p_entity_id;
    if p_changes ? 'amenities' then
      for v_amenity in select key, value from jsonb_each_text(p_changes -> 'amenities') loop
        insert into public.place_amenities (place_id, amenity, value)
        values (p_entity_id, v_amenity.key, v_amenity.value::public.amenity_value)
        on conflict (place_id, amenity) do update set value = excluded.value;
      end loop;
    end if;
  end if;

  v_after := public.admin_snapshot(p_entity_id);
  select field_origins into v_origins from public.entities where id = p_entity_id;
  for v_key in select jsonb_object_keys(p_changes) loop
    if (v_before -> v_key) is distinct from (v_after -> v_key) then
      v_changes := v_changes || jsonb_build_object(v_key, jsonb_build_object('before', v_before -> v_key, 'after', v_after -> v_key));
    end if;
    v_origins := v_origins || jsonb_build_object(v_key, jsonb_build_object('by', 'human', 'user', auth.uid()));
  end loop;

  update public.entities set
    field_origins = v_origins,
    search_extra = coalesce(v_after ->> 'address', '') || ' ' || coalesce(v_after ->> 'venue_name', '')
  where id = p_entity_id;

  if v_changes <> '{}'::jsonb then
    insert into public.entity_revisions (entity_id, actor, actor_user, reason, changes)
    values (p_entity_id, 'human', auth.uid(), p_reason, v_changes);
  end if;
  return v_changes;
end;
$$;


select private.refresh_all_entity_areas();
