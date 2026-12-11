-- ==============================================================================
-- F3NIX HUB — Migración 003 (Juegos de Noticias Reales: Chamuyo, Al Mando, Edición Ayer)
-- 100% aditiva e idempotente.
-- ==============================================================================

-- 1. Ediciones cacheadas de noticias generadas por RSS + Gemini (1 sola llamada/día o semana para todos)
CREATE TABLE IF NOT EXISTS public.news_editions (
  edition_key TEXT PRIMARY KEY,          -- Ej: 'CHAMUYO_2026-12-11', 'MANDO_2026-W50', 'AYER_2026-12-11'
  game_type TEXT NOT NULL,               -- 'chamuyo' | 'mando' | 'ayer'
  title TEXT NOT NULL,
  payload JSONB NOT NULL,
  source TEXT NOT NULL DEFAULT 'ai',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_news_editions_type ON public.news_editions (game_type, created_at DESC);

-- 2. Partidas de "¿Real o Chamuyo?" (para ranking + estadística real de en qué titular cayó la mayoría)
CREATE TABLE IF NOT EXISTS public.chamuyo_plays (
  id BIGSERIAL PRIMARY KEY,
  edition_key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  avatar_initial TEXT NOT NULL DEFAULT 'J',
  score INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  total_cards INTEGER NOT NULL DEFAULT 10,
  answers JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{ index, guessedReal, correct }]
  chat_instance TEXT,
  is_pro BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (edition_key, user_id)
);

CREATE INDEX IF NOT EXISTS idx_chamuyo_plays_edition ON public.chamuyo_plays (edition_key, score DESC);
CREATE INDEX IF NOT EXISTS idx_chamuyo_plays_chat ON public.chamuyo_plays (edition_key, chat_instance);

-- 3. Gestiones finalizadas de "Al Mando por 5 Minutos" (para ranking de mandato y portadas compartibles)
CREATE TABLE IF NOT EXISTS public.mando_runs (
  id BIGSERIAL PRIMARY KEY,
  edition_key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  avatar_initial TEXT NOT NULL DEFAULT 'J',
  survived_cards INTEGER NOT NULL DEFAULT 0,
  grade TEXT NOT NULL DEFAULT 'B',
  final_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  newspaper_headline TEXT NOT NULL,
  chat_instance TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (edition_key, user_id)
);

CREATE INDEX IF NOT EXISTS idx_mando_runs_edition ON public.mando_runs (edition_key, survived_cards DESC);

-- Seguridad RLS + permisos completos para service_role
ALTER TABLE public.news_editions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chamuyo_plays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mando_runs ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
