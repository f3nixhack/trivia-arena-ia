-- =============================================================================
-- F3nix Hub — Migración 005: F3nix Radio (Favoritas sincronizadas + Modo Auto)
-- Ejecutar en Supabase SQL Editor (100% idempotente).
-- =============================================================================

-- 1. Columnas extra en users para límite de favoritas y bono diario de escucha
alter table public.users add column if not exists radio_fav_limit integer not null default 5;
alter table public.users add column if not exists radio_bonus_date text;

-- 2. Tabla de emisoras favoritas sincronizadas por usuario de Telegram
create table if not exists public.radio_favorites (
  id bigint generated always as identity primary key,
  user_id text not null,
  station_uuid text not null,
  name text not null,
  stream_url text not null,
  country_code text not null default '',
  country text not null default '',
  favicon text not null default '',
  tags text not null default '',
  bitrate integer not null default 128,
  created_at timestamptz not null default now(),
  unique (user_id, station_uuid)
);

create index if not exists idx_radio_favorites_user on public.radio_favorites (user_id, created_at desc);

alter table public.radio_favorites enable row level security;

-- Permisos explícitos para service_role
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
