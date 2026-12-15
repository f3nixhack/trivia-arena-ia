-- =============================================================================
-- F3nix Hub — Migración 012: Golden Freedom 2086 (2.5D Run & Gun + Beat 'em Up)
-- Ejecutar en Supabase SQL Editor (100% idempotente).
-- Agrega héroe equipado y héroes desbloqueados para `freedom`, además de
-- guardar puntajes diarios en `public.arcade_scores` con `game_id = 'freedom'`.
-- =============================================================================

alter table public.users add column if not exists freedom_hero text not null default 'lion';
alter table public.users add column if not exists freedom_unlocked jsonb not null default '["lion"]'::jsonb;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
