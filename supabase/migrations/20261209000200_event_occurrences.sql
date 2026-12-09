create table public.event_occurrences (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (entity_id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  start_time time,
  end_time time,
  unique (event_id, starts_on, ends_on),
  check (ends_on >= starts_on)
);

create index event_occurrences_dates on public.event_occurrences (starts_on, ends_on);

alter table public.event_occurrences enable row level security;

create policy event_occurrences_admin_all on public.event_occurrences
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy event_occurrences_public_read on public.event_occurrences
  for select to anon, authenticated using (public.is_public_entity(event_id));
