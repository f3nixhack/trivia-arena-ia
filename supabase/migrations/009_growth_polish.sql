-- =============================================================================
-- F3nix Hub — Migración 009: Referidos, Bono Diario 7 Días y Skins Runner
-- Ejecutar en Supabase SQL Editor (100% idempotente).
-- =============================================================================

alter table public.users add column if not exists referred_by text;
alter table public.users add column if not exists referral_count integer not null default 0;
alter table public.users add column if not exists referral_pro_claimed boolean not null default false;
alter table public.users add column if not exists checkin_day integer not null default 0;
alter table public.users add column if not exists checkin_last_date text;
alter table public.users add column if not exists runner_unlocked jsonb not null default '["cyan"]'::jsonb;

create index if not exists idx_users_referred_by on public.users (referred_by);

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
