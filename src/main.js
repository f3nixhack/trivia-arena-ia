import { soundEngine } from './audio.js';
import { api } from './apiClient.js';
import { launchConfetti } from './confetti.js';
import {
  initTelegramApp,
  setBackButtonVisible,
  triggerHaptic,
  getTelegramContext,
  buildRoomShareUrl,
  shareViaTelegram,
  openStarsInvoice,
  copyToClipboard,
} from './telegram.js';

const RANDOM_TOPICS = [
  'Rock Argentino y Clásicos',
  'Universo Marvel y DC',
  'Videojuegos Retro y Modernos',
  'Mitología Griega y Nórdica',
  'Series de Culto de los 2000',
  'Astronomía y Misterios del Espacio',
  'Fútbol Sudamericano e Historia',
  'Anime Shonen Legendario',
  'Grandes Inventos de la Historia',
  'Gastronomía y Platos del Mundo',
  'Cine de Terror y Suspenso',
  'Curiosidades del Cuerpo Humano',
  'Geografía y Banderas del Mundo',
  'Tecnología e Inteligencia Artificial',
];

const QUESTION_DURATION = 15.0;
const MAX_POWERUPS_PER_MATCH = 2;

const AVATAR_GRADIENTS = [
  'from-tg-primary to-tg-accent',
  'from-pink-500 to-rose-500',
  'from-amber-500 to-orange-500',
  'from-emerald-500 to-teal-500',
  'from-indigo-500 to-violet-500',
];

const state = {
  currentScreen: 'home',
  tgCtx: null,
  profile: null,
  config: {
    botUsername: '',
    appShortName: 'jugar',
    storage: 'memory-dev',
    geminiConfigured: false,
    starsEnabled: false,
    starsCatalog: [],
  },
  dailyInfo: null,
  weeklyLeague: [],

  // Configuración elegida en Home
  selectedMode: 'group', // 'group' | 'practice'
  selectedDifficulty: 'normal', // 'facil' | 'normal' | 'experto'
  selectedCount: 10, // 5 | 10

  // Partida actual
  room: null, // { code, topic, difficulty, mode, source, isDaily, questions }
  realLeaderboard: [], // Puntajes reales ya guardados en la sala
  practiceBots: [],
  currentIndex: 0,
  questionEndTime: 0,
  timeRemaining: QUESTION_DURATION,
  timerInterval: null,
  botTimeouts: [],
  hasAnsweredCurrent: false,
  nextRoundScheduled: false,

  // Estado del jugador en la partida
  playerName: 'Jugador',
  liveScore: 0,
  correctCount: 0,
  currentStreak: 0,
  maxStreak: 0,
  answersLog: [], // [{ questionIndex, selectedIndex, timeRemaining, timeTaken, usedX2 }]
  powerupsUsedThisMatch: 0,
  used5050OnCurrent: false,
  usedTimeOnCurrent: false,
  usedX2OnCurrent: false,
  lastResult: null,
};

// ============================================================================
// UTILIDADES DE INTERFAZ
// ============================================================================
function $(id) {
  return document.getElementById(id);
}

function getInitial(name, fallback = 'J') {
  const first = Array.from(String(name ?? '').trim())[0];
  return first ? first.toUpperCase() : fallback;
}

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer = null;
function showToast(message, icon = '⚡') {
  const box = $('toast-box');
  $('toast-message').textContent = message;
  $('toast-icon').textContent = icon;
  box.classList.remove('opacity-0', '-translate-y-2');
  box.classList.add('opacity-100', 'translate-y-0');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    box.classList.remove('opacity-100', 'translate-y-0');
    box.classList.add('opacity-0', '-translate-y-2');
  }, 3200);
}

function showScreen(screenName) {
  state.currentScreen = screenName;
  const map = {
    home: 'screen-home',
    loading: 'screen-loading',
    game: 'screen-game',
    results: 'screen-results',
  };
  Object.entries(map).forEach(([key, id]) => {
    $(id).classList.toggle('hidden', key !== screenName);
  });
  setBackButtonVisible(screenName !== 'home');
}

function getStreakMultiplier(streak) {
  if (streak >= 5) return 2.0;
  if (streak >= 3) return 1.5;
  if (streak >= 2) return 1.2;
  return 1.0;
}

function calculateQuestionPoints(secondsRemaining, streakAfterCorrect, isX2) {
  const speedRatio = Math.max(0, Math.min(1, secondsRemaining / QUESTION_DURATION));
  const basePts = Math.round(500 + 500 * speedRatio);
  const streakMult = getStreakMultiplier(streakAfterCorrect);
  return Math.round(basePts * streakMult * (isX2 ? 2 : 1));
}

function clearRoundTimers() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
  state.botTimeouts.forEach((t) => clearTimeout(t));
  state.botTimeouts = [];
}

// ============================================================================
// INICIALIZACIÓN Y PERFIL
// ============================================================================
async function bootstrapApp() {
  state.tgCtx = getTelegramContext();

  initTelegramApp({
    onBack: () => {
      if (!$('shop-modal').classList.contains('hidden')) {
        closeShopModal();
        return;
      }
      if (state.currentScreen !== 'home') {
        resetToHome();
      }
    },
  });

  // Desbloquear Web Audio al primer toque en cualquier parte de la pantalla
  document.addEventListener('pointerdown', () => soundEngine.unlock(), { once: true });

  // Precargar nombre del usuario
  const savedName = state.tgCtx.user.firstName || localStorage.getItem('trivia_player_name') || '';
  if (savedName) {
    $('player-name').value = savedName;
    state.playerName = savedName;
  }

  if (state.tgCtx.chatTitle) {
    $('group-badge-text').textContent = state.tgCtx.chatTitle;
  } else if (state.tgCtx.isInsideTelegram) {
    $('group-badge-text').textContent = 'Conectado a Telegram';
  } else {
    $('group-badge-text').textContent = 'Modo local · Telegram OK';
  }

  bindEventListeners();

  try {
    const res = await api.bootstrap(savedName, state.tgCtx.chatInstance);
    state.profile = res.profile;
    state.config = res.config || state.config;
    state.dailyInfo = res.daily;
    state.weeklyLeague = res.weeklyLeague || [];
    renderProfileUI();
    renderWeeklyLeague();
    renderShopCatalog();

    // Si vino desde un enlace compartido (?startapp=room_XXXXXX o ?room=XXXXXX)
    if (state.tgCtx.initialRoomCode) {
      await joinExistingRoom(state.tgCtx.initialRoomCode, { fromDeepLink: true });
    }
  } catch (err) {
    console.error('Error en bootstrap:', err);
    showToast(err.message || 'No se pudo conectar al servidor.', '⚠️');
  }
}

