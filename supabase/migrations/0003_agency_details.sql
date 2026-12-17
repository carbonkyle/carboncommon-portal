-- Agency setup details (17 Dec 2026): contacts, billing, Meta, and agents waiting to be invited.
-- Run once in Supabase → SQL Editor.
alter table public.agencies add column if not exists details jsonb not null default '{}'::jsonb;
