-- =============================================================================
-- F3nix Hub — Migración 010: Quórum Express (Expiración real por fecha)
-- Ejecutar en Supabase SQL Editor (100% idempotente).
-- =============================================================================

alter table public.quorum_events add column if not exists expires_at timestamptz;

create index if not exists idx_quorum_events_expires on public.quorum_events (expires_at);

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