function renderProfileUI() {
  const p = state.profile;
  if (!p) return;

  const displayName = $('player-name').value.trim() || p.firstName || 'Jugador';
  if (!$('player-name').value.trim() && p.firstName) {
    $('player-name').value = p.firstName;
  }
  const avatarEl = $('profile-avatar-circle');
  if (avatarEl) {
    avatarEl.textContent = getInitial(displayName, 'J');
  }
  const level = 1 + Math.floor((p.xp || 0) / 500);
  const lvlEl = $('profile-level-text');
  if (lvlEl) {
    lvlEl.textContent = p.isPro
      ? `⭐ Arena PRO · Nivel ${level} · ${(p.xp || 0).toLocaleString('es-AR')} XP`
      : `Nivel ${level} · ${(p.xp || 0).toLocaleString('es-AR')} XP`;
  }

  $('home-streak').textContent = `🔥 ${p.dailyStreak} ${p.dailyStreak === 1 ? 'día' : 'días'}`;
  $('home-creations-left').textContent = p.isPro
    ? '∞ Ilimitadas'
    : `${p.dailyCreationsRemaining} / ${p.dailyCreationsLimit} hoy`;

  const totalPowerups =
    (p.powerups?.fiftyFifty || 0) +
    (p.powerups?.extraTime || 0) +
    (p.powerups?.doublePoints || 0);
  $('home-powerups-total').textContent = `${totalPowerups}`;
  $('header-pro-label').textContent = p.isPro ? 'PRO ✓' : 'Tienda';

  if (state.dailyInfo?.alreadyPlayed) {
    $('daily-status-badge').textContent = 'JUGADO';
    $('daily-status-badge').className =
      'text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-tg-primary/20 text-tg-primary border border-tg-primary/35';
  } else {
    $('daily-status-badge').textContent = 'HOY · GRATIS';
    $('daily-status-badge').className =
      'text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30';
  }

  const adsLeft = Math.max(0, (p.maxDailyAds || 6) - (p.adsWatchedToday || 0));
  $('shop-ads-left').textContent = `${adsLeft}/${p.maxDailyAds || 6} hoy`;

  updatePowerupButtonsUI();
}

function renderWeeklyLeague() {
  const card = $('weekly-league-card');
  const list = $('weekly-league-list');
  if (!state.weeklyLeague || state.weeklyLeague.length === 0) {
    card.classList.add('hidden');
    return;
  }

  card.classList.remove('hidden');
  list.innerHTML = state.weeklyLeague
    .slice(0, 5)
    .map((entry, idx) => {
      const medal = idx === 0 ? '👑' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
      const isMe = state.profile && entry.userId === state.profile.id;
      return `
        <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl ${
          isMe ? 'bg-tg-primary/15 border border-tg-primary/40' : 'bg-tg-bg/70'
        }">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-xs font-black w-5 text-center">${medal}</span>
            <span class="text-xs font-bold truncate ${isMe ? 'text-tg-primary' : 'text-slate-200'}">
              ${escapeHTML(entry.playerName)} ${entry.isPro ? '⭐' : ''}
            </span>
          </div>
          <span class="text-xs font-black text-white tabular-nums shrink-0">${Number(entry.totalScore).toLocaleString('es-AR')} pts</span>
        </div>
      `;
    })
    .join('');
}

// ============================================================================
// EVENTOS DE INTERFAZ
// ============================================================================
function bindEventListeners() {
  $('header-home-btn').addEventListener('click', () => {
    if (state.currentScreen !== 'home') {
      soundEngine.play('click');
      resetToHome();
    }
  });

  $('sound-toggle-btn').addEventListener('click', () => {
    const enabled = soundEngine.toggle();
    $('sound-on-icon').classList.toggle('hidden', !enabled);
    $('sound-off-icon').classList.toggle('hidden', enabled);
  });

  $('open-shop-btn').addEventListener('click', openShopModal);
  $('home-powerups-pill').addEventListener('click', openShopModal);
  $('close-shop-btn').addEventListener('click', closeShopModal);
  $('shop-modal').addEventListener('click', (e) => {
    if (e.target === $('shop-modal')) closeShopModal();
  });

  // Cambio de modo (Grupo real vs Práctica IA)
  $('mode-group-btn').addEventListener('click', () => setGameMode('group'));
  $('mode-practice-btn').addEventListener('click', () => setGameMode('practice'));

  // Chips de tema rápido
  document.querySelectorAll('.topic-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('light');
      $('topic-input').value = btn.dataset.topic;
      $('topic-input').focus();
    });
  });

  // Botón tema al azar ("Sorprendeme")
  const randomBtn = $('random-topic-btn');
  if (randomBtn) {
    randomBtn.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('light');
      const current = $('topic-input').value.trim();
      const pool = RANDOM_TOPICS.filter((t) => t !== current);
      const pick = pool[Math.floor(Math.random() * pool.length)];
      $('topic-input').value = pick;
      $('topic-input').focus();
    });
  }

  // Sincronizar inicial del avatar al escribir nombre
  $('player-name').addEventListener('input', () => {
    const val = $('player-name').value.trim();
    const avatarEl = $('profile-avatar-circle');
    if (avatarEl) {
      avatarEl.textContent = getInitial(val || state.profile?.firstName, 'J');
    }
  });

  // Dificultad
  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('selection');
      state.selectedDifficulty = btn.dataset.difficulty;
      document.querySelectorAll('.diff-btn').forEach((b) => {
        const active = b.dataset.difficulty === state.selectedDifficulty;
        b.className = active
          ? 'diff-btn py-1.5 rounded-lg text-[11px] font-extrabold bg-tg-primary/20 text-tg-primary border border-tg-primary/30 transition'
          : 'diff-btn py-1.5 rounded-lg text-[11px] font-bold text-slate-400 transition';
      });
    });
  });

  // Cantidad de preguntas (5 o 10)
  document.querySelectorAll('.count-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('selection');
      state.selectedCount = Number(btn.dataset.count) === 5 ? 5 : 10;
      document.querySelectorAll('.count-btn').forEach((b) => {
        const active = Number(b.dataset.count) === state.selectedCount;
        b.className = active
          ? 'count-btn py-1.5 rounded-lg text-[11px] font-extrabold bg-tg-primary/20 text-tg-primary border border-tg-primary/30 transition'
          : 'count-btn py-1.5 rounded-lg text-[11px] font-bold text-slate-400 transition';
      });
    });
  });

  // Crear nueva sala
  $('start-btn').addEventListener('click', handleCreateRoomAndPlay);

  // Reto Diario Global
  $('daily-challenge-btn').addEventListener('click', handleStartDailyChallenge);

  // Unirse por código de sala
  $('join-room-btn').addEventListener('click', () => {
    const code = $('join-code-input').value.trim().toUpperCase();
    if (!code || code.length < 4) {
      triggerHaptic('warning');
      showToast('Ingresá un código de sala válido (ej. A7K9P2)', '🔑');
      return;
    }
    joinExistingRoom(code);
  });

  // Comodines en juego
  $('pu-5050-btn').addEventListener('click', () => activatePowerup('fiftyFifty'));
  $('pu-time-btn').addEventListener('click', () => activatePowerup('extraTime'));
  $('pu-x2-btn').addEventListener('click', () => activatePowerup('doublePoints'));

  // Resultados
  $('share-challenge-btn').addEventListener('click', handleShareChallenge);
  $('copy-room-link-btn').addEventListener('click', handleCopyRoomLink);
  $('play-again-btn').addEventListener('click', () => {
    soundEngine.play('click');
    resetToHome();
  });
  $('refresh-leaderboard-btn').addEventListener('click', refreshCurrentRoomLeaderboard);

  // Botones de recompensa por anuncios en la tienda
  document.querySelectorAll('.ad-reward-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleWatchRewardedAd(btn.dataset.adReward));
  });
}

