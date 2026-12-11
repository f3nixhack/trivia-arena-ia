-- ==============================================================================
-- F3NIX HUB — Migración 004 (Búnker IA: Muro de Reportes Comunitario + Minijuegos Arena)
-- 100% aditiva e idempotente.
-- ==============================================================================

-- 1. Muro de Reportes de Estafas Verificados por la Comunidad
CREATE TABLE IF NOT EXISTS public.bunker_reports (
  id BIGSERIAL PRIMARY KEY,
  pattern_key TEXT NOT NULL,
  display_target TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'phishing',
  description TEXT NOT NULL,
  reporter_id TEXT NOT NULL,
  reporter_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (pattern_key, reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_bunker_reports_pattern ON public.bunker_reports (pattern_key, created_at DESC);

-- 2. Puntajes de los minijuegos de Búnker Arena (Cazador de Estafas, Palabra del Día, Línea de Tiempo)
CREATE TABLE IF NOT EXISTS public.bunker_scores (
  id BIGSERIAL PRIMARY KEY,
  edition_key TEXT NOT NULL,
  minigame TEXT NOT NULL,          -- 'hunter' | 'wordle' | 'timeline' | 'scam_quiz'
  user_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  avatar_initial TEXT NOT NULL DEFAULT 'J',
  score INTEGER NOT NULL DEFAULT 0,
  detail TEXT NOT NULL DEFAULT '',
  chat_instance TEXT,
  is_pro BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (edition_key, minigame, user_id)
);

CREATE INDEX IF NOT EXISTS idx_bunker_scores_rank ON public.bunker_scores (edition_key, minigame, score DESC);

-- Seguridad RLS + permisos completos para service_role
ALTER TABLE public.bunker_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bunker_scores ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
