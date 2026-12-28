-- Prospecting: the agency call list, its history, and its settings (29 Dec 2026).
-- Run once in Supabase → SQL Editor. The portal fills in the 300 agencies itself the first time it's opened.
-- Server-only: row level security is on with no policies, so only the portal's secret key can read or write.
create table if not exists public.prospects (
  id text primary key,
  list text not null default 'Residential' check (list in ('Residential', 'Commercial')),
  week int not null default 0,                 -- 1 to 26; 0 = a lead that isn't part of the weekly calls
  area text not null default '', priority int not null default 999,
  agency text not null, suburb text not null default '', phone text not null default '',
  contact text not null default '', contact_info text not null default '', listing text not null default '',
  stage text not null default 'Not started', brochure boolean not null default false, attempts int not null default 0,
  last_contact date, next_follow_up date, lead_source text not null default '', notes text not null default '',
  relationship text not null default '', region text not null default '', zone int, address text not null default '',
  km numeric, stats jsonb not null default '{}'::jsonb, website text not null default '', profile text not null default '',
  archived boolean not null default false, updated_by text not null default '',
  updated_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create index if not exists prospects_updated on public.prospects (updated_at);
create table if not exists public.prospect_log (
  id bigint generated always as identity primary key,
  prospect_id text not null references public.prospects(id) on delete cascade,
  at timestamptz not null default now(), by_name text not null default '', note text not null
);
create index if not exists prospect_log_by on public.prospect_log (prospect_id, at desc);
create table if not exists public.prospect_settings (
  key text primary key, value text not null default '', updated_by text not null default '', updated_at timestamptz not null default now()
);
alter table public.prospects enable row level security;
alter table public.prospect_log enable row level security;
alter table public.prospect_settings enable row level security;