function setGameMode(mode) {
  soundEngine.play('click');
  triggerHaptic('selection');
  state.selectedMode = mode;

  const isGroup = mode === 'group';
  $('mode-group-btn').className = isGroup
    ? 'py-2 px-3 rounded-lg text-xs font-extrabold transition bg-gradient-to-r from-tg-primary to-sky-500 text-white shadow-md shadow-tg-primary/25 flex items-center justify-center gap-1.5'
    : 'py-2 px-3 rounded-lg text-xs font-bold transition text-slate-400 hover:text-white flex items-center justify-center gap-1.5';
  $('mode-practice-btn').className = !isGroup
    ? 'py-2 px-3 rounded-lg text-xs font-extrabold transition bg-gradient-to-r from-tg-accent to-indigo-500 text-white shadow-md shadow-tg-accent/25 flex items-center justify-center gap-1.5'
    : 'py-2 px-3 rounded-lg text-xs font-bold transition text-slate-400 hover:text-white flex items-center justify-center gap-1.5';

  $('start-btn-text').textContent = isGroup
    ? 'Crear Sala con IA y Jugar'
    : 'Jugar Práctica vs IA';
  $('mode-helper-text').textContent = isGroup
    ? 'Genera una sala real con enlace para retar a tus amigos en Telegram.'
    : 'Entrená contra 3 bots de IA con dificultad progresiva.';
}

// ============================================================================
// FLUJO DE SALAS Y RETO DIARIO
// ============================================================================
function getEnteredPlayerName() {
  const raw = $('player-name').value.trim();
  const finalName = raw || state.profile?.firstName || 'Jugador';
  localStorage.setItem('trivia_player_name', finalName);
  state.playerName = finalName;
  return finalName;
}

async function handleCreateRoomAndPlay() {
  const topic = $('topic-input').value.trim();
  if (!topic || topic.length < 2) {
    triggerHaptic('warning');
    showToast('Escribí un tema o elegí una sugerencia rápida', '✍️');
    $('topic-input').focus();
    return;
  }

  soundEngine.play('click');
  triggerHaptic('medium');
  const playerName = getEnteredPlayerName();

  showLoadingScreen(topic, [
    'Consultando a Gemini IA para crear preguntas únicas...',
    'Generando datos curiosos para cada respuesta...',
    'Creando tu sala compartible para el grupo...',
  ]);

  try {
    const res = await api.createRoom({
      topic,
      difficulty: state.selectedDifficulty,
      questionCount: state.selectedCount,
      mode: state.selectedMode,
      playerName,
      chatInstance: state.tgCtx?.chatInstance,
    });

    stopLoadingMessages();
    state.profile = res.profile;
    renderProfileUI();

    if (res.room.source === 'demo') {
      showToast('Modo demo local (agregá GEMINI_API_KEY para IA libre)', '💡');
    } else if (res.room.source === 'cache') {
      showToast('¡Trivia cargada al instante desde caché!', '⚡');
    }

    startMatchWithRoom(res.room, res.leaderboard || []);
  } catch (err) {
    stopLoadingMessages();
    triggerHaptic('error');
    if (err.code === 'DAILY_LIMIT_REACHED') {
      showToast('Límite diario alcanzado · Mirá un anuncio corto o activá PRO', '🎬');
      showScreen('home');
      openShopModal();
      return;
    }
    showToast(err.message || 'Error generando la trivia.', '⚠️');
    showScreen('home');
  }
}

async function handleStartDailyChallenge() {
  soundEngine.play('click');
  triggerHaptic('medium');
  const playerName = getEnteredPlayerName();

  showLoadingScreen('Reto Diario Global', [
    'Cargando el desafío global de hoy...',
    'Sincronizando ranking mundial...',
  ]);

  try {
    const res = await api.getDailyChallenge(playerName);
    stopLoadingMessages();
    state.profile = res.profile;
    renderProfileUI();

    if (res.myPreviousScore) {
      state.room = res.room;
      state.realLeaderboard = res.leaderboard || [];
      showPreviousResults(res.room, res.myPreviousScore, res.leaderboard || []);
      showToast('Ya jugaste el Reto Diario de hoy · Mirá el podio', '🏆');
      return;
    }

    startMatchWithRoom(res.room, res.leaderboard || []);
  } catch (err) {
    stopLoadingMessages();
    triggerHaptic('error');
    showToast(err.message || 'No se pudo cargar el Reto Diario.', '⚠️');
    showScreen('home');
  }
}

async function joinExistingRoom(roomCode, { fromDeepLink = false } = {}) {
  soundEngine.play('click');
  const playerName = getEnteredPlayerName();

  showLoadingScreen(`Sala ${roomCode}`, [
    'Buscando la sala de tu grupo...',
    'Cargando preguntas y podio real...',
  ]);

  try {
    const res = await api.getRoom(roomCode, playerName);
    stopLoadingMessages();
    state.profile = res.profile;
    renderProfileUI();

    if (res.myPreviousScore) {
      state.room = res.room;
      state.realLeaderboard = res.leaderboard || [];
      showPreviousResults(res.room, res.myPreviousScore, res.leaderboard || []);
      showToast('Ya participaste en esta sala · Podio actualizado', '🏅');
      return;
    }

    if (fromDeepLink) {
      showToast(`¡Desafío recibido: ${res.room.topic}!`, '🔥');
    }
    startMatchWithRoom(res.room, res.leaderboard || []);
  } catch (err) {
    stopLoadingMessages();
    triggerHaptic('error');
    showToast(err.message || 'Sala no encontrada.', '⚠️');
    showScreen('home');
  }
}

let loadingMsgTimer = null;
function showLoadingScreen(topicLabel, messages) {
  $('loading-topic-label').textContent = `Tema: ${topicLabel}`;
  $('loading-status-text').textContent = messages[0];
  showScreen('loading');

  let idx = 0;
  clearInterval(loadingMsgTimer);
  loadingMsgTimer = setInterval(() => {
    idx = (idx + 1) % messages.length;
    $('loading-status-text').textContent = messages[idx];
  }, 1500);
}

function stopLoadingMessages() {
  clearInterval(loadingMsgTimer);
  loadingMsgTimer = null;
}

