create function private.shown_value(p_kind public.entity_kind, p_field text, p_value jsonb, p_at timestamptz) returns jsonb
language sql stable
set search_path = ''
as $$
  select case
    when p_field = 'amenities' and jsonb_typeof(p_value) = 'object' then (
      select jsonb_object_agg(a.key, a.value) from jsonb_each(p_value) a
      where a.value in ('"yes"', '"no"') and a.key not in ('meeting_room', 'free_entry')
    )
    when p_field = 'occurrences' then case when jsonb_typeof(p_value) = 'array' then (
      select jsonb_agg(o.value order by o.value) from jsonb_array_elements(p_value) o
      where o.value ->> 'ends_on' >= to_char(p_at at time zone 'Asia/Tokyo', 'YYYY-MM-DD')
    ) end
    when p_field = 'event_status' then case when p_value in ('"cancelled"', '"postponed"') then p_value end
    when p_field in ('latitude', 'longitude') then case when p_kind <> 'event' then nullif(p_value, 'null') end
    when p_field in (
      'name', 'summary', 'city_slug', 'category_slug', 'address', 'hours_text', 'closed_days_text', 'is_free', 'fee_text',
      'reservation_text', 'conditions_text', 'access_text', 'official_url', 'venue_name', 'audiences',
      'application_url'
    ) then nullif(p_value, 'null')
  end
$$;

revoke execute on function private.shown_value from public;

create function public.entity_content_changes()
returns table (public_id text, changed_at timestamptz)
language sql stable
security definer
set search_path = ''
as $$
  select e.public_id, greatest(e.published_at, max(r.created_at) filter (where exists (
    select 1 from jsonb_each(case when jsonb_typeof(r.changes) = 'object' then r.changes end) c
    where private.shown_value(e.kind, c.key, c.value -> 'before', r.created_at)
      is distinct from private.shown_value(e.kind, c.key, c.value -> 'after', r.created_at)
  )))
  from public.entities e
  left join public.entity_revisions r on r.entity_id = e.id and r.created_at > e.published_at
  where e.status in ('published', 'stale')
  group by e.id
$$;

revoke execute on function public.entity_content_changes from public;
grant execute on function public.entity_content_changes to anon, authenticated;
