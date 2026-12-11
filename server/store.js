/**
 * Capa de persistencia dual:
 * - Producción ($0): Supabase Postgres vía REST API (0 dependencias, 100% compatible Cloudflare Workers)
 * - Desarrollo local sin configurar Supabase: Store en memoria persistente durante `npm run dev`
 */

const FREE_DAILY_CREATIONS = 3;
export const MAX_DAILY_ADS = 6;
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function getTodayDateKey() {
  // Fecha diaria en UTC-3 (Argentina / LATAM sur) para que el Reto Diario cambie a medianoche local
  const now = new Date(Date.now() - 3 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

export function getWeekStartIso() {
  const now = new Date();
  const day = now.getUTCDay() || 7; // Lunes = 1 ... Domingo = 7
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day + 1));
  return monday.toISOString();
}

export function generateRoomCode(length = 6) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

function isSupabaseConfigured(env) {
  return Boolean((env.SUPABASE_URL || '').trim() && (env.SUPABASE_SERVICE_ROLE_KEY || '').trim());
}

function getMemoryStore() {
  if (!globalThis.__TRIVIA_ARENA_MEM_STORE__) {
    globalThis.__TRIVIA_ARENA_MEM_STORE__ = {
      users: new Map(),
      rooms: new Map(),
      scores: [], // { room_code, user_id, player_name, avatar_initial, score, correct_count, total_questions, avg_time, max_streak, chat_instance, is_pro, created_at }
      topicCache: new Map(),
      payments: [],
    };
  }
  return globalThis.__TRIVIA_ARENA_MEM_STORE__;
}