// ============================================================================
// MOTOR DE PARTIDA EN VIVO
// ============================================================================
function startMatchWithRoom(room, leaderboard) {
  clearRoundTimers();
  state.room = room;
  state.realLeaderboard = leaderboard || [];
  state.currentIndex = 0;
  state.liveScore = 0;
  state.correctCount = 0;
  state.currentStreak = 0;
  state.maxStreak = 0;
  state.answersLog = [];
  state.powerupsUsedThisMatch = 0;
  state.nextRoundScheduled = false;

  // Solo crear bots si el usuario eligió explícitamente "Práctica vs IA"
  if (room.mode === 'practice') {
    state.practiceBots = [
      { id: 'bot_1', name: 'Sofía IA', initial: 'S', bg: AVATAR_GRADIENTS[1], score: 0, answered: false, correct: null, accuracy: 0.78, minDelay: 2.2, maxDelay: 7.2 },
      { id: 'bot_2', name: 'Lucas IA', initial: 'L', bg: AVATAR_GRADIENTS[2], score: 0, answered: false, correct: null, accuracy: 0.65, minDelay: 3.4, maxDelay: 10.0 },
      { id: 'bot_3', name: 'Valen IA', initial: 'V', bg: AVATAR_GRADIENTS[3], score: 0, answered: false, correct: null, accuracy: 0.55, minDelay: 4.5, maxDelay: 12.2 },
    ];
  } else {
    state.practiceBots = [];
  }

  $('live-topic-badge').textContent = room.topic;
  $('live-mode-label').innerHTML =
    room.mode === 'practice'
      ? '<span class="w-1.5 h-1.5 rounded-full bg-tg-accent"></span> Práctica vs IA'
      : room.isDaily
        ? '<span class="w-1.5 h-1.5 rounded-full bg-tg-warning animate-pulse"></span> Reto Diario Global'
        : `<span class="w-1.5 h-1.5 rounded-full bg-tg-success animate-pulse"></span> Sala ${escapeHTML(room.code)}`;

  showScreen('game');
  loadQuestion(0);
}

function renderLiveLeaderboard() {
  const container = $('live-leaderboard');
  const myId = state.profile?.id || 'me';
  const myEntry = {
    id: myId,
    name: state.playerName,
    initial: getInitial(state.playerName, 'T'),
    bg: AVATAR_GRADIENTS[0],
    score: state.liveScore,
    isUser: true,
    answered: state.hasAnsweredCurrent,
    correct: state.answersLog[state.currentIndex]
      ? state.answersLog[state.currentIndex].selectedIndex === state.room.questions[state.currentIndex]?.correctIndex
      : null,
  };

  let entries = [myEntry];

  if (state.room.mode === 'practice') {
    entries = entries.concat(state.practiceBots.map((b) => ({ ...b, isUser: false })));
  } else {
    // Rivales reales que ya jugaron esta sala
    const rivals = state.realLeaderboard
      .filter((r) => r.user_id !== myId)
      .slice(0, 3)
      .map((r, i) => ({
        id: r.user_id,
        name: r.player_name,
        initial: r.avatar_initial || getInitial(r.player_name, 'J'),
        bg: AVATAR_GRADIENTS[(i + 1) % AVATAR_GRADIENTS.length],
        score: Number(r.score || 0),
        isUser: false,
        isRealRival: true,
      }));
    entries = entries.concat(rivals);
  }

  entries.sort((a, b) => b.score - a.score);

  // Completar hasta 4 slots visuales en modo sala nueva con indicador honesto
  const cardsHtml = entries.slice(0, 4).map((p, idx) => {
    let dotHtml = '<span class="w-2 h-2 rounded-full bg-tg-primary/60" title="Puntaje a superar"></span>';
    if (p.isUser || state.room.mode === 'practice') {
      dotHtml = p.answered
        ? p.correct
          ? '<span class="w-2 h-2 rounded-full bg-tg-success"></span>'
          : '<span class="w-2 h-2 rounded-full bg-tg-danger"></span>'
        : '<span class="w-2 h-2 rounded-full bg-slate-600 animate-pulse"></span>';
    }

    const ringClass = p.isUser
      ? 'border-tg-primary bg-tg-primary/10'
      : 'border-tg-border/80 bg-tg-bg/70';

    return `
      <div class="rounded-xl border ${ringClass} p-1.5 flex flex-col items-center text-center transition-all duration-300">
        <div class="w-full flex items-center justify-between text-[9px] font-extrabold text-slate-400 px-0.5 mb-0.5">
          <span>#${idx + 1}</span>
          ${dotHtml}
        </div>
        <div class="w-6 h-6 rounded-full bg-gradient-to-tr ${p.bg} text-[11px] font-black text-white flex items-center justify-center shadow">
          ${escapeHTML(p.initial)}
        </div>
        <p class="text-[10px] font-bold truncate w-full mt-1 ${p.isUser ? 'text-tg-primary' : 'text-slate-200'}">
          ${escapeHTML(p.name)}
        </p>
        <p class="text-[11px] font-black text-white tabular-nums leading-tight">${p.score.toLocaleString('es-AR')}</p>
      </div>
    `;
  });

  const emptySlots = Math.max(0, 4 - cardsHtml.length);
  for (let i = 0; i < emptySlots; i++) {
    cardsHtml.push(`
      <div class="rounded-xl border border-dashed border-tg-border/60 bg-tg-bg/40 p-1.5 flex flex-col items-center justify-center text-center opacity-70">
        <span class="text-sm mb-0.5">👥</span>
        <p class="text-[9px] font-semibold text-slate-400 leading-tight">Espacio<br/>del grupo</p>
      </div>
    `);
  }

  container.innerHTML = cardsHtml.join('');
}

function updateStreakBadge() {
  const badge = $('streak-badge');
  if (state.currentStreak >= 2) {
    const mult = getStreakMultiplier(state.currentStreak);
    badge.textContent = `🔥 ${state.currentStreak} · x${mult.toFixed(1)}`;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

function updatePowerupButtonsUI() {
  const pu = state.profile?.powerups || { fiftyFifty: 0, extraTime: 0, doublePoints: 0 };
  $('pu-5050-qty').textContent = pu.fiftyFifty;
  $('pu-time-qty').textContent = pu.extraTime;
  $('pu-x2-qty').textContent = pu.doublePoints;

  const limitReached = state.powerupsUsedThisMatch >= MAX_POWERUPS_PER_MATCH;
  const locked = state.hasAnsweredCurrent || limitReached;

  $('pu-5050-btn').disabled = locked || state.used5050OnCurrent;
  $('pu-time-btn').disabled = locked || state.usedTimeOnCurrent;
  $('pu-x2-btn').disabled = locked || state.usedX2OnCurrent;
}

function renderQuestionProgressDots() {
  const container = $('question-progress-dots');
  if (!container || !state.room) return;

  container.innerHTML = state.room.questions
    .map((q, idx) => {
      const log = state.answersLog[idx];
      let cls = 'bg-white/10';
      if (log) {
        cls =
          log.selectedIndex === q.correctIndex
            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.55)]'
            : 'bg-rose-500/85';
      } else if (idx === state.currentIndex) {
        cls = 'bg-tg-primary shadow-[0_0_8px_rgba(42,171,238,0.75)] animate-pulse';
      }
      return `<div class="h-1 flex-1 rounded-full transition-all duration-300 ${cls}"></div>`;
    })
    .join('');
}

