alter table public.event_occurrences
  drop constraint event_occurrences_event_id_starts_on_ends_on_key;

alter table public.event_occurrences
  add constraint event_occurrences_one_per_start
  unique nulls not distinct (event_id, starts_on, ends_on, start_time);
