-- Carbon Common portal: agencies, people and roles (stage 1, 14 Dec 2026).
-- Run once in Supabase → SQL Editor.

create type public.role as enum ('agent', 'agency_admin', 'team');

create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  office_address text,
  zone smallint not null default 0 check (zone between 0 and 2),   -- 0 = Zone 1, 1 = Zone 2, 2 = Zone 3. Internal: never shown to agents
  rates jsonb not null default '{}'::jsonb,                          -- this client's own set prices by item id, e.g. {"pm": 800}
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  role public.role not null default 'agent',
  agency_id uuid references public.agencies (id) on delete set null,
  created_at timestamptz not null default now()
);
create index profiles_agency_idx on public.profiles (agency_id);

-- Row level security: people can read their own profile and nothing else directly.
-- Everything else (agencies, zones, prices, other people) is read on the server with the secret key,
-- so a zone or another client's prices can never be fetched from the browser.
alter table public.agencies enable row level security;
alter table public.profiles enable row level security;

create policy "read own profile" on public.profiles for select to authenticated using (id = auth.uid());
