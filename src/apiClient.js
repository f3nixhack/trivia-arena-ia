/**
 * Cliente HTTP tipado hacia `/api/*` (mismo dominio en Cloudflare Pages y dev local).
 */
import { getTelegramContext } from './telegram.js';

function buildHeaders(customName = '') {
  const ctx = getTelegramContext();
  const headers = {
    'Content-Type': 'application/json',
  };
  if (ctx.initData) {
    headers['X-Telegram-Init-Data'] = ctx.initData;
  } else {
    headers['X-Dev-User-Id'] = ctx.user.id;
    headers['X-Dev-User-Name'] = encodeURIComponent(customName || ctx.user.firstName || 'Jugador');
    if (ctx.chatInstance) {
      headers['X-Dev-Chat-Instance'] = ctx.chatInstance;
    }
  }
  return headers;
}

async function apiRequest(path, { method = 'GET', body = null, customName = '' } = {}) {
  const res = await fetch(path, {
    method,
    headers: buildHeaders(customName),
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({ ok: false, error: 'Respuesta inválida del servidor.' }));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || `Error HTTP ${res.status}`);
    err.code = data.code || null;
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data;
}

export const api = {
  bootstrap(customName = '', chatInstance = null) {
    return apiRequest('/api/profile/bootstrap', {
      method: 'POST',
      customName,
      body: { customName, chatInstance },
    });
  },

  createRoom({ topic, difficulty, questionCount, mode, playerName, chatInstance }) {
    return apiRequest('/api/rooms', {
      method: 'POST',
      customName: playerName,
      body: { topic, difficulty, questionCount, mode, playerName, chatInstance },
    });
  },

  getRoom(roomCode, playerName = '') {
    return apiRequest(`/api/rooms/${encodeURIComponent(roomCode)}`, {
      method: 'GET',
      customName: playerName,
    });
  },

  getDailyChallenge(playerName = '') {
    return apiRequest('/api/daily', {
      method: 'GET',
      customName: playerName,
    });
  },

  submitScore(roomCode, payload) {
    return apiRequest(`/api/rooms/${encodeURIComponent(roomCode)}/score`, {
      method: 'POST',
      customName: payload.playerName || '',
      body: payload,
    });
  },

  usePowerup(type) {
    return apiRequest('/api/powerups/use', {
      method: 'POST',
      body: { type },
    });
  },

  claimAdReward(rewardType) {
    return apiRequest('/api/rewards/ad', {
      method: 'POST',
      body: { rewardType },
    });
  },

  createStarsInvoice(productId) {
    return apiRequest('/api/stars/invoice', {
      method: 'POST',
      body: { productId },
    });
  },
};
