-- =============================================================================
-- F3nix Hub — Migración 008: BJJ F3nix Arena (Cinturones, Kimonos y XP Tatami)
-- Ejecutar en Supabase SQL Editor (100% idempotente).
-- Nota: usa la tabla existente `public.arcade_scores` con `game_id = 'bjj'`.
-- =============================================================================

alter table public.users add column if not exists bjj_xp integer not null default 0;
alter table public.users add column if not exists bjj_gi text not null default 'classic_white';
alter table public.users add column if not exists bjj_unlocked jsonb not null default '["classic_white"]'::jsonb;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
