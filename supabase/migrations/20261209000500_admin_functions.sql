create function public.require_admin() returns void
language plpgsql stable
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
end;
$$;

create function public.admin_snapshot(p_entity_id uuid) returns jsonb
language sql stable
security invoker
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'name', e.name,
    'summary', e.summary,
    'city_slug', c.slug,
    'category_slug', g.slug
  ))
  || coalesce((
    select jsonb_build_object(
      'address', p.address,
      'latitude', extensions.st_y(p.location::extensions.geometry),
      'longitude', extensions.st_x(p.location::extensions.geometry),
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
  ), '{}'::jsonb)
  || coalesce((
    select jsonb_build_object(
      'event_status', ev.event_status,
      'venue_name', ev.venue_name,
      'address', ev.address,
      'is_free', ev.is_free,
      'fee_text', ev.fee_text,
      'audiences', to_jsonb(ev.audiences),
      'official_url', ev.official_url,
      'application_url', ev.application_url,
      'occurrences', coalesce((
        select jsonb_agg(jsonb_build_object(
          'starts_on', o.starts_on, 'ends_on', o.ends_on, 'start_time', o.start_time, 'end_time', o.end_time
        ) order by o.starts_on, o.start_time)
        from public.event_occurrences o where o.event_id = ev.entity_id
      ), '[]'::jsonb)
    )
    from public.events ev where ev.entity_id = e.id
  ), '{}'::jsonb)
  from public.entities e
  left join public.cities c on c.id = e.city_id
  left join public.categories g on g.id = e.category_id
  where e.id = p_entity_id
$$;

create function public.admin_apply_changes(p_entity_id uuid, p_changes jsonb, p_reason text)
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
    if p_changes ? 'latitude' then
      delete from public.entity_areas where entity_id = p_entity_id;
      insert into public.entity_areas (entity_id, area_id)
      select p_entity_id, a.id from public.areas a join public.places p on p.entity_id = p_entity_id
      where p.location is not null and extensions.st_covers(a.boundary, p.location);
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

create function public.admin_update_entity(p_entity_id uuid, p_changes jsonb) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  return public.admin_apply_changes(p_entity_id, p_changes, 'edited by admin');
end;
$$;

create function public.admin_approve_review(p_review_id uuid, p_changes jsonb default null, p_note text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_entity uuid;
  v_state public.review_state;
begin
  perform public.require_admin();
  select entity_id, state into v_entity, v_state from public.review_queue where id = p_review_id for update;
  if v_entity is null then
    raise exception 'review not found' using errcode = 'P0002';
  end if;
  if v_state <> 'open' then
    raise exception 'review is already resolved' using errcode = '55000';
  end if;
  perform public.admin_apply_changes(v_entity, p_changes, 'corrected during review');
  update public.entities set
    status = 'published',
    published_at = coalesce(published_at, now()),
    last_verified_at = now(),
    verification = 'human_verified'
  where id = v_entity;
  update public.review_queue set
    state = 'approved', resolved_at = now(), assignee = auth.uid(),
    resolution = jsonb_strip_nulls(jsonb_build_object('note', p_note, 'changes', p_changes))
  where id = p_review_id;
  update public.review_queue set
    state = 'approved', resolved_at = now(), assignee = auth.uid(),
    resolution = jsonb_build_object('note', 'resolved together with ' || p_review_id::text)
  where entity_id = v_entity and state = 'open' and reason in ('new', 'missing_required', 'evidence_mismatch', 'stale');
  insert into public.entity_revisions (entity_id, actor, actor_user, reason, changes)
  values (v_entity, 'human', auth.uid(), 'approved', jsonb_build_object('status', jsonb_build_object('after', 'published')));
end;
$$;

create function public.admin_reject_review(p_review_id uuid, p_note text default null) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_entity uuid;
  v_state public.review_state;
  v_reason public.review_reason;
begin
  perform public.require_admin();
  select entity_id, state, reason into v_entity, v_state, v_reason
  from public.review_queue where id = p_review_id for update;
  if v_entity is null then
    raise exception 'review not found' using errcode = 'P0002';
  end if;
  if v_state <> 'open' then
    raise exception 'review is already resolved' using errcode = '55000';
  end if;
  update public.review_queue set
    state = 'rejected', resolved_at = now(), assignee = auth.uid(),
    resolution = jsonb_strip_nulls(jsonb_build_object('note', p_note))
  where id = p_review_id;
  if v_reason in ('new', 'missing_required', 'evidence_mismatch') then
    update public.entities set status = 'archived'
    where id = v_entity and status in ('discovered', 'extracted', 'pending_review');
    if found then
      insert into public.entity_revisions (entity_id, actor, actor_user, reason, changes)
      values (v_entity, 'human', auth.uid(), 'rejected', jsonb_build_object('status', jsonb_build_object('after', 'archived')));
    end if;
  end if;
end;
$$;

create function public.admin_set_status(p_entity_id uuid, p_status public.entity_status, p_note text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_before public.entity_status;
begin
  perform public.require_admin();
  if p_status not in ('published', 'archived', 'pending_review') then
    raise exception 'status % cannot be set by hand', p_status using errcode = '22023';
  end if;
  select status into v_before from public.entities where id = p_entity_id for update;
  if v_before is null then
    raise exception 'entity not found' using errcode = 'P0002';
  end if;
  update public.entities set
    status = p_status,
    published_at = case when p_status = 'published' then coalesce(published_at, now()) else published_at end,
    last_verified_at = case when p_status = 'published' then now() else last_verified_at end
  where id = p_entity_id;
  insert into public.entity_revisions (entity_id, actor, actor_user, reason, changes)
  values (p_entity_id, 'human', auth.uid(), coalesce(p_note, 'status changed by admin'),
    jsonb_build_object('status', jsonb_build_object('before', v_before, 'after', p_status)));
end;
$$;

create function public.admin_decide_duplicate(p_candidate_id uuid, p_decision public.duplicate_decision, p_keep uuid default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_a uuid;
  v_b uuid;
  v_drop uuid;
begin
  perform public.require_admin();
  select entity_a, entity_b into v_a, v_b from public.duplicate_candidates where id = p_candidate_id for update;
  if v_a is null then
    raise exception 'candidate not found' using errcode = 'P0002';
  end if;
  if p_decision = 'same' and (p_keep is null or p_keep not in (v_a, v_b)) then
    raise exception 'choose which entity to keep' using errcode = '22023';
  end if;
  update public.duplicate_candidates set decision = p_decision, decided_at = now() where id = p_candidate_id;
  update public.review_queue set state = 'approved', resolved_at = now(), assignee = auth.uid(),
    resolution = jsonb_build_object('duplicate', p_decision)
  where entity_id in (v_a, v_b) and reason = 'duplicate' and state = 'open';
  if p_decision = 'same' then
    v_drop := case when p_keep = v_a then v_b else v_a end;
    update public.entities set status = 'archived' where id = v_drop;
    insert into public.entity_relations (from_id, to_id, relation)
    values (v_drop, p_keep, 'same_series') on conflict do nothing;
    insert into public.entity_revisions (entity_id, actor, actor_user, reason, changes)
    values (v_drop, 'human', auth.uid(), 'merged as duplicate',
      jsonb_build_object('status', jsonb_build_object('after', 'archived'), 'kept', p_keep));
  end if;
end;
$$;

create function public.admin_create_entity(p_kind public.entity_kind, p_name text, p_changes jsonb default '{}'::jsonb)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_public_id text;
  v_source uuid;
begin
  perform public.require_admin();
  insert into public.sources (slug, name, url, fetch_method, license, attribution, commercial_use, permission_required,
    enabled, notes)
  values ('manual', '運営者が確かめた情報', 'https://tsukuba-about.com/', 'manual', '運営者の確認', '運営者が公式サイトで確かめた情報',
    'allowed', false, false, '管理画面から手で入れたデータ')
  on conflict (slug) do nothing;
  select id into v_source from public.sources where slug = 'manual';
  insert into public.entities (kind, status, verification, name, field_origins)
  values (p_kind, 'pending_review', 'human_verified', p_name,
    jsonb_build_object('name', jsonb_build_object('by', 'human', 'user', auth.uid())))
  returning id, public_id into v_id, v_public_id;
  if p_kind = 'event' then
    insert into public.events (entity_id) values (v_id);
  else
    insert into public.places (entity_id, kind) values (v_id, p_kind);
  end if;
  insert into public.entity_sources (entity_id, source_id, external_key, source_url)
  values (v_id, v_source, v_public_id, coalesce(p_changes ->> 'official_url', 'https://tsukuba-about.com/'));
  perform public.admin_apply_changes(v_id, p_changes - 'name', 'created by admin');
  insert into public.entity_revisions (entity_id, actor, actor_user, reason, changes)
  values (v_id, 'human', auth.uid(), 'created', jsonb_build_object('name', jsonb_build_object('after', p_name)));
  return v_public_id;
end;
$$;

revoke execute on function public.admin_apply_changes from public, anon;
revoke execute on function public.admin_snapshot from public, anon;
revoke execute on function public.admin_update_entity from public, anon;
revoke execute on function public.admin_approve_review from public, anon;
revoke execute on function public.admin_reject_review from public, anon;
revoke execute on function public.admin_set_status from public, anon;
revoke execute on function public.admin_decide_duplicate from public, anon;
revoke execute on function public.admin_create_entity from public, anon;
grant execute on function public.admin_apply_changes, public.admin_snapshot, public.admin_update_entity, public.admin_approve_review,
  public.admin_reject_review, public.admin_set_status, public.admin_decide_duplicate, public.admin_create_entity
  to authenticated;
