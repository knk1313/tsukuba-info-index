alter table public.place_amenities drop constraint place_amenities_amenity_check;
alter table public.place_amenities add constraint place_amenities_amenity_check
  check (amenity in ('wifi', 'power', 'parking', 'food_allowed', 'private_room', 'meeting_room', 'free_entry', 'playground', 'sandbox'));
