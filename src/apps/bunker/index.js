/**
 * Módulo #7 de F3nix Hub: 🛰️ Búnker IA ("Centro de Inteligencia Diario").
 * Une Noticias inteligentes + Audio/Clickbait, Ciberseguridad local (EXIF, AES-256, QR, Anti-Phishing),
 * Arena de 3 minijuegos y Comunidad con Rangos y Muro de Reportes Verificados ($0 servidor).
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { triggerHaptic } from '../../telegram.js';
import { renderHoyTab } from './hoyTab.js';
import { renderEscudoTab } from './escudoTab.js';
import { renderArenaTab } from './arenaTab.js';
import { renderComunidadTab } from './comunidadTab.js';

const VALID_TABS = ['hoy', 'escudo', 'arena', 'comunidad'];

const TAB_ITEMS = [
  { id: 'hoy', icon: '📰', label: 'Hoy' },
  { id: 'escudo', icon: '🛡️', label: 'Escudo' },
  { id: 'arena', icon: '🎮', label: 'Arena' },
  { id: 'comunidad', icon: '📣', label: 'Red' },
];

export function mountBunkerApp(container, ctx, { initialTab = null } = {}) {
  let activeTab = VALID_TABS.includes(initialTab) ? initialTab : 'hoy';
  let tabOptions = {};
  let activeTabCleanup = null;
  let unmounted = false;

  const bunkerState = {
    loading: true,
    error: null,
    editionKey: '',
    dateKey: '',
    source: 'demo',
    data: null,
    reportsWall: [],
    hunterBoard: [],
    quizCompleted: false,
  };

  function runCleanup() {
    if (typeof activeTabCleanup === 'function') {
      try {
        activeTabCleanup();
      } catch {}
    }
    activeTabCleanup = null;
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch {}
  }

  function buildShell() {
    container.innerHTML = `
      <div class="screen-enter flex-1 flex flex-col gap-3">
        <!-- Barra de Comando Búnker IA + Navegación 4 Pestañas -->
        <div class="glass-bunker rounded-2xl p-2.5 space-y-2.5">
          <div class="flex items-center justify-between gap-2 px-1">
            <div class="flex items-center gap-2 min-w-0">
              <div class="w-8 h-8 rounded-xl bg-teal-500/20 border border-teal-400/40 flex items-center justify-center text-base shrink-0">
                🛰️
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <h2 class="font-display text-sm font-extrabold text-white leading-none">Búnker IA</h2>
                  <span id="bunker-live-pill" class="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
                    HOY
                  </span>
                </div>
                <p id="bunker-date-sub" class="text-[10px] text-teal-200/75 truncate mt-0.5">
                  Centro de Inteligencia Diario
                </p>
              </div>
            </div>
            <button id="bunker-rank-pill" type="button"
              class="px-2.5 py-1 rounded-xl bg-tg-bg/75 border border-teal-400/30 text-[10px] font-extrabold text-teal-200 hover:bg-tg-card-hover transition shrink-0">
              🎖️ Agente
            </button>
          </div>

          <div class="grid grid-cols-4 gap-1 bg-tg-bg/70 p-1 rounded-xl border border-white/6">
            ${TAB_ITEMS.map(
              (t) => `
              <button type="button" data-bunker-tab="${t.id}"
                class="bunker-tab-btn py-1.5 px-1 rounded-lg text-[11px] font-extrabold transition flex items-center justify-center gap-1">
                <span>${t.icon}</span>
                <span class="truncate">${t.label}</span>
              </button>
            `
            ).join('')}
          </div>
        </div>

        <!-- Contenido de la Pestaña Activa -->
        <div id="bunker-tab-stage" class="flex-1 flex flex-col gap-3"></div>
      </div>
    `;

    container.querySelectorAll('.bunker-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        triggerHaptic('selection');
        switchTab(btn.dataset.bunkerTab);
      });
    });

    container.querySelector('#bunker-rank-pill').addEventListener('click', () => {
      soundEngine.play('click');
      switchTab('comunidad');
    });
  }

  function getRankLabel(xp = 0) {
    if (xp >= 6000) return '👑 Comandante';
    if (xp >= 3500) return '🛡️ Centinela';
    if (xp >= 1500) return '🕵️ Agente';
    if (xp >= 500) return '📡 Analista';
    return '🧭 Curioso';
  }

  function syncHeaderBadges() {
    const rankBtn = container.querySelector('#bunker-rank-pill');
    if (rankBtn) {
      rankBtn.textContent = getRankLabel(ctx.state.profile?.xp || 0);
    }
    const sub = container.querySelector('#bunker-date-sub');
    if (sub && bunkerState.dateKey) {
      const srcTag = bunkerState.source === 'rss+ai' ? 'RSS + Gemini' : bunkerState.source === 'ai' ? 'Gemini IA' : 'Edición diaria';
      sub.textContent = `${bunkerState.dateKey} · ${srcTag}`;
    }

    container.querySelectorAll('.bunker-tab-btn').forEach((btn) => {
      const isActive = btn.dataset.bunkerTab === activeTab;
      btn.className = isActive
        ? 'bunker-tab-btn py-1.5 px-1 rounded-lg text-[11px] font-extrabold transition flex items-center justify-center gap-1 bg-gradient-to-r from-emerald-500/25 to-cyan-500/25 text-teal-200 border border-teal-400/45 shadow-sm'
        : 'bunker-tab-btn py-1.5 px-1 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1 text-slate-400 hover:text-white border border-transparent';
    });
  }

  const bunkerCtx = {
    state: bunkerState,
    hubCtx: ctx,
    switchTab: (tab, opts = {}) => switchTab(tab, opts),
    setReportsWall: (wall) => {
      bunkerState.reportsWall = Array.isArray(wall) ? wall : bunkerState.reportsWall;
    },
    setHunterBoard: (board) => {
      bunkerState.hunterBoard = Array.isArray(board) ? board : bunkerState.hunterBoard;
    },
  };

  function renderActiveTab() {
    if (unmounted) return;
    runCleanup();
    syncHeaderBadges();

    const stage = container.querySelector('#bunker-tab-stage');
    if (!stage) return;

    if (bunkerState.loading && activeTab !== 'escudo') {
      stage.innerHTML = `
        <div class="glass-card rounded-2xl p-6 text-center space-y-3">
          <div class="w-10 h-10 mx-auto rounded-full border-2 border-teal-400/25 border-t-teal-400 animate-spin"></div>
          <div>
            <p class="font-display text-sm font-extrabold text-white">Sincronizando Búnker IA...</p>
            <p class="text-[11px] text-slate-400 mt-0.5">Preparando noticias del día, palabra secreta y alertas</p>
          </div>
        </div>
      `;
      return;
    }

    if (bunkerState.error && !bunkerState.data && activeTab !== 'escudo') {
      stage.innerHTML = `
        <div class="glass-card rounded-2xl p-5 text-center space-y-3">
          <p class="text-2xl">📡</p>
          <p class="text-xs text-slate-300">${bunkerState.error}</p>
          <button id="bunker-retry-btn" type="button" class="btn-hero-bunker px-4 py-2.5 rounded-xl text-xs font-extrabold text-white">
            Reintentar conexión
          </button>
        </div>
      `;
      stage.querySelector('#bunker-retry-btn')?.addEventListener('click', loadToday);
      return;
    }

    if (activeTab === 'hoy') {
      activeTabCleanup = renderHoyTab(stage, bunkerCtx, tabOptions);
    } else if (activeTab === 'escudo') {
      activeTabCleanup = renderEscudoTab(stage, bunkerCtx, tabOptions);
    } else if (activeTab === 'arena') {
      activeTabCleanup = renderArenaTab(stage, bunkerCtx, tabOptions);
    } else {
      activeTabCleanup = renderComunidadTab(stage, bunkerCtx, tabOptions);
    }
    tabOptions = {};
  }

  function switchTab(tab, opts = {}) {
    if (!VALID_TABS.includes(tab)) return;
    activeTab = tab;
    tabOptions = opts || {};
    renderActiveTab();
  }

  async function loadToday() {
    bunkerState.loading = true;
    bunkerState.error = null;
    if (activeTab !== 'escudo') renderActiveTab();
    try {
      const res = await api.getBunkerToday();
      if (unmounted) return;
      bunkerState.loading = false;
      bunkerState.editionKey = res.editionKey || '';
      bunkerState.dateKey = res.dateKey || '';
      bunkerState.source = res.source || 'demo';
      bunkerState.data = res.data || null;
      bunkerState.reportsWall = res.reportsWall || [];
      bunkerState.hunterBoard = res.hunterBoard || [];
      if (res.profile) ctx.updateProfile(res.profile);
      syncHeaderBadges();
      if (activeTab !== 'escudo') {
        renderActiveTab();
      }
    } catch (err) {
      if (unmounted) return;
      bunkerState.loading = false;
      bunkerState.error = err.message || 'No se pudo cargar la edición diaria de Búnker IA.';
      renderActiveTab();
    }
  }

  buildShell();
  syncHeaderBadges();
  if (activeTab === 'escudo') {
    renderActiveTab();
  }
  loadToday();

  return {
    onProfileUpdated() {
      syncHeaderBadges();
    },
    unmount() {
      unmounted = true;
      runCleanup();
    },
  };
}