function loadQuestion(index) {
  clearRoundTimers();
  state.currentIndex = index;
  state.hasAnsweredCurrent = false;
  state.used5050OnCurrent = false;
  state.usedTimeOnCurrent = false;
  state.usedX2OnCurrent = false;
  state.timeRemaining = QUESTION_DURATION;

  state.practiceBots.forEach((b) => {
    b.answered = false;
    b.correct = null;
  });

  const qData = state.room.questions[index];
  $('question-counter').textContent = `${index + 1}/${state.room.questions.length}`;
  $('question-text').textContent = qData.question;
  $('double-active-badge').classList.add('hidden');
  $('round-feedback').textContent =
    state.powerupsUsedThisMatch < MAX_POWERUPS_PER_MATCH
      ? 'Respondé rápido · Podés usar hasta 2 comodines por partida'
      : 'Respondé rápido para encadenar rachas';
  $('round-feedback').className = 'text-xs font-bold text-slate-400';
  $('round-fact').classList.add('hidden');

  updateStreakBadge();
  updatePowerupButtonsUI();
  renderLiveLeaderboard();
  renderQuestionProgressDots();

  const letters = ['A', 'B', 'C', 'D'];
  $('options-container').innerHTML = qData.options
    .map(
      (optText, i) => `
      <button type="button" id="opt-btn-${i}" data-index="${i}"
        class="option-btn w-full text-left p-3.5 rounded-2xl glass-subtle hover:bg-tg-card-hover hover:border-tg-primary/45 active:scale-[0.985] transition-all duration-150 flex items-center gap-3 group">
        <span id="opt-badge-${i}" class="w-8 h-8 rounded-xl bg-tg-bg/90 border border-white/10 group-hover:border-tg-primary/60 text-xs font-extrabold text-slate-300 group-hover:text-tg-primary flex items-center justify-center shrink-0 transition">
          ${letters[i]}
        </span>
        <span class="text-sm font-semibold text-slate-100 leading-snug">${escapeHTML(optText)}</span>
      </button>
    `
    )
    .join('');

  document.querySelectorAll('.option-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleUserAnswer(Number(btn.dataset.index)));
  });

  if (state.room.mode === 'practice') {
    schedulePracticeBots();
  }

  // Temporizador basado en timestamp final (permite sumar +5s con precisión absoluta)
  state.questionEndTime = performance.now() + QUESTION_DURATION * 1000;
  let lastWholeSec = QUESTION_DURATION;
  updateTimerUI(QUESTION_DURATION);

  state.timerInterval = setInterval(() => {
    const remaining = Math.max(0, (state.questionEndTime - performance.now()) / 1000);
    state.timeRemaining = remaining;
    updateTimerUI(remaining);

    const whole = Math.ceil(remaining);
    if (!state.hasAnsweredCurrent && whole <= 4 && whole > 0 && whole !== lastWholeSec) {
      lastWholeSec = whole;
      soundEngine.play('tick');
    }

    if (remaining <= 0) {
      handleTimeUp();
    }
  }, 50);
}

function updateTimerUI(remaining) {
  const pct = Math.min(100, (remaining / QUESTION_DURATION) * 100);
  const bar = $('timer-bar');
  const txt = $('timer-text');

  bar.style.width = `${pct}%`;
  txt.textContent = `${remaining.toFixed(1)}s`;

  if (remaining <= 4) {
    bar.className = 'h-full bg-tg-danger rounded-full transition-all duration-75 ease-linear';
    txt.className = 'text-sm font-black text-tg-danger tabular-nums bg-tg-danger/15 px-2.5 py-0.5 rounded-lg animate-pulse';
  } else if (remaining <= 8) {
    bar.className = 'h-full bg-tg-warning rounded-full transition-all duration-75 ease-linear';
    txt.className = 'text-sm font-black text-tg-warning tabular-nums bg-tg-warning/15 px-2.5 py-0.5 rounded-lg';
  } else {
    bar.className = 'h-full bg-gradient-to-r from-tg-primary to-tg-accent rounded-full transition-all duration-75 ease-linear';
    txt.className = 'text-sm font-black text-tg-primary tabular-nums bg-tg-primary/10 px-2.5 py-0.5 rounded-lg';
  }
}

function schedulePracticeBots() {
  state.practiceBots.forEach((bot) => {
    const delaySec = bot.minDelay + Math.random() * (bot.maxDelay - bot.minDelay);
    const tid = setTimeout(() => {
      if (bot.answered) return;
      bot.answered = true;
      const isCorrect = Math.random() < bot.accuracy;
      bot.correct = isCorrect;
      if (isCorrect) {
        const rem = Math.max(0, QUESTION_DURATION - delaySec);
        bot.score += calculateQuestionPoints(rem, 1, false);
      }
      renderLiveLeaderboard();
      if (state.hasAnsweredCurrent && state.practiceBots.every((b) => b.answered)) {
        advanceToNextQuestion();
      }
    }, delaySec * 1000);
    state.botTimeouts.push(tid);
  });
}

async function activatePowerup(type) {
  if (state.hasAnsweredCurrent) return;
  if (state.powerupsUsedThisMatch >= MAX_POWERUPS_PER_MATCH) {
    showToast('Máximo 2 comodines por partida para que sea justo', '⚖️');
    return;
  }

  const qty = state.profile?.powerups?.[type] || 0;
  if (qty <= 0) {
    triggerHaptic('warning');
    showToast('Sin comodines · Ganá gratis en la Tienda mirando un anuncio', '🎬');
    return;
  }

  // Aplicar de inmediato para 0 lag y sincronizar en segundo plano con el servidor
  const qData = state.room.questions[state.currentIndex];

  if (type === 'fiftyFifty') {
    if (state.used5050OnCurrent) return;
    state.used5050OnCurrent = true;
    const wrongIndices = [0, 1, 2, 3].filter((i) => i !== qData.correctIndex);
    // Mezclar y eliminar 2 incorrectas
    wrongIndices.sort(() => Math.random() - 0.5);
    wrongIndices.slice(0, 2).forEach((idx) => {
      const btn = $(`opt-btn-${idx}`);
      if (btn) {
        btn.disabled = true;
        btn.classList.add('opacity-20', 'line-through', 'pointer-events-none');
      }
    });
    showToast('50/50 activado · 2 opciones eliminadas', '🎯');
  } else if (type === 'extraTime') {
    if (state.usedTimeOnCurrent) return;
    state.usedTimeOnCurrent = true;
    state.questionEndTime += 5000;
    state.timeRemaining += 5.0;
    updateTimerUI(state.timeRemaining);
    showToast('+5 segundos agregados al reloj', '⏱️');
  } else if (type === 'doublePoints') {
    if (state.usedX2OnCurrent) return;
    state.usedX2OnCurrent = true;
    $('double-active-badge').classList.remove('hidden');
    showToast('Doble puntaje activo para esta pregunta', '⚡');
  }

  state.powerupsUsedThisMatch += 1;
  state.profile.powerups[type] = Math.max(0, qty - 1);
  soundEngine.play('powerup');
  triggerHaptic('medium');
  updatePowerupButtonsUI();

  api.usePowerup(type).then((res) => {
    if (res.profile) {
      state.profile = res.profile;
      renderProfileUI();
    }
  }).catch(() => {});
}

