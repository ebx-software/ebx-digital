-- EBX DIGITAL real product schema (Supabase Postgres)
create table if not exists public.project_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 120),
  business text check (char_length(business) <= 160),
  email text not null check (char_length(email) <= 254),
  service text not null check (char_length(service) <= 80),
  message text not null check (char_length(message) between 1 and 4000),
  consent boolean not null default false,
  status text not null default 'new' check (status in ('new','reviewing','contacted','closed'))
);
create table if not exists public.tool_results (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  tool text not null check (tool in ('landing','content','campaign','product')),
  input jsonb not null,
  output jsonb not null,
  consent boolean not null default false
);
alter table public.project_requests enable row level security;
alter table public.tool_results enable row level security;
-- Public may insert only with consent; no public select/update/delete.
create policy "insert requests with consent" on public.project_requests for insert to anon with check (consent = true);
create policy "insert results with consent" on public.tool_results for insert to anon with check (consent = true);
