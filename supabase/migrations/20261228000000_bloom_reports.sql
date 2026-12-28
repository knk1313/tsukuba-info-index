create table public.bloom_reports (
  id uuid primary key default gen_random_uuid(),
  guide text not null check (guide ~ '^[a-z0-9-]+$'),
  spot text not null check (spot ~ '^[a-z0-9-]+$'),
  variety text check (variety <> ''),
  observed_on date not null,
  stage text not null check (stage in ('bud', 'opening', 'peak', 'falling', 'over')),
  words text not null check (words <> ''),
  source_id uuid not null references public.sources (id),
  source_url text not null check (source_url ~ '^https?://'),
  document_id uuid references public.source_documents (id),
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (guide, spot, variety, observed_on, source_id)
);

create index bloom_reports_recent on public.bloom_reports (guide, observed_on);
create index bloom_reports_source on public.bloom_reports (source_id);
create index bloom_reports_document on public.bloom_reports (document_id);

create trigger bloom_reports_touch before update on public.bloom_reports
for each row execute function public.touch_updated_at();

alter table public.bloom_reports enable row level security;
revoke all on public.bloom_reports from anon, authenticated;
grant select on public.bloom_reports to anon, authenticated;
grant insert, update, delete on public.bloom_reports to authenticated;

create policy bloom_reports_admin_all on public.bloom_reports
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy bloom_reports_public_read on public.bloom_reports
  for select to anon, authenticated using (withdrawn_at is null);
