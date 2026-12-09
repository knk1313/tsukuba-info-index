create extension if not exists postgis with schema extensions;
create extension if not exists pgroonga with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create type public.entity_kind as enum ('event', 'facility', 'spot', 'workspace');
create type public.entity_status as enum ('discovered', 'extracted', 'pending_review', 'published', 'stale', 'archived');
create type public.verification_state as enum ('ai_extracted', 'human_verified', 'open_data');
create type public.event_status as enum ('scheduled', 'ongoing', 'ended', 'cancelled', 'postponed', 'unknown');
create type public.amenity_value as enum ('yes', 'no', 'unknown');
create type public.fetch_method as enum ('csv', 'xlsx', 'json', 'rss', 'html', 'pdf', 'manual');
create type public.commercial_use as enum ('allowed', 'not_allowed', 'unknown');
create type public.job_status as enum ('running', 'succeeded', 'partial', 'failed');
create type public.extraction_method as enum ('rule', 'ai');
create type public.review_reason as enum ('new', 'important_change', 'evidence_mismatch', 'missing_required', 'duplicate', 'stale');
create type public.review_state as enum ('open', 'approved', 'rejected');
create type public.duplicate_decision as enum ('pending', 'same', 'different');
create type public.change_actor as enum ('ai', 'human', 'open_data', 'system');
create type public.relation_type as enum ('held_at', 'near', 'same_series');

create function public.gen_public_id() returns text
language sql volatile
set search_path = ''
as $$ select encode(extensions.gen_random_bytes(5), 'hex') $$;

create function public.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null unique,
  pref_code char(2) not null,
  city_code char(5) not null unique,
  boundary extensions.geography(MultiPolygon, 4326),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.areas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text,
  boundary extensions.geography(Polygon, 4326) not null,
  created_at timestamptz not null default now()
);

create table public.area_cities (
  area_id uuid not null references public.areas (id) on delete cascade,
  city_id uuid not null references public.cities (id) on delete cascade,
  primary key (area_id, city_id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  kind public.entity_kind not null,
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  parent_id uuid references public.categories (id),
  sort_order integer not null default 0,
  unique (kind, slug)
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  official_url text,
  created_at timestamptz not null default now()
);

create table public.entities (
  id uuid primary key default gen_random_uuid(),
  public_id text not null unique default public.gen_public_id(),
  kind public.entity_kind not null,
  status public.entity_status not null default 'discovered',
  verification public.verification_state not null default 'ai_extracted',
  name text not null,
  summary text,
  city_id uuid references public.cities (id),
  category_id uuid references public.categories (id),
  search_extra text,
  search_text text generated always as (
    coalesce(name, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(search_extra, '')
  ) stored,
  field_origins jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  last_fetched_at timestamptz,
  last_verified_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, kind),
  check (status not in ('published', 'stale') or published_at is not null)
);

create trigger entities_touch before update on public.entities
for each row execute function public.touch_updated_at();

create table public.places (
  entity_id uuid primary key,
  kind public.entity_kind not null check (kind in ('facility', 'spot', 'workspace')),
  address text,
  location extensions.geography(Point, 4326),
  hours jsonb,
  hours_text text,
  closed_days_text text,
  is_free boolean,
  fee_text text,
  reservation_text text,
  conditions_text text,
  access_text text,
  official_url text,
  attributes jsonb not null default '{}'::jsonb,
  foreign key (entity_id, kind) references public.entities (id, kind)
);

create table public.events (
  entity_id uuid primary key,
  kind public.entity_kind not null default 'event' check (kind = 'event'),
  starts_at timestamptz,
  ends_at timestamptz,
  all_day boolean not null default false,
  event_status public.event_status not null default 'unknown',
  place_id uuid references public.places (entity_id),
  venue_name text,
  address text,
  location extensions.geography(Point, 4326),
  is_free boolean,
  fee_text text,
  audiences text[] not null default '{}',
  organization_id uuid references public.organizations (id),
  official_url text,
  application_url text,
  foreign key (entity_id, kind) references public.entities (id, kind),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);

create table public.place_amenities (
  place_id uuid not null references public.places (entity_id) on delete cascade,
  amenity text not null check (amenity in ('wifi', 'power', 'parking', 'food_allowed', 'private_room', 'meeting_room', 'free_entry')),
  value public.amenity_value not null default 'unknown',
  primary key (place_id, amenity)
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null
);

create table public.entity_tags (
  entity_id uuid not null references public.entities (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (entity_id, tag_id)
);

create table public.entity_areas (
  entity_id uuid not null references public.entities (id) on delete cascade,
  area_id uuid not null references public.areas (id) on delete cascade,
  primary key (entity_id, area_id)
);

create table public.entity_relations (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.entities (id) on delete cascade,
  to_id uuid not null references public.entities (id) on delete cascade,
  relation public.relation_type not null,
  unique (from_id, to_id, relation),
  check (from_id <> to_id)
);

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  url text not null,
  fetch_method public.fetch_method not null,
  license text not null,
  attribution text not null,
  commercial_use public.commercial_use not null default 'unknown',
  permission_required boolean not null default true,
  fetch_interval interval not null default interval '1 day',
  enabled boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sources_enabled_requires_clear_terms
    check (not enabled or (commercial_use = 'allowed' and not permission_required))
);

create trigger sources_touch before update on public.sources
for each row execute function public.touch_updated_at();

create table public.ingestion_jobs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id),
  status public.job_status not null default 'running',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  documents_fetched integer not null default 0,
  documents_changed integer not null default 0,
  records_extracted integer not null default 0,
  error_count integer not null default 0,
  message text
);

