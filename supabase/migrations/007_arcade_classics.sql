-- =============================================================================
-- F3nix Hub — Migración 007: Clásicos Arcade (Galactic Phoenix 88 + Cyber Maze 82)
-- Ejecutar en Supabase SQL Editor (100% idempotente).
-- =============================================================================

-- 1. Hangar de naves y skins neón en users
alter table public.users add column if not exists phoenix_ship text not null default 'mk88';
alter table public.users add column if not exists phoenix_unlocked jsonb not null default '["mk88"]'::jsonb;
alter table public.users add column if not exists maze_skin text not null default 'cyber';
alter table public.users add column if not exists maze_unlocked jsonb not null default '["cyber"]'::jsonb;

-- 2. Tabla unificada de puntuaciones diarias de clásicos arcade (phoenix / maze)
create table if not exists public.arcade_scores (
  id bigint generated always as identity primary key,
  day_key text not null,
  game_id text not null,
  user_id text not null,
  player_name text not null,
  avatar_initial text not null default 'J',
  score integer not null default 0,
  wave_or_level integer not null default 1,
  detail text not null default '',
  skin_id text not null default '',
  chat_instance text,
  is_pro boolean not null default false,
  created_at timestamptz not null default now(),
  unique (day_key, game_id, user_id)
);

create index if not exists idx_arcade_scores_day_game on public.arcade_scores (day_key, game_id, score desc);

alter table public.arcade_scores enable row level security;

-- Permisos explícitos para service_role
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
