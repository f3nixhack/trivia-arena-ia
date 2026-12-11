/**
 * Módulo #1 de F3nix Hub: ⚡ Trivia Arena IA (100% retrocompatible con ?startapp=room_XXXXXX).
 */
import { soundEngine } from '../../audio.js';
import { api } from '../../apiClient.js';
import { launchConfetti } from '../../confetti.js';
import { escapeHTML, getInitial, formatNum } from '../../core/utils.js';
import { attachDoubleRewardButton } from '../../core/monetize.js';
import {
  triggerHaptic,
  buildRoomShareUrl,
  shareViaTelegram,
  copyToClipboard,
} from '../../telegram.js';

const QUESTION_DURATION = 15.0;
const MAX_POWERUPS_PER_MATCH = 2;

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

const AVATAR_GRADIENTS = [
  'from-tg-primary to-tg-accent',
  'from-pink-500 to-rose-500',
  'from-amber-500 to-orange-500',
  'from-emerald-500 to-teal-500',
  'from-indigo-500 to-violet-500',
];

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

export function mountTriviaApp(container, ctx, { initialRoomCode = null } = {}) {
  const state = {
    screen: 'home',
    selectedMode: 'group',
    selectedDifficulty: 'normal',
    selectedCount: 10,
    room: null,
    realLeaderboard: [],
    practiceBots: [],
    currentIndex: 0,
    questionEndTime: 0,
    timeRemaining: QUESTION_DURATION,
    timerInterval: null,
    botTimeouts: [],
    loadingMsgTimer: null,
    hasAnsweredCurrent: false,
    nextRoundScheduled: false,
    liveScore: 0,
    correctCount: 0,
    currentStreak: 0,
    maxStreak: 0,
    answersLog: [],
    powerupsUsedThisMatch: 0,
    used5050OnCurrent: false,
    usedTimeOnCurrent: false,
    usedX2OnCurrent: false,
    lastResult: null,
    destroyed: false,
  };

  container.innerHTML = `
    <div id="trivia-root" class="flex-1 flex flex-col justify-between">
      <!-- PANTALLA 1: INICIO -->
      <section id="tr-screen-home" class="screen-enter flex-1 flex flex-col justify-between gap-3.5">
        <div class="space-y-3.5">
          <!-- Perfil rápido Trivia -->
          <div class="glass-card rounded-2xl p-3 space-y-2.5">
            <div class="flex items-center justify-between gap-2.5">
              <div class="flex items-center gap-2.5 min-w-0 flex-1">
                <div id="tr-avatar" class="w-9 h-9 rounded-full bg-gradient-to-tr from-tg-primary to-tg-accent text-sm font-black text-white flex items-center justify-center shrink-0 ring-2 ring-tg-primary/35">
                  J
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <input type="text" id="tr-player-name" maxlength="24" placeholder="Tu nombre..."
                      class="w-full bg-transparent border-b border-transparent focus:border-tg-primary/60 text-sm font-extrabold text-white placeholder-slate-500 outline-none py-0.5 transition" />
                  </div>
                  <p id="tr-level-text" class="text-[11px] font-semibold text-slate-400 leading-none mt-0.5">Nivel 1 · 0 XP</p>
                </div>
              </div>
              <button id="tr-powerups-pill" type="button"
                class="px-2.5 py-1.5 rounded-xl bg-tg-accent/15 hover:bg-tg-accent/25 border border-tg-accent/35 text-xs font-extrabold text-violet-300 transition active:scale-95 flex items-center gap-1 shrink-0">
                <span>✨</span>
                <span id="tr-powerups-total">5</span>
              </button>
            </div>
            <div class="grid grid-cols-2 gap-2 pt-0.5">
              <div class="rounded-xl bg-tg-bg/65 border border-white/5 px-3 py-2 flex items-center justify-between">
                <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Racha</span>
                <span id="tr-streak" class="text-xs font-extrabold text-amber-400 tabular-nums">🔥 0 días</span>
              </div>
              <div class="rounded-xl bg-tg-bg/65 border border-white/5 px-3 py-2 flex items-center justify-between">
                <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Trivias IA</span>
                <span id="tr-creations-left" class="text-xs font-extrabold text-tg-primary tabular-nums">3 / 3 hoy</span>
              </div>
            </div>
          </div>

          <!-- Reto Diario Global + Edición Ayer (Magazine Digital) -->
          <div class="grid grid-cols-2 gap-2">
            <button id="tr-daily-btn" type="button"
              class="glass-featured text-left rounded-2xl p-3 transition hover:brightness-110 active:scale-[0.985] flex flex-col justify-between gap-2">
              <div class="flex items-center justify-between">
                <span class="text-xl">🏆</span>
                <span id="tr-daily-badge" class="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">GRATIS</span>
              </div>
              <div>
                <p class="font-display text-xs font-extrabold text-white leading-tight">Reto Diario</p>
                <p class="text-[10px] text-slate-300/85 mt-0.5 leading-tight">10 preg. globales · Racha</p>
              </div>
            </button>

            <button id="tr-ayer-btn" type="button"
              class="glass-tabloid text-left rounded-2xl p-3 transition hover:brightness-110 active:scale-[0.985] flex flex-col justify-between gap-2">
              <div class="flex items-center justify-between">
                <span class="text-xl">📰</span>
                <span class="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-400/35">7 PREG.</span>
              </div>
              <div>
                <p class="font-display text-xs font-extrabold text-white leading-tight">Edición Ayer</p>
                <p class="text-[10px] text-orange-200/85 mt-0.5 leading-tight">Actualidad ⚽ 💻 🎬</p>
              </div>
            </button>
          </div>

          <!-- Estudio de Nueva Partida -->
          <div class="glass-card rounded-2xl p-3.5 space-y-3.5">
            <div class="bg-tg-bg/80 border border-white/5 rounded-xl p-1 grid grid-cols-2 gap-1">
              <button id="tr-mode-group" type="button" class="py-2 px-3 rounded-lg text-xs font-extrabold transition bg-gradient-to-r from-tg-primary to-sky-500 text-white shadow-md shadow-tg-primary/25 flex items-center justify-center gap-1.5">👥 Desafío Grupal</button>
              <button id="tr-mode-practice" type="button" class="py-2 px-3 rounded-lg text-xs font-bold transition text-slate-400 hover:text-white flex items-center justify-center gap-1.5">🤖 Práctica IA</button>
            </div>

            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <label for="tr-topic-input" class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tema de la arena</label>
                <button id="tr-random-btn" type="button" class="text-[11px] font-bold text-tg-primary hover:text-sky-300 transition flex items-center gap-1 active:scale-95">🎲 Sorprendeme</button>
              </div>
              <input type="text" id="tr-topic-input" maxlength="60" placeholder="Ej. Rock Argentino, Marvel, Fútbol 90s..."
                class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-tg-primary focus:ring-2 focus:ring-tg-primary/20 rounded-xl px-3.5 py-3 text-sm font-semibold text-white placeholder-slate-500 outline-none transition" />
              <div class="grid grid-cols-2 gap-1.5">
                <button type="button" data-topic="Fútbol Mundial" class="tr-topic-chip text-left px-3 py-2 rounded-xl bg-tg-bg/65 hover:bg-tg-card-hover border border-white/6 text-xs font-semibold text-slate-200 transition active:scale-95 flex items-center gap-2">⚽ Fútbol Mundial</button>
                <button type="button" data-topic="Cine de Ciencia Ficción" class="tr-topic-chip text-left px-3 py-2 rounded-xl bg-tg-bg/65 hover:bg-tg-card-hover border border-white/6 text-xs font-semibold text-slate-200 transition active:scale-95 flex items-center gap-2">🚀 Cine Sci-Fi</button>
                <button type="button" data-topic="Historia Universal" class="tr-topic-chip text-left px-3 py-2 rounded-xl bg-tg-bg/65 hover:bg-tg-card-hover border border-white/6 text-xs font-semibold text-slate-200 transition active:scale-95 flex items-center gap-2">🏛️ Historia</button>
                <button type="button" data-topic="Música y Rock" class="tr-topic-chip text-left px-3 py-2 rounded-xl bg-tg-bg/65 hover:bg-tg-card-hover border border-white/6 text-xs font-semibold text-slate-200 transition active:scale-95 flex items-center gap-2">🎸 Música y Rock</button>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <span class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Dificultad</span>
                <div class="grid grid-cols-3 gap-1 bg-tg-bg/80 p-1 rounded-xl border border-white/5">
                  <button type="button" data-difficulty="facil" class="tr-diff-btn py-1.5 rounded-lg text-[11px] font-bold text-slate-400">Fácil</button>
                  <button type="button" data-difficulty="normal" class="tr-diff-btn py-1.5 rounded-lg text-[11px] font-extrabold bg-tg-primary/20 text-tg-primary border border-tg-primary/30">Normal</button>
                  <button type="button" data-difficulty="experto" class="tr-diff-btn py-1.5 rounded-lg text-[11px] font-bold text-slate-400">Pro</button>
                </div>
              </div>
              <div>
                <span class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Preguntas</span>
                <div class="grid grid-cols-2 gap-1 bg-tg-bg/80 p-1 rounded-xl border border-white/5">
                  <button type="button" data-count="5" class="tr-count-btn py-1.5 rounded-lg text-[11px] font-bold text-slate-400">5</button>
                  <button type="button" data-count="10" class="tr-count-btn py-1.5 rounded-lg text-[11px] font-extrabold bg-tg-primary/20 text-tg-primary border border-tg-primary/30">10</button>
                </div>
              </div>
            </div>

            <div class="pt-0.5 space-y-1.5">
              <button id="tr-start-btn" type="button" class="btn-hero w-full py-3.5 px-5 rounded-xl text-white font-display font-extrabold text-[15px] tracking-tight transition active:scale-[0.98] flex items-center justify-center gap-2">
                ⚡ <span id="tr-start-text">Crear Sala con IA y Jugar</span>
              </button>
              <p id="tr-mode-helper" class="text-[11px] text-center text-slate-400">Crea una sala real con enlace directo para retar a tu grupo.</p>
            </div>
          </div>

          <!-- Unirse por código -->
          <div class="glass-subtle rounded-2xl p-2.5 flex items-center gap-2">
            <input type="text" id="tr-join-code" maxlength="14" placeholder="Código de sala (ej. A7K9P2)"
              class="flex-1 bg-transparent px-2 text-xs font-bold uppercase tracking-wider text-white placeholder-slate-500 outline-none" />
            <button id="tr-join-btn" type="button" class="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-tg-primary text-xs font-extrabold text-white transition active:scale-95 shrink-0">Entrar</button>
          </div>

          <!-- Liga Semanal -->
          <div id="tr-league-card" class="hidden glass-card rounded-2xl p-3.5 space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="font-display text-xs font-extrabold text-white">🏅 Liga Semanal del Grupo</span>
              <span class="text-[10px] font-semibold text-slate-400">Reinicia los lunes</span>
            </div>
            <div id="tr-league-list" class="space-y-1.5"></div>
          </div>
        </div>
      </section>

      <!-- PANTALLA 2: CARGA -->
      <section id="tr-screen-loading" class="hidden screen-enter flex-1 flex flex-col items-center justify-center text-center px-5 py-10">
        <div class="relative w-24 h-24 mb-6 flex items-center justify-center">
          <div class="absolute inset-0 rounded-full bg-tg-primary/15 blur-xl animate-pulse"></div>
          <div class="absolute inset-0 rounded-full border-2 border-white/10"></div>
          <div class="absolute inset-0 rounded-full border-2 border-t-tg-primary border-r-tg-accent border-b-transparent border-l-transparent animate-spin"></div>
          <img src="/icon.png" alt="Cargando" class="w-14 h-14 rounded-2xl object-cover shadow-2xl" />
        </div>
        <h2 class="font-display text-xl font-extrabold text-white mb-2">Armando tu Arena</h2>
        <p id="tr-loading-topic" class="text-xs font-extrabold text-tg-primary bg-tg-primary/15 border border-tg-primary/30 px-3.5 py-1.5 rounded-full mb-4">Tema</p>
        <p id="tr-loading-status" class="text-xs text-slate-400 max-w-xs leading-relaxed mb-5">Gemini está creando preguntas y datos curiosos...</p>
        <div class="w-48 h-1.5 rounded-full bg-white/10 overflow-hidden relative">
          <div class="loading-shimmer absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-tg-primary to-tg-accent"></div>
        </div>
      </section>

      <!-- PANTALLA 3: JUEGO -->
      <section id="tr-screen-game" class="hidden screen-enter flex-1 flex flex-col justify-between gap-2.5 py-1">
        <div class="glass-card rounded-2xl p-2.5">
          <div class="flex items-center justify-between px-1 mb-1.5 gap-2">
            <span id="tr-live-mode" class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">Sala real</span>
            <span id="tr-live-topic" class="text-[10px] font-bold text-tg-primary truncate max-w-[175px]">Tema</span>
          </div>
          <div id="tr-live-board" class="grid grid-cols-4 gap-1.5"></div>
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <span id="tr-q-counter" class="text-[11px] font-extrabold text-slate-200 glass-subtle px-2.5 py-1 rounded-lg tabular-nums">1/10</span>
              <span id="tr-streak-badge" class="hidden text-[11px] font-black px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-400/45 streak-glow">🔥 x1.2</span>
            </div>
            <div class="flex items-center gap-1.5">
              <span id="tr-x2-badge" class="hidden text-[10px] font-black px-2 py-0.5 rounded-md bg-violet-500/25 text-violet-300 border border-violet-400/50">⚡ x2</span>
              <span id="tr-timer-text" class="text-sm font-black text-tg-primary tabular-nums bg-tg-primary/15 border border-tg-primary/30 px-2.5 py-0.5 rounded-lg">15.0s</span>
            </div>
          </div>
          <div class="w-full h-2 bg-slate-900/90 rounded-full overflow-hidden border border-white/5">
            <div id="tr-timer-bar" class="h-full bg-gradient-to-r from-tg-primary to-tg-accent rounded-full transition-all duration-75 ease-linear" style="width:100%"></div>
          </div>
          <div id="tr-progress-dots" class="flex items-center gap-1"></div>
        </div>

        <div class="glass-card rounded-2xl px-4 py-5 my-auto flex flex-col items-center justify-center gap-2 min-h-[112px] relative overflow-hidden">
          <div class="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-tg-primary/50 to-transparent"></div>
          <span id="tr-q-section" class="hidden text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-400/35"></span>
          <p id="tr-q-text" class="font-display text-[17px] sm:text-lg font-extrabold text-white leading-snug text-center tracking-tight">Cargando...</p>
        </div>

        <div id="tr-options" class="space-y-2"></div>

        <div class="grid grid-cols-3 gap-2 pt-0.5">
          <button id="tr-pu-5050" type="button" class="py-2 px-2 rounded-xl glass-subtle hover:bg-tg-card-hover text-xs font-extrabold text-slate-200 flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-30 disabled:pointer-events-none">
            <span>🎯 50/50</span>
            <span id="tr-qty-5050" class="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-tg-primary/20 text-tg-primary leading-none">0</span>
          </button>
          <button id="tr-pu-time" type="button" class="py-2 px-2 rounded-xl glass-subtle hover:bg-tg-card-hover text-xs font-extrabold text-slate-200 flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-30 disabled:pointer-events-none">
            <span>⏱️ +5s</span>
            <span id="tr-qty-time" class="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 leading-none">0</span>
          </button>
          <button id="tr-pu-x2" type="button" class="py-2 px-2 rounded-xl glass-subtle hover:bg-tg-card-hover text-xs font-extrabold text-slate-200 flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-30 disabled:pointer-events-none">
            <span>⚡ x2</span>
            <span id="tr-qty-x2" class="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-violet-500/20 text-violet-300 leading-none">0</span>
          </button>
        </div>

        <div class="min-h-[48px] flex flex-col items-center justify-center text-center px-1">
          <p id="tr-feedback" class="text-xs font-bold text-slate-400">Respondé rápido para encadenar rachas</p>
          <p id="tr-fact" class="hidden screen-enter text-[11px] text-slate-200 mt-1.5 leading-snug glass-subtle border-tg-primary/30 rounded-xl px-3 py-2 w-full"></p>
        </div>
      </section>

      <!-- PANTALLA 4: RESULTADOS -->
      <section id="tr-screen-results" class="hidden screen-enter flex-1 flex flex-col justify-between gap-3.5 py-1">
        <div class="space-y-3.5">
          <div class="text-center">
            <span id="tr-res-badge" class="inline-block text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/35 mb-2">🏆 Partida Finalizada</span>
            <h2 id="tr-res-headline" class="font-display text-2xl font-extrabold text-white leading-tight">¡Gran partida!</h2>
            <p id="tr-res-topic" class="text-xs text-slate-400 mt-1"></p>
            <div class="mt-2 inline-flex items-center gap-2 text-[11px] font-bold glass-subtle rounded-full px-3.5 py-1 text-slate-300">
              <span>Sala <strong id="tr-res-code" class="text-tg-primary tracking-wider">------</strong></span>
              <span class="text-slate-600">•</span>
              <span id="tr-res-source">Gemini IA</span>
              <span id="tr-res-coins" class="hidden text-amber-300 font-black">• +0 ⚡</span>
            </div>
          </div>

          <div id="tr-podium" class="grid grid-cols-3 gap-2 items-end pt-3 pb-1 px-1"></div>

          <div class="glass-card rounded-2xl p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Ranking de la sala</span>
              <button id="tr-refresh-btn" type="button" class="text-[11px] font-bold text-tg-primary hover:text-sky-300">↻ Actualizar</button>
            </div>
            <div id="tr-full-list" class="space-y-1.5 max-h-40 overflow-y-auto thin-scroll"></div>
          </div>

          <div class="grid grid-cols-4 gap-1.5">
            <div class="glass-subtle rounded-2xl p-2.5 text-center">
              <p class="text-[10px] text-slate-400 font-semibold">Puntaje</p>
              <p id="tr-stat-score" class="font-display text-sm font-extrabold text-tg-primary mt-0.5 tabular-nums">0</p>
            </div>
            <div class="glass-subtle rounded-2xl p-2.5 text-center">
              <p class="text-[10px] text-slate-400 font-semibold">Aciertos</p>
              <p id="tr-stat-correct" class="font-display text-sm font-extrabold text-emerald-400 mt-0.5 tabular-nums">0/10</p>
            </div>
            <div class="glass-subtle rounded-2xl p-2.5 text-center">
              <p class="text-[10px] text-slate-400 font-semibold">Velocidad</p>
              <p id="tr-stat-time" class="font-display text-sm font-extrabold text-violet-400 mt-0.5 tabular-nums">0.0s</p>
            </div>
            <div class="glass-subtle rounded-2xl p-2.5 text-center">
              <p class="text-[10px] text-slate-400 font-semibold">Racha</p>
              <p id="tr-stat-streak" class="font-display text-sm font-extrabold text-amber-400 mt-0.5 tabular-nums">🔥 0</p>
            </div>
          </div>
        </div>

        <div class="space-y-2 pt-1">
          <button id="tr-double-ad-btn" type="button"
            class="hidden w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500/20 to-amber-500/20 hover:brightness-110 border border-emerald-400/45 text-emerald-200 font-display font-extrabold text-xs transition active:scale-[0.98]">
            🎬 Duplicar premio (+50 ⚡ extra)
          </button>
          <button id="tr-share-btn" type="button" class="btn-hero w-full py-3.5 px-4 rounded-xl text-white font-display font-extrabold text-sm transition active:scale-[0.98] flex items-center justify-center gap-2">
            🚀 Desafiar al grupo en Telegram
          </button>
          <div class="grid grid-cols-2 gap-2">
            <button id="tr-copy-btn" type="button" class="py-3 px-3 rounded-xl glass-subtle hover:bg-tg-card-hover text-slate-200 font-bold text-xs transition active:scale-[0.98]">📋 Copiar enlace</button>
            <button id="tr-again-btn" type="button" class="py-3 px-3 rounded-xl glass-subtle hover:bg-tg-card-hover text-slate-200 font-bold text-xs transition active:scale-[0.98]">🔄 Nueva partida</button>
          </div>
        </div>
      </section>
    </div>
  `;

  const q = (sel) => container.querySelector(sel);

  function showScreen(name) {
    state.screen = name;
    ['home', 'loading', 'game', 'results'].forEach((s) => {
      q(`#tr-screen-${s}`).classList.toggle('hidden', s !== name);
    });
  }

  function clearTimers() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    state.botTimeouts.forEach((t) => clearTimeout(t));
    state.botTimeouts = [];
    if (state.loadingMsgTimer) {
      clearInterval(state.loadingMsgTimer);
      state.loadingMsgTimer = null;
    }
  }

  function syncProfileUI() {
    const p = ctx.state.profile || {};
    const name = q('#tr-player-name').value.trim() || ctx.getPlayerName();
    if (!q('#tr-player-name').value.trim()) q('#tr-player-name').value = name;
    q('#tr-avatar').textContent = getInitial(name, 'J');
    q('#tr-level-text').textContent = p.isPro
      ? `⭐ F3nix PRO · Nivel ${p.level || 1} · ${formatNum(p.xp)} XP`
      : `Nivel ${p.level || 1} · ${formatNum(p.xp)} XP`;
    q('#tr-streak').textContent = `🔥 ${p.dailyStreak || 0} ${p.dailyStreak === 1 ? 'día' : 'días'}`;
    q('#tr-creations-left').textContent = p.isPro
      ? '∞ Ilimitadas'
      : `${p.dailyCreationsRemaining ?? 3} / ${p.dailyCreationsLimit ?? 3} hoy`;

    const totalPu =
      (p.powerups?.fiftyFifty || 0) + (p.powerups?.extraTime || 0) + (p.powerups?.doublePoints || 0);
    q('#tr-powerups-total').textContent = String(totalPu);

    if (ctx.state.dailyInfo?.alreadyPlayed) {
      q('#tr-daily-badge').textContent = 'JUGADO';
      q('#tr-daily-badge').className =
        'text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-tg-primary/20 text-tg-primary border border-tg-primary/35';
    }

    updatePowerupsUI();
    renderWeeklyLeague();
  }

  function renderWeeklyLeague() {
    const list = ctx.state.weeklyLeague || [];
    const card = q('#tr-league-card');
    if (!list.length) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    const myId = ctx.state.profile?.id;
    q('#tr-league-list').innerHTML = list
      .slice(0, 5)
      .map((entry, idx) => {
        const medal = idx === 0 ? '👑' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
        const isMe = entry.userId === myId;
        return `
          <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl ${isMe ? 'bg-tg-primary/15 border border-tg-primary/40' : 'bg-tg-bg/70'}">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-xs font-black w-5 text-center">${medal}</span>
              <span class="text-xs font-bold truncate ${isMe ? 'text-tg-primary' : 'text-slate-200'}">${escapeHTML(entry.playerName)} ${entry.isPro ? '⭐' : ''}</span>
            </div>
            <span class="text-xs font-black text-white tabular-nums shrink-0">${formatNum(entry.totalScore)} pts</span>
          </div>
        `;
      })
      .join('');
  }

  function updatePowerupsUI() {
    const pu = ctx.state.profile?.powerups || { fiftyFifty: 0, extraTime: 0, doublePoints: 0 };
    q('#tr-qty-5050').textContent = pu.fiftyFifty;
    q('#tr-qty-time').textContent = pu.extraTime;
    q('#tr-qty-x2').textContent = pu.doublePoints;
    const locked = state.hasAnsweredCurrent || state.powerupsUsedThisMatch >= MAX_POWERUPS_PER_MATCH;
    q('#tr-pu-5050').disabled = locked || state.used5050OnCurrent;
    q('#tr-pu-time').disabled = locked || state.usedTimeOnCurrent;
    q('#tr-pu-x2').disabled = locked || state.usedX2OnCurrent;
  }

  function showLoading(topicLabel, msgs) {
    clearTimers();
    q('#tr-loading-topic').textContent = `Tema: ${topicLabel}`;
    q('#tr-loading-status').textContent = msgs[0];
    showScreen('loading');
    let i = 0;
    state.loadingMsgTimer = setInterval(() => {
      i = (i + 1) % msgs.length;
      q('#tr-loading-status').textContent = msgs[i];
    }, 1500);
  }

  function getName() {
    const val = q('#tr-player-name').value.trim() || ctx.getPlayerName();
    ctx.setPlayerName(val);
    return val;
  }

  async function handleCreate() {
    const topic = q('#tr-topic-input').value.trim();
    if (topic.length < 2) {
      triggerHaptic('warning');
      ctx.showToast('Escribí un tema o elegí una sugerencia rápida', '✍️');
      q('#tr-topic-input').focus();
      return;
    }
    soundEngine.play('click');
    triggerHaptic('medium');
    const playerName = getName();
    showLoading(topic, [
      'Consultando a Gemini IA para crear preguntas únicas...',
      'Generando datos curiosos para cada respuesta...',
      'Preparando tu sala compartible para el grupo...',
    ]);
    try {
      const res = await api.createRoom({
        topic,
        difficulty: state.selectedDifficulty,
        questionCount: state.selectedCount,
        mode: state.selectedMode,
        playerName,
        chatInstance: ctx.state.tgCtx?.chatInstance,
      });
      if (state.destroyed) return;
      ctx.updateProfile(res.profile);
      if (res.room.source === 'cache') ctx.showToast('¡Trivia cargada al instante desde caché!', '⚡');
      startMatch(res.room, res.leaderboard || []);
    } catch (err) {
      if (state.destroyed) return;
      clearTimers();
      triggerHaptic('error');
      if (err.code === 'DAILY_LIMIT_REACHED') {
        ctx.showToast('Límite diario alcanzado · Mirá un anuncio corto o activá PRO', '🎬');
        showScreen('home');
        ctx.openShop();
        return;
      }
      ctx.showToast(err.message || 'Error generando la trivia.', '⚠️');
      showScreen('home');
    }
  }

  async function handleDaily() {
    soundEngine.play('click');
    triggerHaptic('medium');
    const playerName = getName();
    showLoading('Reto Diario Global', ['Cargando el desafío global de hoy...', 'Sincronizando ranking...']);
    try {
      const res = await api.getDailyChallenge(playerName);
      if (state.destroyed) return;
      ctx.updateProfile(res.profile);
      if (res.myPreviousScore) {
        state.room = res.room;
        state.realLeaderboard = res.leaderboard || [];
        showPreviousResults(res.room, res.myPreviousScore, state.realLeaderboard);
        ctx.showToast('Ya jugaste el Reto Diario de hoy · Mirá el podio', '🏆');
        return;
      }
      startMatch(res.room, res.leaderboard || []);
    } catch (err) {
      clearTimers();
      ctx.showToast(err.message, '⚠️');
      showScreen('home');
    }
  }

  async function handleAyer() {
    soundEngine.play('click');
    triggerHaptic('medium');
    const playerName = getName();
    showLoading('Edición Ayer', ['Leyendo titulares de Deportes, Tech y Cultura...', 'Armando 7 preguntas rápidas de actualidad...']);
    try {
      const res = await api.getEdicionAyer(playerName);
      if (state.destroyed) return;
      ctx.updateProfile(res.profile);
      if (res.myPreviousScore) {
        state.room = res.room;
        state.realLeaderboard = res.leaderboard || [];
        showPreviousResults(res.room, res.myPreviousScore, state.realLeaderboard);
        ctx.showToast('Ya jugaste Edición Ayer hoy · Mirá el podio', '📰');
        return;
      }
      startMatch(res.room, res.leaderboard || []);
    } catch (err) {
      clearTimers();
      ctx.showToast(err.message, '⚠️');
      showScreen('home');
    }
  }

  async function joinRoom(code, fromDeepLink = false) {
    const clean = String(code || '').trim().toUpperCase();
    if (clean.length < 4) {
      ctx.showToast('Ingresá un código de sala válido', '🔑');
      return;
    }
    showLoading(`Sala ${clean}`, ['Buscando la sala de tu grupo...', 'Cargando preguntas y podio real...']);
    try {
      const res = await api.getRoom(clean, getName());
      if (state.destroyed) return;
      ctx.updateProfile(res.profile);
      if (res.myPreviousScore) {
        state.room = res.room;
        state.realLeaderboard = res.leaderboard || [];
        showPreviousResults(res.room, res.myPreviousScore, state.realLeaderboard);
        return;
      }
      if (fromDeepLink) ctx.showToast(`¡Desafío recibido: ${res.room.topic}!`, '🔥');
      startMatch(res.room, res.leaderboard || []);
    } catch (err) {
      clearTimers();
      ctx.showToast(err.message, '⚠️');
      showScreen('home');
    }
  }

  function startMatch(room, leaderboard) {
    clearTimers();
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

    state.practiceBots =
      room.mode === 'practice'
        ? [
            { id: 'bot_1', name: 'Sofía IA', initial: 'S', bg: AVATAR_GRADIENTS[1], score: 0, answered: false, correct: null, accuracy: 0.78, minDelay: 2.2, maxDelay: 7.2 },
            { id: 'bot_2', name: 'Lucas IA', initial: 'L', bg: AVATAR_GRADIENTS[2], score: 0, answered: false, correct: null, accuracy: 0.65, minDelay: 3.4, maxDelay: 10.0 },
            { id: 'bot_3', name: 'Valen IA', initial: 'V', bg: AVATAR_GRADIENTS[3], score: 0, answered: false, correct: null, accuracy: 0.55, minDelay: 4.5, maxDelay: 12.2 },
          ]
        : [];

    q('#tr-live-topic').textContent = room.topic;
    q('#tr-live-mode').innerHTML =
      room.mode === 'practice'
        ? '<span class="w-1.5 h-1.5 rounded-full bg-tg-accent"></span> Práctica vs IA'
        : room.isDaily
          ? '<span class="w-1.5 h-1.5 rounded-full bg-tg-warning animate-pulse"></span> Reto Diario'
          : `<span class="w-1.5 h-1.5 rounded-full bg-tg-success animate-pulse"></span> Sala ${escapeHTML(room.code)}`;

    showScreen('game');
    loadQuestion(0);
  }

  function renderLiveBoard() {
    const myId = ctx.state.profile?.id || 'me';
    const myName = getName();
    let entries = [
      {
        id: myId,
        name: myName,
        initial: getInitial(myName, 'T'),
        bg: AVATAR_GRADIENTS[0],
        score: state.liveScore,
        isUser: true,
        answered: state.hasAnsweredCurrent,
        correct: state.answersLog[state.currentIndex]
          ? state.answersLog[state.currentIndex].selectedIndex === state.room.questions[state.currentIndex]?.correctIndex
          : null,
      },
    ];
    if (state.room.mode === 'practice') {
      entries = entries.concat(state.practiceBots.map((b) => ({ ...b, isUser: false })));
    } else {
      entries = entries.concat(
        state.realLeaderboard
          .filter((r) => r.user_id !== myId)
          .slice(0, 3)
          .map((r, i) => ({
            id: r.user_id,
            name: r.player_name,
            initial: r.avatar_initial || getInitial(r.player_name, 'J'),
            bg: AVATAR_GRADIENTS[(i + 1) % AVATAR_GRADIENTS.length],
            score: Number(r.score || 0),
            isUser: false,
          }))
      );
    }
    entries.sort((a, b) => b.score - a.score);

    const html = entries.slice(0, 4).map((p, idx) => {
      let dot = '<span class="w-2 h-2 rounded-full bg-tg-primary/60"></span>';
      if (p.isUser || state.room.mode === 'practice') {
        dot = p.answered
          ? p.correct
            ? '<span class="w-2 h-2 rounded-full bg-tg-success"></span>'
            : '<span class="w-2 h-2 rounded-full bg-tg-danger"></span>'
          : '<span class="w-2 h-2 rounded-full bg-slate-600 animate-pulse"></span>';
      }
      return `
        <div class="rounded-xl border ${p.isUser ? 'border-tg-primary bg-tg-primary/10' : 'border-tg-border/80 bg-tg-bg/70'} p-1.5 flex flex-col items-center text-center">
          <div class="w-full flex items-center justify-between text-[9px] font-extrabold text-slate-400 px-0.5 mb-0.5">
            <span>#${idx + 1}</span>${dot}
          </div>
          <div class="w-6 h-6 rounded-full bg-gradient-to-tr ${p.bg} text-[11px] font-black text-white flex items-center justify-center shadow">${escapeHTML(p.initial)}</div>
          <p class="text-[10px] font-bold truncate w-full mt-1 ${p.isUser ? 'text-tg-primary' : 'text-slate-200'}">${escapeHTML(p.name)}</p>
          <p class="text-[11px] font-black text-white tabular-nums">${formatNum(p.score)}</p>
        </div>
      `;
    });

    while (html.length < 4) {
      html.push(`
        <div class="rounded-xl border border-dashed border-tg-border/60 bg-tg-bg/40 p-1.5 flex flex-col items-center justify-center text-center opacity-70">
          <span class="text-sm mb-0.5">👥</span>
          <p class="text-[9px] font-semibold text-slate-400 leading-tight">Espacio<br/>del grupo</p>
        </div>
      `);
    }
    q('#tr-live-board').innerHTML = html.join('');
  }

  function renderDots() {
    q('#tr-progress-dots').innerHTML = state.room.questions
      .map((qq, idx) => {
        const log = state.answersLog[idx];
        let cls = 'bg-white/10';
        if (log) {
          cls = log.selectedIndex === qq.correctIndex ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.55)]' : 'bg-rose-500/85';
        } else if (idx === state.currentIndex) {
          cls = 'bg-tg-primary shadow-[0_0_8px_rgba(42,171,238,0.75)] animate-pulse';
        }
        return `<div class="h-1 flex-1 rounded-full transition-all duration-300 ${cls}"></div>`;
      })
      .join('');
  }

  function updateStreakUI() {
    const b = q('#tr-streak-badge');
    if (state.currentStreak >= 2) {
      b.textContent = `🔥 ${state.currentStreak} · x${getStreakMultiplier(state.currentStreak).toFixed(1)}`;
      b.classList.remove('hidden');
    } else {
      b.classList.add('hidden');
    }
  }

  function updateTimerUI(rem) {
    const pct = Math.min(100, (rem / QUESTION_DURATION) * 100);
    const bar = q('#tr-timer-bar');
    const txt = q('#tr-timer-text');
    bar.style.width = `${pct}%`;
    txt.textContent = `${rem.toFixed(1)}s`;
    if (rem <= 4) {
      bar.className = 'h-full bg-tg-danger rounded-full transition-all duration-75 ease-linear';
      txt.className = 'text-sm font-black text-tg-danger tabular-nums bg-tg-danger/15 border border-tg-danger/35 px-2.5 py-0.5 rounded-lg animate-pulse';
    } else if (rem <= 8) {
      bar.className = 'h-full bg-tg-warning rounded-full transition-all duration-75 ease-linear';
      txt.className = 'text-sm font-black text-tg-warning tabular-nums bg-tg-warning/15 border border-tg-warning/35 px-2.5 py-0.5 rounded-lg';
    } else {
      bar.className = 'h-full bg-gradient-to-r from-tg-primary to-tg-accent rounded-full transition-all duration-75 ease-linear';
      txt.className = 'text-sm font-black text-tg-primary tabular-nums bg-tg-primary/15 border border-tg-primary/30 px-2.5 py-0.5 rounded-lg';
    }
  }

  function loadQuestion(index) {
    clearTimers();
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
    q('#tr-q-counter').textContent = `${index + 1}/${state.room.questions.length}`;
    const secPill = q('#tr-q-section');
    if (qData.section) {
      secPill.textContent = qData.section;
      secPill.classList.remove('hidden');
    } else {
      secPill.classList.add('hidden');
    }
    q('#tr-q-text').textContent = qData.question;
    q('#tr-x2-badge').classList.add('hidden');
    q('#tr-feedback').textContent = 'Respondé rápido · Hasta 2 comodines por partida';
    q('#tr-feedback').className = 'text-xs font-bold text-slate-400';
    q('#tr-fact').classList.add('hidden');

    updateStreakUI();
    updatePowerupsUI();
    renderLiveBoard();
    renderDots();

    const letters = ['A', 'B', 'C', 'D'];
    q('#tr-options').innerHTML = qData.options
      .map(
        (opt, i) => `
      <button type="button" id="tr-opt-${i}" data-index="${i}"
        class="tr-opt-btn w-full text-left p-3.5 rounded-2xl glass-subtle hover:bg-tg-card-hover hover:border-tg-primary/45 active:scale-[0.985] transition-all flex items-center gap-3 group">
        <span id="tr-badge-${i}" class="w-8 h-8 rounded-xl bg-tg-bg/90 border border-white/10 text-xs font-extrabold text-slate-300 flex items-center justify-center shrink-0">${letters[i]}</span>
        <span class="text-sm font-semibold text-slate-100 leading-snug">${escapeHTML(opt)}</span>
      </button>
    `
      )
      .join('');

    container.querySelectorAll('.tr-opt-btn').forEach((btn) => {
      btn.addEventListener('click', () => handleAnswer(Number(btn.dataset.index)));
    });

    if (state.room.mode === 'practice') {
      state.practiceBots.forEach((bot) => {
        const delay = bot.minDelay + Math.random() * (bot.maxDelay - bot.minDelay);
        const tid = setTimeout(() => {
          if (state.destroyed || bot.answered) return;
          bot.answered = true;
          bot.correct = Math.random() < bot.accuracy;
          if (bot.correct) bot.score += calculateQuestionPoints(Math.max(0, QUESTION_DURATION - delay), 1, false);
          renderLiveBoard();
        }, delay * 1000);
        state.botTimeouts.push(tid);
      });
    }

    state.questionEndTime = performance.now() + QUESTION_DURATION * 1000;
    let lastWhole = QUESTION_DURATION;
    updateTimerUI(QUESTION_DURATION);

    state.timerInterval = setInterval(() => {
      if (state.destroyed) return clearTimers();
      const rem = Math.max(0, (state.questionEndTime - performance.now()) / 1000);
      state.timeRemaining = rem;
      updateTimerUI(rem);
      const w = Math.ceil(rem);
      if (!state.hasAnsweredCurrent && w <= 4 && w > 0 && w !== lastWhole) {
        lastWhole = w;
        soundEngine.play('tick');
      }
      if (rem <= 0) handleTimeUp();
    }, 50);
  }

  function activatePowerup(type) {
    if (state.hasAnsweredCurrent) return;
    if (state.powerupsUsedThisMatch >= MAX_POWERUPS_PER_MATCH) {
      ctx.showToast('Máximo 2 comodines por partida', '⚖️');
      return;
    }
    const qty = ctx.state.profile?.powerups?.[type] || 0;
    if (qty <= 0) {
      ctx.showToast('Sin comodines · Ganá gratis en la Tienda', '🎬');
      return;
    }
    const qData = state.room.questions[state.currentIndex];
    if (type === 'fiftyFifty') {
      if (state.used5050OnCurrent) return;
      state.used5050OnCurrent = true;
      [0, 1, 2, 3]
        .filter((i) => i !== qData.correctIndex)
        .sort(() => Math.random() - 0.5)
        .slice(0, 2)
        .forEach((idx) => {
          const btn = q(`#tr-opt-${idx}`);
          if (btn) {
            btn.disabled = true;
            btn.classList.add('opacity-20', 'line-through', 'pointer-events-none');
          }
        });
      ctx.showToast('50/50 activado', '🎯');
    } else if (type === 'extraTime') {
      if (state.usedTimeOnCurrent) return;
      state.usedTimeOnCurrent = true;
      state.questionEndTime += 5000;
      state.timeRemaining += 5.0;
      updateTimerUI(state.timeRemaining);
      ctx.showToast('+5 segundos agregados', '⏱️');
    } else if (type === 'doublePoints') {
      if (state.usedX2OnCurrent) return;
      state.usedX2OnCurrent = true;
      q('#tr-x2-badge').classList.remove('hidden');
      ctx.showToast('Doble puntaje x2 activo', '⚡');
    }
    state.powerupsUsedThisMatch += 1;
    ctx.state.profile.powerups[type] = Math.max(0, qty - 1);
    soundEngine.play('powerup');
    triggerHaptic('medium');
    updatePowerupsUI();
    api.usePowerup(type).then((r) => r.profile && ctx.updateProfile(r.profile)).catch(() => {});
  }

  function handleAnswer(selectedIndex) {
    if (state.hasAnsweredCurrent) return;
    state.hasAnsweredCurrent = true;
    clearInterval(state.timerInterval);
    state.timerInterval = null;

    const qData = state.room.questions[state.currentIndex];
    const isCorrect = selectedIndex === qData.correctIndex;
    const maxDur = QUESTION_DURATION + (state.usedTimeOnCurrent ? 5 : 0);
    const timeTaken = Math.max(0.2, maxDur - state.timeRemaining);

    state.answersLog[state.currentIndex] = {
      questionIndex: state.currentIndex,
      selectedIndex,
      timeRemaining: Number(state.timeRemaining.toFixed(2)),
      timeTaken: Number(timeTaken.toFixed(2)),
      usedX2: state.usedX2OnCurrent,
    };

    for (let i = 0; i < 4; i++) {
      const btn = q(`#tr-opt-${i}`);
      const badge = q(`#tr-badge-${i}`);
      btn.disabled = true;
      if (i === qData.correctIndex) {
        btn.className = 'w-full text-left p-3.5 rounded-2xl bg-tg-success/20 border-2 border-tg-success flex items-center gap-3 anim-pop';
        badge.className = 'w-8 h-8 rounded-xl bg-tg-success text-xs font-black text-white flex items-center justify-center shrink-0';
      } else if (i === selectedIndex && !isCorrect) {
        btn.className = 'w-full text-left p-3.5 rounded-2xl bg-tg-danger/20 border-2 border-tg-danger flex items-center gap-3 anim-shake';
        badge.className = 'w-8 h-8 rounded-xl bg-tg-danger text-xs font-black text-white flex items-center justify-center shrink-0';
      } else {
        btn.className = 'w-full text-left p-3.5 rounded-2xl bg-tg-card/40 border border-tg-border/40 opacity-40 flex items-center gap-3';
      }
    }

    if (isCorrect) {
      state.correctCount += 1;
      state.currentStreak += 1;
      if (state.currentStreak > state.maxStreak) state.maxStreak = state.currentStreak;
      const earned = calculateQuestionPoints(state.timeRemaining, state.currentStreak, state.usedX2OnCurrent);
      state.liveScore += earned;
      soundEngine.play('correct', state.currentStreak);
      triggerHaptic('success');
      q('#tr-feedback').textContent = `¡Correcto! +${formatNum(earned)} pts`;
      q('#tr-feedback').className = 'text-xs font-extrabold text-tg-success';
    } else {
      state.currentStreak = 0;
      soundEngine.play('wrong');
      triggerHaptic('error');
      q('#tr-feedback').textContent = '¡Incorrecto! Se cortó la racha';
      q('#tr-feedback').className = 'text-xs font-extrabold text-tg-danger';
    }

    if (qData.fact) {
      q('#tr-fact').textContent = `💡 ${qData.fact}`;
      q('#tr-fact').classList.remove('hidden');
    }

    updateStreakUI();
    updatePowerupsUI();
    renderLiveBoard();
    renderDots();
    scheduleNext(1950);
  }

  function handleTimeUp() {
    if (state.hasAnsweredCurrent) return;
    state.hasAnsweredCurrent = true;
    clearInterval(state.timerInterval);
    state.timerInterval = null;
    state.currentStreak = 0;
    const qData = state.room.questions[state.currentIndex];
    state.answersLog[state.currentIndex] = {
      questionIndex: state.currentIndex,
      selectedIndex: -1,
      timeRemaining: 0,
      timeTaken: QUESTION_DURATION,
      usedX2: false,
    };
    for (let i = 0; i < 4; i++) {
      const btn = q(`#tr-opt-${i}`);
      btn.disabled = true;
      btn.className =
        i === qData.correctIndex
          ? 'w-full text-left p-3.5 rounded-2xl bg-tg-success/20 border-2 border-tg-success flex items-center gap-3'
          : 'w-full text-left p-3.5 rounded-2xl bg-tg-card/40 border border-tg-border/40 opacity-40 flex items-center gap-3';
    }
    soundEngine.play('wrong');
    triggerHaptic('warning');
    q('#tr-feedback').textContent = '⏰ ¡Se acabó el tiempo!';
    q('#tr-feedback').className = 'text-xs font-extrabold text-tg-warning';
    if (qData.fact) {
      q('#tr-fact').textContent = `💡 ${qData.fact}`;
      q('#tr-fact').classList.remove('hidden');
    }
    updateStreakUI();
    updatePowerupsUI();
    renderDots();
    scheduleNext(1950);
  }

  function scheduleNext(ms) {
    if (state.nextRoundScheduled) return;
    state.nextRoundScheduled = true;
    setTimeout(() => {
      if (state.destroyed) return;
      clearTimers();
      state.nextRoundScheduled = false;
      if (state.currentIndex + 1 < state.room.questions.length) {
        loadQuestion(state.currentIndex + 1);
      } else {
        finishMatch();
      }
    }, ms);
  }

  async function finishMatch() {
    clearTimers();
    soundEngine.play('finish');
    triggerHaptic('success');

    const avgLocal = state.answersLog.length
      ? state.answersLog.reduce((a, b) => a + (b.timeTaken || 0), 0) / state.answersLog.length
      : 0;
    const myId = ctx.state.profile?.id || 'me';
    const myName = getName();
    let leaderboard = [];
    let rank = 1;
    let score = state.liveScore;
    let correctCount = state.correctCount;
    let avgTime = avgLocal;
    let maxStreak = state.maxStreak;
    let coinsEarned = 0;

    if (state.room.mode === 'practice') {
      leaderboard = [
        { user_id: myId, player_name: myName, avatar_initial: getInitial(myName, 'J'), score, is_pro: Boolean(ctx.state.profile?.isPro) },
        ...state.practiceBots.map((b) => ({ user_id: b.id, player_name: b.name, avatar_initial: b.initial, score: b.score })),
      ].sort((a, b) => b.score - a.score);
      rank = leaderboard.findIndex((p) => p.user_id === myId) + 1;
    } else {
      try {
        const res = await api.submitScore(state.room.code, {
          playerName: myName,
          chatInstance: ctx.state.tgCtx?.chatInstance,
          answers: state.answersLog,
        });
        if (state.destroyed) return;
        ctx.updateProfile(res.profile);
        leaderboard = res.leaderboard || [];
        rank = res.userRank || 1;
        score = res.verified?.score ?? score;
        correctCount = res.verified?.correctCount ?? correctCount;
        avgTime = res.verified?.avgTime ?? avgTime;
        maxStreak = res.verified?.maxStreak ?? maxStreak;
        coinsEarned = res.coinsEarned || 0;
        if (state.room.isDaily && ctx.state.dailyInfo) ctx.state.dailyInfo.alreadyPlayed = true;
      } catch {
        leaderboard = [{ user_id: myId, player_name: myName, avatar_initial: getInitial(myName, 'J'), score }];
      }
    }

    state.realLeaderboard = leaderboard;
    state.lastResult = { rank, score, correctCount, totalQuestions: state.room.questions.length, avgTime, maxStreak, coinsEarned };
    renderResults(state.room, leaderboard, state.lastResult);
    showScreen('results');
    if (rank === 1 || correctCount / Math.max(1, state.room.questions.length) >= 0.6) launchConfetti();
  }

  function showPreviousResults(room, prev, leaderboard) {
    const myId = ctx.state.profile?.id;
    const rank = Math.max(1, leaderboard.findIndex((p) => p.user_id === myId) + 1);
    state.lastResult = {
      rank,
      score: Number(prev.score || 0),
      correctCount: Number(prev.correct_count || 0),
      totalQuestions: Number(prev.total_questions || room.questions.length),
      avgTime: Number(prev.avg_time || 0),
      maxStreak: Number(prev.max_streak || 0),
      coinsEarned: 0,
    };
    renderResults(room, leaderboard, state.lastResult);
    showScreen('results');
  }

  function renderResults(room, leaderboard, s) {
    const myId = ctx.state.profile?.id || 'me';
    const myName = getName();
    q('#tr-res-badge').textContent = s.rank === 1 ? (leaderboard.length === 1 ? '🎯 ¡Puntaje Marcado!' : '👑 ¡Campeón!') : `🏅 Puesto #${s.rank}`;
    q('#tr-res-headline').textContent = s.rank === 1 ? `¡Arrasaste, ${myName}!` : `¡Gran partida, ${myName}!`;
    q('#tr-res-topic').textContent = `Tema: ${room.topic}`;
    q('#tr-res-code').textContent = room.code;
    q('#tr-res-source').textContent = room.source === 'demo' ? 'Banco Demo' : room.source === 'cache' ? 'Caché IA' : 'Gemini IA';
    const coinsEl = q('#tr-res-coins');
    if (s.coinsEarned > 0) {
      coinsEl.textContent = `• +${s.coinsEarned} ⚡`;
      coinsEl.classList.remove('hidden');
    } else {
      coinsEl.classList.add('hidden');
    }

    const slots = [
      { player: leaderboard[1] || null, rank: 2, height: 'h-20', medal: '🥈', border: 'border-slate-300/45', ped: 'from-slate-800/80 to-slate-700/40' },
      { player: leaderboard[0] || null, rank: 1, height: 'h-28', medal: '👑', border: 'border-amber-400/80', ped: 'from-amber-500/20 via-slate-800/80 to-amber-500/10' },
      { player: leaderboard[2] || null, rank: 3, height: 'h-16', medal: '🥉', border: 'border-amber-700/60', ped: 'from-amber-950/60 to-slate-800/50' },
    ];

    q('#tr-podium').innerHTML = slots
      .map((slot) => {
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
            <p class="text-xs font-extrabold truncate max-w-[92px] ${isMe ? 'text-tg-primary' : 'text-white'}">${escapeHTML(slot.player.player_name)}</p>
            <p class="text-[11px] font-bold text-slate-400 mb-1.5 tabular-nums">${formatNum(slot.player.score)} pts</p>
            <div class="w-full ${slot.height} rounded-t-2xl bg-gradient-to-t ${slot.ped} border-t border-x ${slot.border} flex items-center justify-center">
              <span class="font-display text-xl font-black text-white/30">#${slot.rank}</span>
            </div>
          </div>
        `;
      })
      .join('');

    q('#tr-full-list').innerHTML = leaderboard
      .map((p, idx) => {
        const isMe = p.user_id === myId;
        return `
          <div class="flex items-center justify-between px-3 py-2 rounded-xl ${isMe ? 'bg-tg-primary/15 border border-tg-primary/40' : 'bg-tg-bg/60'}">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="text-xs font-black text-slate-400 w-5">#${idx + 1}</span>
              <span class="text-xs font-bold truncate ${isMe ? 'text-tg-primary' : 'text-slate-200'}">${escapeHTML(p.player_name)} ${isMe ? '(Tú)' : ''}</span>
            </div>
            <span class="text-xs font-black text-white tabular-nums shrink-0">${formatNum(p.score)} pts</span>
          </div>
        `;
      })
      .join('');

    q('#tr-stat-score').textContent = formatNum(s.score);
    q('#tr-stat-correct').textContent = `${s.correctCount}/${s.totalQuestions}`;
    q('#tr-stat-time').textContent = `${Number(s.avgTime || 0).toFixed(1)}s`;
    q('#tr-stat-streak').textContent = `🔥 ${s.maxStreak || 0}`;

    attachDoubleRewardButton(q('#tr-double-ad-btn'), ctx, {
      baseCoins: Math.max(30, s.coinsEarned || 40),
    });
  }

  function buildShare() {
    const shareUrl = buildRoomShareUrl({
      roomCode: state.room.code,
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
    });
    const s = state.lastResult || { score: state.liveScore, correctCount: state.correctCount, totalQuestions: 10 };
    const text = `⚡ TRIVIA ARENA IA (F3nix Hub)\n🎯 Tema: ${state.room.topic}\n🏆 Hice ${formatNum(s.score)} pts (${s.correctCount}/${s.totalQuestions})\n🔑 Sala: ${state.room.code}\n¿Podés ganarme? Entrá gratis 👇`;
    return { shareUrl, text };
  }

  // Enlazar eventos
  q('#tr-powerups-pill').addEventListener('click', ctx.openShop);
  q('#tr-daily-btn').addEventListener('click', handleDaily);
  q('#tr-ayer-btn').addEventListener('click', handleAyer);
  q('#tr-start-btn').addEventListener('click', handleCreate);
  q('#tr-join-btn').addEventListener('click', () => joinRoom(q('#tr-join-code').value));

  q('#tr-mode-group').addEventListener('click', () => {
    soundEngine.play('click');
    state.selectedMode = 'group';
    q('#tr-mode-group').className = 'py-2 px-3 rounded-lg text-xs font-extrabold transition bg-gradient-to-r from-tg-primary to-sky-500 text-white shadow-md shadow-tg-primary/25 flex items-center justify-center gap-1.5';
    q('#tr-mode-practice').className = 'py-2 px-3 rounded-lg text-xs font-bold transition text-slate-400 hover:text-white flex items-center justify-center gap-1.5';
    q('#tr-start-text').textContent = 'Crear Sala con IA y Jugar';
    q('#tr-mode-helper').textContent = 'Crea una sala real con enlace directo para retar a tu grupo.';
  });

  q('#tr-mode-practice').addEventListener('click', () => {
    soundEngine.play('click');
    state.selectedMode = 'practice';
    q('#tr-mode-practice').className = 'py-2 px-3 rounded-lg text-xs font-extrabold transition bg-gradient-to-r from-tg-accent to-indigo-500 text-white shadow-md shadow-tg-accent/25 flex items-center justify-center gap-1.5';
    q('#tr-mode-group').className = 'py-2 px-3 rounded-lg text-xs font-bold transition text-slate-400 hover:text-white flex items-center justify-center gap-1.5';
    q('#tr-start-text').textContent = 'Jugar Práctica vs IA';
    q('#tr-mode-helper').textContent = 'Entrená contra 3 bots IA con dificultad progresiva.';
  });

  q('#tr-random-btn').addEventListener('click', () => {
    soundEngine.play('click');
    const cur = q('#tr-topic-input').value.trim();
    const pool = RANDOM_TOPICS.filter((t) => t !== cur);
    q('#tr-topic-input').value = pool[Math.floor(Math.random() * pool.length)];
  });

  q('#tr-player-name').addEventListener('input', () => {
    q('#tr-avatar').textContent = getInitial(q('#tr-player-name').value || ctx.getPlayerName(), 'J');
  });

  container.querySelectorAll('.tr-topic-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      q('#tr-topic-input').value = btn.dataset.topic;
    });
  });

  container.querySelectorAll('.tr-diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      state.selectedDifficulty = btn.dataset.difficulty;
      container.querySelectorAll('.tr-diff-btn').forEach((b) => {
        b.className = b.dataset.difficulty === state.selectedDifficulty
          ? 'tr-diff-btn py-1.5 rounded-lg text-[11px] font-extrabold bg-tg-primary/20 text-tg-primary border border-tg-primary/30'
          : 'tr-diff-btn py-1.5 rounded-lg text-[11px] font-bold text-slate-400';
      });
    });
  });

  container.querySelectorAll('.tr-count-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      state.selectedCount = Number(btn.dataset.count) === 5 ? 5 : 10;
      container.querySelectorAll('.tr-count-btn').forEach((b) => {
        b.className = Number(b.dataset.count) === state.selectedCount
          ? 'tr-count-btn py-1.5 rounded-lg text-[11px] font-extrabold bg-tg-primary/20 text-tg-primary border border-tg-primary/30'
          : 'tr-count-btn py-1.5 rounded-lg text-[11px] font-bold text-slate-400';
      });
    });
  });

  q('#tr-pu-5050').addEventListener('click', () => activatePowerup('fiftyFifty'));
  q('#tr-pu-time').addEventListener('click', () => activatePowerup('extraTime'));
  q('#tr-pu-x2').addEventListener('click', () => activatePowerup('doublePoints'));

  q('#tr-share-btn').addEventListener('click', async () => {
    soundEngine.play('click');
    const { shareUrl, text } = buildShare();
    await copyToClipboard(`${text}\n${shareUrl}`);
    shareViaTelegram({ shareUrl, text });
    ctx.showToast('Reto listo para enviar a tu grupo', '🚀');
  });

  q('#tr-copy-btn').addEventListener('click', async () => {
    soundEngine.play('click');
    const { shareUrl, text } = buildShare();
    await copyToClipboard(`${text}\n${shareUrl}`);
    ctx.showToast(`Enlace de sala ${state.room.code} copiado`, '📋');
  });

  q('#tr-again-btn').addEventListener('click', () => {
    soundEngine.play('click');
    clearTimers();
    showScreen('home');
    ctx.refreshBootstrap().then(syncProfileUI).catch(() => {});
  });

  q('#tr-refresh-btn').addEventListener('click', async () => {
    if (!state.room || state.room.mode === 'practice') return;
    soundEngine.play('click');
    try {
      const res = await api.getRoom(state.room.code, getName());
      state.realLeaderboard = res.leaderboard || [];
      renderResults(state.room, state.realLeaderboard, state.lastResult);
      ctx.showToast('Ranking actualizado', '🔄');
    } catch {}
  });

  syncProfileUI();
  if (initialRoomCode === '__AYER__') {
    handleAyer();
  } else if (initialRoomCode) {
    joinRoom(initialRoomCode, true);
  }

  return {
    handleBack() {
      if (state.screen !== 'home') {
        clearTimers();
        showScreen('home');
        return true;
      }
      return false;
    },
    onProfileUpdated() {
      syncProfileUI();
    },
    unmount() {
      state.destroyed = true;
      clearTimers();
    },
  };
}