function handleUserAnswer(selectedIndex) {
  if (state.hasAnsweredCurrent) return;
  state.hasAnsweredCurrent = true;
  clearInterval(state.timerInterval);
  state.timerInterval = null;

  const qData = state.room.questions[state.currentIndex];
  const isCorrect = selectedIndex === qData.correctIndex;
  const maxDurationForQ = QUESTION_DURATION + (state.usedTimeOnCurrent ? 5 : 0);
  const timeTaken = Math.max(0.2, maxDurationForQ - state.timeRemaining);

  state.answersLog[state.currentIndex] = {
    questionIndex: state.currentIndex,
    selectedIndex,
    timeRemaining: Number(state.timeRemaining.toFixed(2)),
    timeTaken: Number(timeTaken.toFixed(2)),
    usedX2: state.usedX2OnCurrent,
  };

  for (let i = 0; i < 4; i++) {
    const btn = $(`opt-btn-${i}`);
    const badge = $(`opt-badge-${i}`);
    btn.disabled = true;

    if (i === qData.correctIndex) {
      btn.className = 'w-full text-left p-3.5 rounded-2xl bg-tg-success/20 border-2 border-tg-success flex items-center gap-3 transition-all anim-pop';
      badge.className = 'w-8 h-8 rounded-xl bg-tg-success text-xs font-black text-white flex items-center justify-center shrink-0';
    } else if (i === selectedIndex && !isCorrect) {
      btn.className = 'w-full text-left p-3.5 rounded-2xl bg-tg-danger/20 border-2 border-tg-danger flex items-center gap-3 transition-all anim-shake';
      badge.className = 'w-8 h-8 rounded-xl bg-tg-danger text-xs font-black text-white flex items-center justify-center shrink-0';
    } else {
      btn.className = 'w-full text-left p-3.5 rounded-2xl bg-tg-card/40 border border-tg-border/40 opacity-40 flex items-center gap-3';
    }
  }

  const feedbackEl = $('round-feedback');

  if (isCorrect) {
    state.correctCount += 1;
    state.currentStreak += 1;
    if (state.currentStreak > state.maxStreak) state.maxStreak = state.currentStreak;

    const earned = calculateQuestionPoints(state.timeRemaining, state.currentStreak, state.usedX2OnCurrent);
    state.liveScore += earned;

    soundEngine.play('correct', state.currentStreak);
    triggerHaptic('success');

    const streakTxt = state.currentStreak >= 2 ? ` · Racha x${getStreakMultiplier(state.currentStreak).toFixed(1)}!` : '';
    const x2Txt = state.usedX2OnCurrent ? ' · x2!' : '';
    feedbackEl.textContent = `¡Correcto! +${earned.toLocaleString('es-AR')} pts${streakTxt}${x2Txt}`;
    feedbackEl.className = 'text-xs font-extrabold text-tg-success';
  } else {
    state.currentStreak = 0;
    soundEngine.play('wrong');
    triggerHaptic('error');
    feedbackEl.textContent = '¡Incorrecto! Se cortó la racha';
    feedbackEl.className = 'text-xs font-extrabold text-tg-danger';
  }

  // Mostrar micro-dato curioso
  if (qData.fact) {
    $('round-fact').textContent = `💡 ${qData.fact}`;
    $('round-fact').classList.remove('hidden');
  }

  updateStreakBadge();
  updatePowerupButtonsUI();
  renderLiveLeaderboard();
  renderQuestionProgressDots();

  // En modo grupo/diario avanzamos tras mostrar el micro-dato (1.9s); en práctica esperamos brevemente a bots
  const waitMs = state.room.mode === 'practice' && !state.practiceBots.every((b) => b.answered) ? 2100 : 1950;
  advanceToNextQuestion(waitMs);
}

function handleTimeUp() {
  if (state.hasAnsweredCurrent) return;
  state.hasAnsweredCurrent = true;
  clearInterval(state.timerInterval);
  state.timerInterval = null;

  const qData = state.room.questions[state.currentIndex];
  state.currentStreak = 0;
  state.answersLog[state.currentIndex] = {
    questionIndex: state.currentIndex,
    selectedIndex: -1,
    timeRemaining: 0,
    timeTaken: QUESTION_DURATION + (state.usedTimeOnCurrent ? 5 : 0),
    usedX2: false,
  };

  for (let i = 0; i < 4; i++) {
    const btn = $(`opt-btn-${i}`);
    btn.disabled = true;
    if (i === qData.correctIndex) {
      btn.className = 'w-full text-left p-3.5 rounded-2xl bg-tg-success/20 border-2 border-tg-success flex items-center gap-3';
    } else {
      btn.className = 'w-full text-left p-3.5 rounded-2xl bg-tg-card/40 border border-tg-border/40 opacity-40 flex items-center gap-3';
    }
  }

  soundEngine.play('wrong');
  triggerHaptic('warning');
  $('round-feedback').textContent = '⏰ ¡Se acabó el tiempo!';
  $('round-feedback').className = 'text-xs font-extrabold text-tg-warning';
  if (qData.fact) {
    $('round-fact').textContent = `💡 ${qData.fact}`;
    $('round-fact').classList.remove('hidden');
  }

  updateStreakBadge();
  updatePowerupButtonsUI();
  renderLiveLeaderboard();
  renderQuestionProgressDots();
  advanceToNextQuestion(1950);
}

function advanceToNextQuestion(delayMs = 1800) {
  if (state.nextRoundScheduled) return;
  state.nextRoundScheduled = true;

  setTimeout(() => {
    clearRoundTimers();
    state.nextRoundScheduled = false;
    if (state.currentIndex + 1 < state.room.questions.length) {
      loadQuestion(state.currentIndex + 1);
    } else {
      finishMatch();
    }
  }, delayMs);
}

// ============================================================================
// RESULTADOS, PODIO REAL Y COMPARTIR EN TELEGRAM
// ============================================================================
async function finishMatch() {
  clearRoundTimers();
  soundEngine.play('finish');
  triggerHaptic('success');

  const avgLocalTime =
    state.answersLog.length > 0
      ? state.answersLog.reduce((acc, a) => acc + (a.timeTaken || 0), 0) / state.answersLog.length
      : 0;

  // Enviar respuestas al servidor para verificación anti-trampa y guardado en el podio real
  let leaderboard = [];
  let userRank = 1;
  let finalScore = state.liveScore;
  let finalCorrect = state.correctCount;
  let finalAvgTime = avgLocalTime;
  let finalMaxStreak = state.maxStreak;

  if (state.room.mode === 'practice') {
    const myId = state.profile?.id || 'me';
    leaderboard = [
      {
        user_id: myId,
        player_name: state.playerName,
        avatar_initial: getInitial(state.playerName, 'J'),
        score: state.liveScore,
        correct_count: state.correctCount,
        is_pro: Boolean(state.profile?.isPro),
      },
      ...state.practiceBots.map((b) => ({
        user_id: b.id,
        player_name: b.name,
        avatar_initial: b.initial,
        score: b.score,
        correct_count: '-',
        is_pro: false,
      })),
    ].sort((a, b) => b.score - a.score);
    userRank = leaderboard.findIndex((p) => p.user_id === myId) + 1;
  } else {
    try {
      const res = await api.submitScore(state.room.code, {
        playerName: state.playerName,
        chatInstance: state.tgCtx?.chatInstance,
        answers: state.answersLog,
      });

      state.profile = res.profile;
      renderProfileUI();

      leaderboard = res.leaderboard || [];
      userRank = res.userRank || 1;
      finalScore = res.verified?.score ?? state.liveScore;
      finalCorrect = res.verified?.correctCount ?? state.correctCount;
      finalAvgTime = res.verified?.avgTime ?? avgLocalTime;
      finalMaxStreak = res.verified?.maxStreak ?? state.maxStreak;

      if (state.room.isDaily && state.dailyInfo) {
        state.dailyInfo.alreadyPlayed = true;
        renderProfileUI();
      }
    } catch (err) {
      console.error('Error guardando puntaje:', err);
      showToast('No se pudo guardar el puntaje en línea', '⚠️');
      leaderboard = [
        {
          user_id: state.profile?.id || 'me',
          player_name: state.playerName,
          avatar_initial: getInitial(state.playerName, 'J'),
          score: state.liveScore,
          correct_count: state.correctCount,
        },
      ];
    }
  }

  state.realLeaderboard = leaderboard;
  state.lastResult = {
    rank: userRank,
    score: finalScore,
    correctCount: finalCorrect,
    totalQuestions: state.room.questions.length,
    avgTime: finalAvgTime,
    maxStreak: finalMaxStreak,
  };

  renderResultsScreen(state.room, leaderboard, state.lastResult);
  showScreen('results');

  if (userRank === 1 || finalCorrect / Math.max(1, state.room.questions.length) >= 0.6) {
    launchConfetti();
  }
}

