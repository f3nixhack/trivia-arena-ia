-- =============================================================================
-- F3nix Hub — Migración 014: Pack 4 Hits 2.5D (Apps #18–#21)
--   #18 F3nix Blast 2.5D (blast)
--   #19 Cyber Survivor 2099 (survivor)
--   #20 Cosmos Merge 2.5D (merge)
--   #21 F3nix Empire 2.5D (empire + persistencia offline)
-- Ejecutar en Supabase SQL Editor (100% idempotente).
-- =============================================================================

alter table public.users add column if not exists blast_skin text not null default 'crystal';
alter table public.users add column if not exists blast_unlocked jsonb not null default '["crystal"]'::jsonb;

alter table public.users add column if not exists survivor_skin text not null default 'vanguard';
alter table public.users add column if not exists survivor_unlocked jsonb not null default '["vanguard"]'::jsonb;

alter table public.users add column if not exists merge_skin text not null default 'cosmos';
alter table public.users add column if not exists merge_unlocked jsonb not null default '["cosmos"]'::jsonb;

alter table public.users add column if not exists empire_skin text not null default 'cyber_cafe';
alter table public.users add column if not exists empire_unlocked jsonb not null default '["cyber_cafe"]'::jsonb;
alter table public.users add column if not exists empire_state jsonb not null default '{}'::jsonb;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
