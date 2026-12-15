-- =============================================================================
-- F3nix Hub — Migración 011: Juegos 2.5D (OutRun Cyber 86 + Dojo Brawl 2.5D)
-- Ejecutar en Supabase SQL Editor (100% idempotente).
-- Nota: Dojo Brawl 2.5D reutiliza `bjj_xp`, `bjj_gi` y `bjj_unlocked`,
-- y ambos guardan puntajes diarios en `public.arcade_scores` (`outrun` / `brawl`).
-- =============================================================================

alter table public.users add column if not exists outrun_car text not null default 'testa86';
alter table public.users add column if not exists outrun_unlocked jsonb not null default '["testa86"]'::jsonb;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