function showPreviousResults(room, prevScore, leaderboard) {
  const myId = state.profile?.id;
  const rank = Math.max(1, leaderboard.findIndex((p) => p.user_id === myId) + 1);
  state.lastResult = {
    rank,
    score: Number(prevScore.score || 0),
    correctCount: Number(prevScore.correct_count || 0),
    totalQuestions: Number(prevScore.total_questions || room.questions.length),
    avgTime: Number(prevScore.avg_time || 0),
    maxStreak: Number(prevScore.max_streak || 0),
  };
  renderResultsScreen(room, leaderboard, state.lastResult);
  showScreen('results');
}

function renderResultsScreen(room, leaderboard, stats) {
  const myId = state.profile?.id || 'me';
  const badgeEl = $('result-badge');
  const headlineEl = $('result-headline');

  if (stats.rank === 1) {
    badgeEl.textContent = leaderboard.length === 1 ? '🎯 ¡Puntaje Marcado!' : '👑 ¡Campeón de la Sala!';
    badgeEl.className = 'inline-block text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-tg-warning/20 text-tg-warning';
    headlineEl.textContent =
      leaderboard.length === 1
        ? `¡Dejaste la vara alta, ${state.playerName}!`
        : `¡Arrasaste, ${state.playerName}!`;
  } else if (stats.rank === 2) {
    badgeEl.textContent = '🥈 Subcampeón de la Sala';
    badgeEl.className = 'inline-block text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-slate-400/20 text-slate-300';
    headlineEl.textContent = `¡A un paso del #1, ${state.playerName}!`;
  } else {
    badgeEl.textContent = `🏅 Puesto #${stats.rank} en la Sala`;
    badgeEl.className = 'inline-block text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-tg-primary/20 text-tg-primary';
    headlineEl.textContent = `¡Buena partida, ${state.playerName}!`;
  }

  $('result-topic-sub').textContent = `Tema: ${room.topic}`;
  $('result-room-code').textContent = room.code;
  $('result-source-label').textContent =
    room.source === 'demo' ? 'Banco Demo' : room.source === 'cache' ? 'Caché IA' : 'Gemini IA';

  // Podio metálico adaptativo (oro, plata, bronce) seguro para 1, 2 o 3+ jugadores
  const podiumSlots = [
    {
      player: leaderboard[1] || null,
      rank: 2,
      height: 'h-20',
      medal: '🥈',
      border: 'border-slate-300/45',
      pedestal: 'from-slate-800/80 to-slate-700/40',
    },
    {
      player: leaderboard[0] || null,
      rank: 1,
      height: 'h-28',
      medal: '👑',
      border: 'border-amber-400/80',
      pedestal: 'from-amber-500/20 via-slate-800/80 to-amber-500/10 shadow-[0_-8px_24px_-6px_rgba(245,158,11,0.3)]',
    },
    {
      player: leaderboard[2] || null,
      rank: 3,
      height: 'h-16',
      medal: '🥉',
      border: 'border-amber-700/60',
      pedestal: 'from-amber-950/60 to-slate-800/50',
    },
  ];

  $('podium-container').innerHTML = podiumSlots
    .map((slot, i) => {
      if (!slot.player) {
        return `
          <div class="flex flex-col items-center opacity-55">
            <span class="text-base mb-1">${slot.medal}</span>
            <div class="w-9 h-9 rounded-full border border-dashed border-slate-500/60 flex items-center justify-center text-xs text-slate-500 mb-1.5">?</div>
            <p class="text-[11px] font-bold text-slate-400">Sin rival</p>
            <p class="text-[10px] text-slate-500 mb-1.5">Retá al grupo</p>
            <div class="w-full ${slot.height} rounded-t-2xl bg-white/[0.03] border-t border-x border-dashed border-white/10 flex items-center justify-center">
              <span class="font-display text-lg font-black text-white/15">#${slot.rank}</span>
            </div>
          </div>
        `;
      }

      const isMe = slot.player.user_id === myId;
      const grad = isMe ? AVATAR_GRADIENTS[0] : AVATAR_GRADIENTS[slot.rank % AVATAR_GRADIENTS.length];
      return `
        <div class="flex flex-col items-center">
          <span class="text-lg mb-1">${slot.medal}</span>
          <div class="w-10 h-10 rounded-full bg-gradient-to-tr ${grad} text-sm font-black text-white flex items-center justify-center shadow-lg border-2 ${slot.border} mb-1.5">
            ${escapeHTML(slot.player.avatar_initial || getInitial(slot.player.player_name, 'J'))}
          </div>
          <p class="text-xs font-extrabold truncate max-w-[92px] ${isMe ? 'text-tg-primary' : 'text-white'}">
            ${escapeHTML(slot.player.player_name)}${slot.player.is_pro ? ' ⭐' : ''}
          </p>
          <p class="text-[11px] font-bold text-slate-400 mb-1.5 tabular-nums">${Number(slot.player.score || 0).toLocaleString('es-AR')} pts</p>
          <div class="w-full ${slot.height} rounded-t-2xl bg-gradient-to-t ${slot.pedestal} border-t border-x ${slot.border} flex items-center justify-center">
            <span class="font-display text-xl font-black text-white/30">#${slot.rank}</span>
          </div>
        </div>
      `;
    })
    .join('');

  $('full-ranking-list').innerHTML = leaderboard
    .map((p, idx) => {
      const isMe = p.user_id === myId;
      const grad = AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length];
      return `
        <div class="flex items-center justify-between px-3 py-2 rounded-xl ${
          isMe ? 'bg-tg-primary/15 border border-tg-primary/40' : 'bg-tg-bg/60'
        }">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="text-xs font-black text-slate-400 w-5">#${idx + 1}</span>
            <div class="w-6 h-6 rounded-full bg-gradient-to-tr ${grad} text-[11px] font-bold flex items-center justify-center shrink-0">
              ${escapeHTML(p.avatar_initial || getInitial(p.player_name, 'J'))}
            </div>
            <span class="text-xs font-bold truncate ${isMe ? 'text-tg-primary' : 'text-slate-200'}">
              ${escapeHTML(p.player_name)} ${isMe ? '(Tú)' : ''} ${p.is_pro ? '⭐' : ''}
            </span>
          </div>
          <span class="text-xs font-black text-white tabular-nums shrink-0">${Number(p.score || 0).toLocaleString('es-AR')} pts</span>
        </div>
      `;
    })
    .join('');

  $('stat-score').textContent = Number(stats.score || 0).toLocaleString('es-AR');
  $('stat-correct').textContent = `${stats.correctCount}/${stats.totalQuestions}`;
  $('stat-avg-time').textContent = `${Number(stats.avgTime || 0).toFixed(1)}s`;
  $('stat-streak').textContent = `🔥 ${stats.maxStreak || 0}`;
}

