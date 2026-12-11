-- ==============================================================================
-- F3NIX HUB — Migración 002 (Economía Unificada, Laboratorio, Escudo, Quórum y Runner)
-- 100% aditiva e idempotente (no altera datos existentes de Trivia Arena IA).
-- ==============================================================================

-- 1. Ampliar tabla users con Pasaporte Único F3nix (Coins, Escudo, Runner, Misiones)
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS coins INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS escudo_scans_used INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS escudo_scans_limit INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS runner_skin TEXT NOT NULL DEFAULT 'cyan',
  ADD COLUMN IF NOT EXISTS runner_best_distance INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS claimed_community_channel BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS claimed_community_group BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS daily_mission_date TEXT,
  ADD COLUMN IF NOT EXISTS daily_mission_trivia BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS daily_mission_runner BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS daily_mission_claimed BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Laboratorio de la Comunidad (votaciones para próximas apps)
CREATE TABLE IF NOT EXISTS public.lab_votes (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  idea_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, idea_id)
);

CREATE INDEX IF NOT EXISTS idx_lab_votes_idea ON public.lab_votes (idea_id);

-- 3. Escudo Chat — Historial de análisis anti-estafas
CREATE TABLE IF NOT EXISTS public.escudo_scans (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL,
  input_preview TEXT NOT NULL,
  verdict TEXT NOT NULL,
  risk_score INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL,
  red_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_escudo_scans_user ON public.escudo_scans (user_id, created_at DESC);

-- 4. Quórum Express — Eventos (partidos, asados, salidas) y participantes
CREATE TABLE IF NOT EXISTS public.quorum_events (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'futbol',
  event_date TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  max_spots INTEGER NOT NULL DEFAULT 10,
  total_cost INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT '$',
  payment_alias TEXT NOT NULL DEFAULT '',
  creator_id TEXT NOT NULL,
  creator_name TEXT NOT NULL,
  chat_instance TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quorum_events_chat ON public.quorum_events (chat_instance, created_at DESC);

CREATE TABLE IF NOT EXISTS public.quorum_members (
  id BIGSERIAL PRIMARY KEY,
  event_code TEXT NOT NULL REFERENCES public.quorum_events(code) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  member_name TEXT NOT NULL,
  avatar_initial TEXT NOT NULL DEFAULT 'J',
  status TEXT NOT NULL DEFAULT 'confirmed',
  has_paid BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_code, user_id)
);

CREATE INDEX IF NOT EXISTS idx_quorum_members_event ON public.quorum_members (event_code, joined_at ASC);

-- 5. Roof Runner — Carreras diarias + fantasmas ligeros (<400B)
CREATE TABLE IF NOT EXISTS public.runner_runs (
  id BIGSERIAL PRIMARY KEY,
  day_key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  avatar_initial TEXT NOT NULL DEFAULT 'J',
  skin TEXT NOT NULL DEFAULT 'cyan',
  distance INTEGER NOT NULL DEFAULT 0,
  coins_collected INTEGER NOT NULL DEFAULT 0,
  ghost_events JSONB NOT NULL DEFAULT '[]'::jsonb,
  chat_instance TEXT,
  is_pro BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (day_key, user_id)
);

CREATE INDEX IF NOT EXISTS idx_runner_runs_day ON public.runner_runs (day_key, distance DESC);
CREATE INDEX IF NOT EXISTS idx_runner_runs_chat ON public.runner_runs (day_key, chat_instance, distance DESC);

-- Seguridad RLS + permisos completos para service_role (backend Cloudflare)
ALTER TABLE public.lab_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escudo_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quorum_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quorum_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.runner_runs ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
