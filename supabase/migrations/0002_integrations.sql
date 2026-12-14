-- Connected services (Google for now). Server-only: no policies, so only the secret key can read it.
create table public.integrations (
  provider text primary key,                 -- 'google'
  account_email text,
  refresh_token text,
  settings jsonb not null default '{}'::jsonb, -- e.g. {"calendarId": "...", "driveFolderId": "..."}
  updated_at timestamptz not null default now()
);
alter table public.integrations enable row level security;