create table public.source_documents (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id),
  job_id uuid references public.ingestion_jobs (id),
  url text not null,
  fetched_at timestamptz not null default now(),
  http_status integer,
  content_type text,
  content_hash text not null,
  storage_path text not null,
  changed boolean not null
);

create table public.extractions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.source_documents (id),
  job_id uuid references public.ingestion_jobs (id),
  method public.extraction_method not null,
  model text,
  prompt_version text,
  external_key text not null,
  output jsonb not null,
  evidence jsonb not null default '{}'::jsonb,
  valid boolean not null,
  validation_errors jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  check (method = 'rule' or (model is not null and prompt_version is not null))
);

create table public.entity_sources (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities (id),
  source_id uuid not null references public.sources (id),
  external_key text not null,
  source_url text not null,
  last_document_id uuid references public.source_documents (id),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  missing_since timestamptz,
  missed_count integer not null default 0,
  unique (source_id, external_key)
);

create table public.review_queue (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities (id),
  extraction_id uuid references public.extractions (id),
  reason public.review_reason not null,
  state public.review_state not null default 'open',
  detail jsonb not null default '{}'::jsonb,
  assignee uuid,
  resolution jsonb,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create unique index review_queue_one_open_per_reason
  on public.review_queue (entity_id, reason) where state = 'open';

create table public.duplicate_candidates (
  id uuid primary key default gen_random_uuid(),
  entity_a uuid not null references public.entities (id),
  entity_b uuid not null references public.entities (id),
  score numeric(4, 3) not null,
  evidence jsonb not null default '{}'::jsonb,
  decision public.duplicate_decision not null default 'pending',
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (entity_a, entity_b),
  check (entity_a < entity_b)
);

create table public.entity_revisions (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.entities (id),
  actor public.change_actor not null,
  actor_user uuid,
  extraction_id uuid references public.extractions (id),
  reason text not null,
  changes jsonb not null,
  created_at timestamptz not null default now()
);

create table public.job_errors (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.ingestion_jobs (id),
  source_id uuid references public.sources (id),
  document_id uuid references public.source_documents (id),
  stage text not null check (stage in ('fetch', 'store', 'extract', 'validate', 'reconcile')),
  message text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index entities_search_text_pgroonga on public.entities using pgroonga (search_text);
create index entities_kind_status_city on public.entities (kind, status, city_id);
create index events_starts_at on public.events (starts_at);
create index events_location on public.events using gist (location);
create index places_location on public.places using gist (location);
create index cities_boundary on public.cities using gist (boundary);
create index areas_boundary on public.areas using gist (boundary);
create index source_documents_source_url on public.source_documents (source_id, url, fetched_at desc);
create index entity_sources_entity on public.entity_sources (entity_id);
create index entity_revisions_entity on public.entity_revisions (entity_id, created_at desc);
