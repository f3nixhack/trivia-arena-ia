-- ==============================================================================
-- TRIVIA ARENA IA — Esquema SQL para Supabase (Plan Gratis $0)
-- Pegá este script completo en: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================

-- 1. Usuarios de Telegram (perfil, economía freemium, comodines, rachas y Arena PRO)
CREATE TABLE IF NOT EXISTS public.users (
  telegram_id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL DEFAULT 'Jugador',
  username TEXT,
  photo_url TEXT,
  xp INTEGER NOT NULL DEFAULT 0,
  daily_streak INTEGER NOT NULL DEFAULT 0,
  last_daily_date TEXT,
  last_reset_date TEXT,
  daily_creations_used INTEGER NOT NULL DEFAULT 0,
  daily_creations_limit INTEGER NOT NULL DEFAULT 3,
  ads_watched_today INTEGER NOT NULL DEFAULT 0,
  powerup_5050 INTEGER NOT NULL DEFAULT 2,
  powerup_time INTEGER NOT NULL DEFAULT 2,
  powerup_x2 INTEGER NOT NULL DEFAULT 1,
  pro_until TIMESTAMPTZ,
  title_badge TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Salas de Trivia (compartibles vía ?startapp=room_XXXXXX y Reto Diario Global)
CREATE TABLE IF NOT EXISTS public.rooms (
  code TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'normal',
  mode TEXT NOT NULL DEFAULT 'group',
  questions JSONB NOT NULL,
  creator_id TEXT NOT NULL,
  creator_name TEXT NOT NULL,
  chat_instance TEXT,
  is_daily BOOLEAN NOT NULL DEFAULT FALSE,
  daily_date TEXT,
  source TEXT NOT NULL DEFAULT 'ai',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rooms_chat_instance ON public.rooms (chat_instance);
CREATE INDEX IF NOT EXISTS idx_rooms_daily_date ON public.rooms (daily_date) WHERE is_daily = TRUE;

-- 3. Puntajes reales por sala + alimentación de la Liga Semanal del Grupo
CREATE TABLE IF NOT EXISTS public.room_scores (
  id BIGSERIAL PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES public.rooms(code) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  player_name TEXT NOT NULL,
  avatar_initial TEXT NOT NULL DEFAULT 'J',
  score INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 10,
  avg_time NUMERIC(5,2) NOT NULL DEFAULT 0,
  max_streak INTEGER NOT NULL DEFAULT 0,
  chat_instance TEXT,
  is_pro BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_code, user_id)
);

CREATE INDEX IF NOT EXISTS idx_room_scores_ranking ON public.room_scores (room_code, score DESC, avg_time ASC);
CREATE INDEX IF NOT EXISTS idx_room_scores_league ON public.room_scores (chat_instance, created_at DESC);

-- 4. Caché de temas generados con Gemini (ahorra cuota gratuita x10)
CREATE TABLE IF NOT EXISTS public.topic_cache (
  cache_key TEXT PRIMARY KEY,
  topic_label TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'normal',
  question_count INTEGER NOT NULL DEFAULT 10,
  questions JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Historial de pagos con Telegram Stars (auditoría y soporte)
CREATE TABLE IF NOT EXISTS public.stars_payments (
  id BIGSERIAL PRIMARY KEY,
  telegram_id TEXT NOT NULL,
  telegram_payment_charge_id TEXT NOT NULL UNIQUE,
  product_id TEXT NOT NULL,
  stars_amount INTEGER NOT NULL,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seguridad: activar RLS (el backend usa SERVICE_ROLE_KEY en Cloudflare Workers,
-- así que nadie puede leer/alterar datos directamente desde el navegador).
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topic_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stars_payments ENABLE ROW LEVEL SECURITY;

-- Permisos explícitos para service_role (requerido en Supabase Postgres 15/17+)
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
