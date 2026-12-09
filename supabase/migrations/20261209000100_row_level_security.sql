create function public.is_admin() returns boolean
language sql stable
set search_path = ''
as $$ select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false) $$;

create function public.is_public_entity(target uuid) returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.entities e
    where e.id = target and e.status in ('published', 'stale')
  )
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'cities', 'areas', 'area_cities', 'categories', 'organizations', 'entities', 'places', 'events',
    'place_amenities', 'tags', 'entity_tags', 'entity_areas', 'entity_relations', 'sources',
    'ingestion_jobs', 'source_documents', 'extractions', 'entity_sources', 'review_queue',
    'duplicate_candidates', 'entity_revisions', 'job_errors'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
      t || '_admin_all', t
    );
  end loop;

  foreach t in array array['cities', 'areas', 'area_cities', 'categories', 'organizations', 'tags', 'sources']
  loop
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_public_read', t);
  end loop;
end;
$$;

create policy entities_public_read on public.entities
  for select to anon, authenticated using (status in ('published', 'stale'));

create policy places_public_read on public.places
  for select to anon, authenticated using (public.is_public_entity(entity_id));

create policy events_public_read on public.events
  for select to anon, authenticated using (public.is_public_entity(entity_id));

create policy place_amenities_public_read on public.place_amenities
  for select to anon, authenticated using (public.is_public_entity(place_id));

create policy entity_tags_public_read on public.entity_tags
  for select to anon, authenticated using (public.is_public_entity(entity_id));

create policy entity_areas_public_read on public.entity_areas
  for select to anon, authenticated using (public.is_public_entity(entity_id));

create policy entity_relations_public_read on public.entity_relations
  for select to anon, authenticated
  using (public.is_public_entity(from_id) and public.is_public_entity(to_id));

create policy entity_sources_public_read on public.entity_sources
  for select to anon, authenticated using (public.is_public_entity(entity_id));
