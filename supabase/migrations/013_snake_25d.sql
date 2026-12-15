-- =============================================================================
-- F3nix Hub — Migración 013: Viper Neo 2.5D (La Viborita Clásica Moderna)
-- Ejecutar en Supabase SQL Editor (100% idempotente).
-- Agrega skin equipada y skins desbloqueadas para `snake`, y guarda puntajes
-- diarios en `public.arcade_scores` con `game_id = 'snake'`.
-- =============================================================================

alter table public.users add column if not exists snake_skin text not null default 'emerald_cyber';
alter table public.users add column if not exists snake_unlocked jsonb not null default '["emerald_cyber"]'::jsonb;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