async function refreshCurrentRoomLeaderboard() {
  if (!state.room || state.room.mode === 'practice') return;
  soundEngine.play('click');
  try {
    const res = await api.getRoom(state.room.code, state.playerName);
    state.realLeaderboard = res.leaderboard || [];
    const myId = state.profile?.id;
    const rank = Math.max(1, state.realLeaderboard.findIndex((p) => p.user_id === myId) + 1);
    if (state.lastResult) state.lastResult.rank = rank;
    renderResultsScreen(state.room, state.realLeaderboard, state.lastResult);
    showToast('Ranking de sala actualizado', '🔄');
  } catch {
    showToast('No se pudo actualizar el ranking', '⚠️');
  }
}

function buildChallengeShareData() {
  const shareUrl = buildRoomShareUrl({
    roomCode: state.room.code,
    botUsername: state.config.botUsername,
    appShortName: state.config.appShortName,
  });

  const s = state.lastResult || { rank: 1, score: state.liveScore, correctCount: state.correctCount, totalQuestions: 10 };
  const text = [
    `⚡ TRIVIA ARENA IA — ¿Podés ganarme?`,
    `🎯 Tema: ${state.room.topic}`,
    `🏆 Hice ${Number(s.score).toLocaleString('es-AR')} pts (${s.correctCount}/${s.totalQuestions} aciertos)`,
    `🔑 Sala: ${state.room.code}`,
    `Entrá gratis y jugá las MISMAS preguntas para subir al podio 👇`,
  ].join('\n');

  return { shareUrl, text };
}

async function handleShareChallenge() {
  soundEngine.play('click');
  triggerHaptic('medium');
  const { shareUrl, text } = buildChallengeShareData();

  await copyToClipboard(`${text}\n${shareUrl}`);
  shareViaTelegram({ shareUrl, text });
  showToast('Reto listo para enviar a tu grupo de Telegram', '🚀');
}

async function handleCopyRoomLink() {
  soundEngine.play('click');
  triggerHaptic('light');
  const { shareUrl, text } = buildChallengeShareData();
  const copied = await copyToClipboard(`${text}\n${shareUrl}`);
  showToast(
    copied ? `Enlace y código ${state.room.code} copiados` : `Código de sala: ${state.room.code}`,
    '📋'
  );
}

function resetToHome() {
  clearRoundTimers();
  showScreen('home');
  // Refrescar liga semanal y perfil en segundo plano
  api
    .bootstrap(state.playerName, state.tgCtx?.chatInstance)
    .then((res) => {
      state.profile = res.profile;
      state.dailyInfo = res.daily;
      state.weeklyLeague = res.weeklyLeague || [];
      renderProfileUI();
      renderWeeklyLeague();
    })
    .catch(() => {});
}

// ============================================================================
// TIENDA: REWARDED ADS (ADSGRAM) + TELEGRAM STARS
// ============================================================================
function openShopModal() {
  soundEngine.play('click');
  triggerHaptic('light');
  renderShopCatalog();
  $('shop-modal').classList.remove('hidden');
}

function closeShopModal() {
  soundEngine.play('click');
  $('shop-modal').classList.add('hidden');
}

function renderShopCatalog() {
  const container = $('stars-catalog-list');
  const items = state.config.starsCatalog || [];
  if (items.length === 0) {
    container.innerHTML = `<p class="text-xs text-slate-400">Cargando catálogo de Telegram Stars...</p>`;
    return;
  }

  container.innerHTML = items
    .map((item) => {
      const isProCard = item.id === 'arena_pro_30d';
      return `
      <div class="p-3.5 rounded-2xl ${
        isProCard
          ? 'glass-featured border-amber-400/45'
          : 'glass-subtle'
      } flex items-center justify-between gap-3 relative overflow-hidden">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <p class="text-xs font-extrabold text-white">${escapeHTML(item.title)}</p>
            ${
              isProCard
                ? '<span class="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/40">PRO</span>'
                : ''
            }
          </div>
          <p class="text-[11px] text-slate-300/80 mt-0.5 leading-snug">${escapeHTML(item.description)}</p>
        </div>
        <button type="button" data-star-product="${escapeHTML(item.id)}"
          class="buy-star-btn shrink-0 px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500/25 to-orange-500/25 hover:from-amber-500/35 hover:to-orange-500/35 border border-amber-400/50 text-amber-300 text-xs font-black transition active:scale-95">
          ⭐ ${item.stars}
        </button>
      </div>
    `;
    })
    .join('');

  document.querySelectorAll('.buy-star-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleBuyWithStars(btn.dataset.starProduct));
  });
}

async function handleWatchRewardedAd(rewardType) {
  soundEngine.play('click');
  triggerHaptic('light');

  const adsgramBlockId = state.config.adsgramBlockId || import.meta.env.VITE_ADSGRAM_BLOCK_ID;

  try {
    if (adsgramBlockId && window.Adsgram) {
      const adController = window.Adsgram.init({ blockId: String(adsgramBlockId) });
      await adController.show();
    } else {
      // Simulación corta para probar el flujo completo antes de conectar Adsgram
      showToast('Mostrando anuncio de prueba (2s)...', '🎬');
      await new Promise((r) => setTimeout(r, 2000));
    }

    const res = await api.claimAdReward(rewardType);
    state.profile = res.profile;
    renderProfileUI();
    soundEngine.play('powerup');
    triggerHaptic('success');
    showToast(res.message || '¡Recompensa acreditada!', '🎁');
  } catch (err) {
    triggerHaptic('warning');
    const reason = err?.message || err?.description || 'Anuncio no disponible o cancelado';
    showToast(reason, '⚠️');
  }
}

async function handleBuyWithStars(productId) {
  soundEngine.play('click');
  triggerHaptic('medium');
  try {
    const res = await api.createStarsInvoice(productId);
    const status = await openStarsInvoice(res.invoiceUrl);
    if (status === 'paid') {
      soundEngine.play('finish');
      triggerHaptic('success');
      showToast('¡Pago confirmado con Telegram Stars!', '⭐');
      const boot = await api.bootstrap(state.playerName, state.tgCtx?.chatInstance);
      state.profile = boot.profile;
      renderProfileUI();
      closeShopModal();
    } else if (status === 'cancelled') {
      showToast('Compra cancelada', 'ℹ️');
    }
  } catch (err) {
    triggerHaptic('warning');
    showToast(err.message || 'Configura TELEGRAM_BOT_TOKEN para activar Stars', '⭐');
  }
}

window.addEventListener('DOMContentLoaded', bootstrapApp);
