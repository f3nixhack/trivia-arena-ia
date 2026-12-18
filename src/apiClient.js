/**
 * Cliente HTTP unificado de F3nix Hub hacia `/api/*`.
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
  // Core & Hub
  bootstrap(customName = '', chatInstance = null, refCode = null) {
    return apiRequest('/api/profile/bootstrap', {
      method: 'POST',
      customName,
      body: { customName, chatInstance, refCode },
    });
  },
  claimDailyCheckin() {
    return apiRequest('/api/hub/checkin', { method: 'POST', body: {} });
  },
  claimDailyMission() {
    return apiRequest('/api/hub/mission/claim', { method: 'POST', body: {} });
  },
  toggleLabVote(ideaId) {
    return apiRequest('/api/hub/lab/vote', { method: 'POST', body: { ideaId } });
  },
  claimCommunityBonus(target) {
    return apiRequest('/api/hub/community/claim', { method: 'POST', body: { target } });
  },
  selectRunnerSkin(skinId) {
    return apiRequest('/api/hub/skin', { method: 'POST', body: { skinId } });
  },

  // Trivia Arena IA
  createRoom(payload) {
    return apiRequest('/api/rooms', {
      method: 'POST',
      customName: payload.playerName || '',
      body: payload,
    });
  },
  getRoom(roomCode, playerName = '') {
    return apiRequest(`/api/rooms/${encodeURIComponent(roomCode)}`, {
      method: 'GET',
      customName: playerName,
    });
  },
  getDailyChallenge(playerName = '') {
    return apiRequest('/api/daily', { method: 'GET', customName: playerName });
  },
  submitScore(roomCode, payload) {
    return apiRequest(`/api/rooms/${encodeURIComponent(roomCode)}/score`, {
      method: 'POST',
      customName: payload.playerName || '',
      body: payload,
    });
  },
  usePowerup(type) {
    return apiRequest('/api/powerups/use', { method: 'POST', body: { type } });
  },

  // Escudo Chat
  getEscudoHistory() {
    return apiRequest('/api/escudo/history', { method: 'GET' });
  },
  analyzeEscudo(text) {
    return apiRequest('/api/escudo/analyze', { method: 'POST', body: { text } });
  },

  // Quórum Express
  getRecentQuorum() {
    return apiRequest('/api/quorum/recent', { method: 'GET' });
  },
  createQuorumEvent(payload) {
    return apiRequest('/api/quorum/events', {
      method: 'POST',
      customName: payload.creatorName || '',
      body: payload,
    });
  },
  getQuorumEvent(code) {
    return apiRequest(`/api/quorum/events/${encodeURIComponent(code)}`, { method: 'GET' });
  },
  deleteQuorumEvent(code) {
    return apiRequest(`/api/quorum/events/${encodeURIComponent(code)}`, { method: 'DELETE' });
  },
  rsvpQuorum(code, payload) {
    return apiRequest(`/api/quorum/events/${encodeURIComponent(code)}/rsvp`, {
      method: 'POST',
      customName: payload.memberName || '',
      body: payload,
    });
  },
  toggleQuorumPaid(code, targetUserId) {
    return apiRequest(`/api/quorum/events/${encodeURIComponent(code)}/paid`, {
      method: 'POST',
      body: { targetUserId },
    });
  },

  // Roof Runner
  getRunnerToday() {
    return apiRequest('/api/runner/today', { method: 'GET' });
  },
  submitRunnerRun(payload) {
    return apiRequest('/api/runner/run', {
      method: 'POST',
      customName: payload.playerName || '',
      body: payload,
    });
  },

  // Juegos de Noticias Reales (¿Real o Chamuyo?, Al Mando 5 Min, Edición Ayer)
  getChamuyoToday() {
    return apiRequest('/api/news/chamuyo/today', { method: 'GET' });
  },
  submitChamuyo(payload) {
    return apiRequest('/api/news/chamuyo/submit', {
      method: 'POST',
      customName: payload.playerName || '',
      body: payload,
    });
  },
  getMandoWeek() {
    return apiRequest('/api/news/mando/week', { method: 'GET' });
  },
  submitMando(payload) {
    return apiRequest('/api/news/mando/submit', {
      method: 'POST',
      customName: payload.playerName || '',
      body: payload,
    });
  },
  getEdicionAyer(playerName = '') {
    return apiRequest('/api/news/ayer', { method: 'GET', customName: playerName });
  },

  // Búnker IA — Centro de Inteligencia Diario
  getBunkerToday() {
    return apiRequest('/api/bunker/today', { method: 'GET' });
  },
  analyzeClickbait(text) {
    return apiRequest('/api/bunker/clickbait', { method: 'POST', body: { text } });
  },
  submitBunkerReport(payload) {
    return apiRequest('/api/bunker/report', {
      method: 'POST',
      customName: payload.reporterName || '',
      body: payload,
    });
  },
  submitBunkerScore(payload) {
    return apiRequest('/api/bunker/score', {
      method: 'POST',
      customName: payload.playerName || '',
      body: payload,
    });
  },

  // F3nix Radio (Dial Mundial + Favoritas)
  getRadioCountries() {
    return apiRequest('/api/radio/countries', { method: 'GET' });
  },
  getRadioStations({ country = 'AR', tag = '', q = '', limit = 28 } = {}) {
    const params = new URLSearchParams({ country, tag, q, limit: String(limit) });
    return apiRequest(`/api/radio/stations?${params.toString()}`, { method: 'GET' });
  },
  getRadioStation(uuid) {
    return apiRequest(`/api/radio/station/${encodeURIComponent(uuid)}`, { method: 'GET' });
  },
  getRadioFavorites() {
    return apiRequest('/api/radio/favorites', { method: 'GET' });
  },
  toggleRadioFavorite(station) {
    return apiRequest('/api/radio/favorites/toggle', { method: 'POST', body: { station } });
  },
  claimRadioListenBonus() {
    return apiRequest('/api/radio/listen-bonus', { method: 'POST', body: {} });
  },

  // Turbo Rush 84
  getTurboToday(chatInstance = null) {
    const qs = chatInstance ? `?chatInstance=${encodeURIComponent(chatInstance)}` : '';
    return apiRequest(`/api/turbo/today${qs}`, { method: 'GET' });
  },
  submitTurboRun(payload) {
    return apiRequest('/api/turbo/run', {
      method: 'POST',
      customName: payload.playerName || '',
      body: payload,
    });
  },
  selectTurboCar(carId) {
    return apiRequest('/api/turbo/car', { method: 'POST', body: { carId } });
  },

  // Apex GP 90
  getApexToday(chatInstance = null) {
    const qs = chatInstance ? `?chatInstance=${encodeURIComponent(chatInstance)}` : '';
    return apiRequest(`/api/apex/today${qs}`, { method: 'GET' });
  },
  submitApexRun(payload) {
    return apiRequest('/api/apex/run', {
      method: 'POST',
      customName: payload.playerName || '',
      body: payload,
    });
  },
  selectApexCar(carId) {
    return apiRequest('/api/apex/car', { method: 'POST', body: { carId } });
  },

  // Clásicos Arcade (Galactic Phoenix 88, Cyber Maze 82 y BJJ Arena)
  getArcadeToday(gameId, chatInstance = null) {
    const qs = chatInstance ? `?chatInstance=${encodeURIComponent(chatInstance)}` : '';
    return apiRequest(`/api/arcade/${encodeURIComponent(gameId)}/today${qs}`, { method: 'GET' });
  },
  submitArcadeRun(gameId, payload) {
    return apiRequest(`/api/arcade/${encodeURIComponent(gameId)}/run`, {
      method: 'POST',
      customName: payload.playerName || '',
      body: payload,
    });
  },
  selectArcadeSkin(gameId, skinId) {
    return apiRequest(`/api/arcade/${encodeURIComponent(gameId)}/skin`, {
      method: 'POST',
      body: { skinId },
    });
  },
  saveEmpireState(state) {
    return apiRequest('/api/arcade/empire/state', {
      method: 'POST',
      body: { state },
    });
  },

  // Monetización (Adsgram + Telegram Stars)
  claimAdReward(rewardType, extra = {}) {
    return apiRequest('/api/rewards/ad', { method: 'POST', body: { rewardType, ...extra } });
  },
  createStarsInvoice(productId) {
    return apiRequest('/api/stars/invoice', { method: 'POST', body: { productId } });
  },
};