async function sbFetch(env, path, { method = 'GET', body = null, prefer = null } = {}) {
  const baseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;

  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase ${method} ${path} -> ${res.status}: ${errText.slice(0, 220)}`);
  }

  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

function checkIsPro(user) {
  if (!user || !user.pro_until) return false;
  return new Date(user.pro_until).getTime() > Date.now();
}

export function formatPublicProfile(user) {
  const isPro = checkIsPro(user);
  const dailyLimit = isPro ? 999 : (user.daily_creations_limit || FREE_DAILY_CREATIONS);
  const used = user.daily_creations_used || 0;
  return {
    id: user.telegram_id,
    firstName: user.first_name,
    username: user.username || null,
    isPro,
    proUntil: user.pro_until || null,
    xp: user.xp || 0,
    dailyStreak: user.daily_streak || 0,
    lastDailyDate: user.last_daily_date || null,
    dailyCreationsUsed: used,
    dailyCreationsLimit: dailyLimit,
    dailyCreationsRemaining: isPro ? 999 : Math.max(0, dailyLimit - used),
    adsWatchedToday: user.ads_watched_today || 0,
    maxDailyAds: MAX_DAILY_ADS,
    powerups: {
      fiftyFifty: user.powerup_5050 ?? 1,
      extraTime: user.powerup_time ?? 1,
      doublePoints: user.powerup_x2 ?? 1,
    },
    titleBadge: user.title_badge || (isPro ? 'Arena PRO' : null),
  };
}

export function createStore(env) {
  const useSupabase = isSupabaseConfigured(env);

  async function getOrCreateUser(tgUser) {
    const today = getTodayDateKey();

    if (!useSupabase) {
      const mem = getMemoryStore();
      let user = mem.users.get(tgUser.id);
      if (!user) {
        user = {
          telegram_id: tgUser.id,
          first_name: tgUser.firstName,
          username: tgUser.username,
          photo_url: tgUser.photoUrl,
          xp: 0,
          daily_streak: 0,
          last_daily_date: null,
          last_reset_date: today,
          daily_creations_used: 0,
          daily_creations_limit: FREE_DAILY_CREATIONS,
          ads_watched_today: 0,
          powerup_5050: 2,
          powerup_time: 2,
          powerup_x2: 1,
          pro_until: null,
          title_badge: null,
          created_at: new Date().toISOString(),
        };
        mem.users.set(tgUser.id, user);
      } else {
        user.first_name = tgUser.firstName || user.first_name;
        user.username = tgUser.username || user.username;
        if (user.last_reset_date !== today) {
          user.last_reset_date = today;
          user.daily_creations_used = 0;
          user.daily_creations_limit = FREE_DAILY_CREATIONS;
          user.ads_watched_today = 0;
          // Recarga gratuita diaria mínima de 1 comodín de cada tipo básico
          user.powerup_5050 = Math.max(user.powerup_5050, checkIsPro(user) ? 3 : 1);
          user.powerup_time = Math.max(user.powerup_time, checkIsPro(user) ? 3 : 1);
        }
      }
      return user;
    }

    // Supabase
    const rows = await sbFetch(env, `users?telegram_id=eq.${encodeURIComponent(tgUser.id)}&select=*`);
    let user = rows?.[0];

    if (!user) {
      const created = await sbFetch(env, 'users', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          telegram_id: tgUser.id,
          first_name: tgUser.firstName,
          username: tgUser.username,
          photo_url: tgUser.photoUrl,
          last_reset_date: today,
          daily_creations_used: 0,
          daily_creations_limit: FREE_DAILY_CREATIONS,
          ads_watched_today: 0,
          powerup_5050: 2,
          powerup_time: 2,
          powerup_x2: 1,
        },
      });
      return created[0];
    }

    const updates = {};
    if (tgUser.firstName && user.first_name !== tgUser.firstName) updates.first_name = tgUser.firstName;
    if (tgUser.username !== undefined && user.username !== tgUser.username) updates.username = tgUser.username;

    if (user.last_reset_date !== today) {
      updates.last_reset_date = today;
      updates.daily_creations_used = 0;
      updates.daily_creations_limit = FREE_DAILY_CREATIONS;
      updates.ads_watched_today = 0;
      updates.powerup_5050 = Math.max(user.powerup_5050 || 0, checkIsPro(user) ? 3 : 1);
      updates.powerup_time = Math.max(user.powerup_time || 0, checkIsPro(user) ? 3 : 1);
    }

    if (Object.keys(updates).length > 0) {
      const patched = await sbFetch(env, `users?telegram_id=eq.${encodeURIComponent(tgUser.id)}`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: updates,
      });
      user = patched?.[0] || { ...user, ...updates };
    }

    return user;
  }

  async function updateUser(telegramId, patch) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const user = mem.users.get(telegramId);
      if (!user) return null;
      Object.assign(user, patch);
      return user;
    }

    const patched = await sbFetch(env, `users?telegram_id=eq.${encodeURIComponent(telegramId)}`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: patch,
    });
    return patched?.[0] || null;
  }

  async function getCachedTopic(topicKey, difficulty, questionCount) {
    const cacheKey = `${topicKey}::${difficulty}::${questionCount}`;
    if (!useSupabase) {
      const entry = getMemoryStore().topicCache.get(cacheKey);
      if (!entry) return null;
      if (Date.now() - entry.createdAt > 7 * 86400 * 1000) return null;
      return entry.questions;
    }

    const rows = await sbFetch(
      env,
      `topic_cache?cache_key=eq.${encodeURIComponent(cacheKey)}&select=questions,created_at&limit=1`
    );
    const row = rows?.[0];
    if (!row) return null;
    const ageMs = Date.now() - new Date(row.created_at).getTime();
    if (ageMs > 7 * 86400 * 1000) return null;
    return row.questions;
  }

  async function saveCachedTopic(topicKey, difficulty, questionCount, topicLabel, questions) {
    const cacheKey = `${topicKey}::${difficulty}::${questionCount}`;
    if (!useSupabase) {
      getMemoryStore().topicCache.set(cacheKey, {
        questions,
        createdAt: Date.now(),
      });
      return;
    }

    await sbFetch(env, 'topic_cache?on_conflict=cache_key', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates',
      body: {
        cache_key: cacheKey,
        topic_label: topicLabel,
        difficulty,
        question_count: questionCount,
        questions,
        created_at: new Date().toISOString(),
      },
    }).catch(() => {});
  }

  async function createRoom({ code, topic, difficulty, mode, questions, creatorId, creatorName, chatInstance, isDaily = false, dailyDate = null, source = 'ai' }) {
    const record = {
      code,
      topic,
      difficulty,
      mode,
      questions,
      creator_id: creatorId,
      creator_name: creatorName,
      chat_instance: chatInstance || null,
      is_daily: isDaily,
      daily_date: dailyDate,
      source,
      created_at: new Date().toISOString(),
    };

    if (!useSupabase) {
      getMemoryStore().rooms.set(code, record);
      return record;
    }

    const rows = await sbFetch(env, 'rooms', {
      method: 'POST',
      prefer: 'return=representation',
      body: record,
    });
    return rows?.[0] || record;
  }

  async function getRoomByCode(code) {
    const cleanCode = String(code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleanCode) return null;

    if (!useSupabase) {
      return getMemoryStore().rooms.get(cleanCode) || null;
    }

    const rows = await sbFetch(env, `rooms?code=eq.${encodeURIComponent(cleanCode)}&select=*&limit=1`);
    return rows?.[0] || null;
  }

  async function getRoomLeaderboard(roomCode) {
    const cleanCode = String(roomCode || '').toUpperCase();
    if (!useSupabase) {
      return getMemoryStore()
        .scores.filter((s) => s.room_code === cleanCode)
        .sort((a, b) => b.score - a.score || a.avg_time - b.avg_time)
        .slice(0, 50);
    }

    const rows = await sbFetch(
      env,
      `room_scores?room_code=eq.${encodeURIComponent(cleanCode)}&select=*&order=score.desc,avg_time.asc&limit=50`
    );
    return rows || [];
  }

  async function getUserRoomScore(roomCode, userId) {
    const cleanCode = String(roomCode || '').toUpperCase();
    if (!useSupabase) {
      return (
        getMemoryStore().scores.find(
          (s) => s.room_code === cleanCode && s.user_id === userId
        ) || null
      );
    }

    const rows = await sbFetch(
      env,
      `room_scores?room_code=eq.${encodeURIComponent(cleanCode)}&user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`
    );
    return rows?.[0] || null;
  }

  async function saveRoomScore(scoreRecord) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.scores.findIndex(
        (s) => s.room_code === scoreRecord.room_code && s.user_id === scoreRecord.user_id
      );
      if (idx >= 0) {
        // Solo sobrescribir si es revancha permitida y supera puntaje anterior
        if (scoreRecord.score > mem.scores[idx].score) {
          mem.scores[idx] = { ...mem.scores[idx], ...scoreRecord };
        }
        return mem.scores[idx];
      }
      mem.scores.push(scoreRecord);
      return scoreRecord;
    }

    const rows = await sbFetch(env, 'room_scores?on_conflict=room_code,user_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: scoreRecord,
    });
    return rows?.[0] || scoreRecord;
  }

  async function getGroupWeeklyLeague(chatInstance) {
    if (!chatInstance) return [];
    const weekStart = getWeekStartIso();

    let scores = [];
    if (!useSupabase) {
      scores = getMemoryStore().scores.filter(
        (s) => s.chat_instance === chatInstance && s.created_at >= weekStart
      );
    } else {
      scores =
        (await sbFetch(
          env,
          `room_scores?chat_instance=eq.${encodeURIComponent(chatInstance)}&created_at=gte.${encodeURIComponent(weekStart)}&select=user_id,player_name,score,correct_count,is_pro&limit=500`
        )) || [];
    }

    // Agregar por jugador en la semana
    const map = new Map();
    for (const s of scores) {
      const prev = map.get(s.user_id) || {
        userId: s.user_id,
        playerName: s.player_name,
        totalScore: 0,
        matches: 0,
        isPro: Boolean(s.is_pro),
      };
      prev.totalScore += Number(s.score || 0);
      prev.matches += 1;
      prev.playerName = s.player_name || prev.playerName;
      prev.isPro = prev.isPro || Boolean(s.is_pro);
      map.set(s.user_id, prev);
    }

    return [...map.values()]
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, 15);
  }

  async function recordStarsPayment({ telegramId, chargeId, productId, starsAmount, payload }) {
    const entry = {
      telegram_id: String(telegramId),
      telegram_payment_charge_id: String(chargeId),
      product_id: productId,
      stars_amount: Number(starsAmount || 0),
      payload: payload || null,
      created_at: new Date().toISOString(),
    };

    if (!useSupabase) {
      getMemoryStore().payments.push(entry);
      return entry;
    }

    await sbFetch(env, 'stars_payments', {
      method: 'POST',
      body: entry,
    });
    return entry;
  }

  return {
    isSupabase: useSupabase,
    getOrCreateUser,
    updateUser,
    getCachedTopic,
    saveCachedTopic,
    createRoom,
    getRoomByCode,
    getRoomLeaderboard,
    getUserRoomScore,
    saveRoomScore,
    getGroupWeeklyLeague,
    recordStarsPayment,
  };
}
