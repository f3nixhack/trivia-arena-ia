-- =============================================================================
-- F3nix Hub — Migración 006: Arcade Racing (Turbo Rush 84 + Apex GP 90)
-- Ejecutar en Supabase SQL Editor (100% idempotente).
-- =============================================================================

-- 1. Garajes desbloqueables en users
alter table public.users add column if not exists turbo_car text not null default 'gt84';
alter table public.users add column if not exists turbo_unlocked jsonb not null default '["gt84"]'::jsonb;
alter table public.users add column if not exists apex_car text not null default 'red90';
alter table public.users add column if not exists apex_unlocked jsonb not null default '["red90"]'::jsonb;

-- 2. Tabla de corridas diarias de Turbo Rush 84 (ranking diario por puntaje)
create table if not exists public.turbo_runs (
  id bigint generated always as identity primary key,
  day_key text not null,
  user_id text not null,
  player_name text not null,
  avatar_initial text not null default 'J',
  score integer not null default 0,
  distance integer not null default 0,
  near_misses integer not null default 0,
  car_id text not null default 'gt84',
  chat_instance text,
  is_pro boolean not null default false,
  created_at timestamptz not null default now(),
  unique (day_key, user_id)
);

create index if not exists idx_turbo_runs_day_score on public.turbo_runs (day_key, score desc);

-- 3. Tabla de tiempos diarios + fantasmas de Apex GP 90 (3 vueltas, menor tiempo gana)
create table if not exists public.apex_runs (
  id bigint generated always as identity primary key,
  day_key text not null,
  user_id text not null,
  player_name text not null,
  avatar_initial text not null default 'J',
  best_time_ms integer not null,
  best_lap_ms integer not null,
  car_id text not null default 'red90',
  ghost_frames jsonb not null default '[]'::jsonb,
  chat_instance text,
  is_pro boolean not null default false,
  created_at timestamptz not null default now(),
  unique (day_key, user_id)
);

create index if not exists idx_apex_runs_day_time on public.apex_runs (day_key, best_time_ms asc);

alter table public.turbo_runs enable row level security;
alter table public.apex_runs enable row level security;

-- Permisos explícitos para service_role
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
