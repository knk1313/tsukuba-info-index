create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  used_at timestamptz not null default now(),
  model text not null,
  input_tokens integer not null check (input_tokens >= 0),
  output_tokens integer not null check (output_tokens >= 0),
  cost_usd numeric(12, 6) not null check (cost_usd >= 0)
);

create index ai_usage_used_at on public.ai_usage (used_at);

alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
