/**
 * Módulo #14 de F3nix Hub: 🏎️ OUTRUN CYBER 86 (Pseudo-3D con cámara trasera real a 60fps).
 * - Motor de proyección por segmentos 3D: curvas reales, subidas/bajadas con oclusión de lomas, horizonte parallax y sol retro.
 * - 4 Climas dinámicos por tramo: Atardecer Miami, Autopista Nocturna, Tormenta Neón y Cañón Vaporwave.
 * - Faroles, palmeras y pórticos neón + rivales con perspectiva trasera, combos "Finito" (Near-Miss), Nitro y Garaje.
 * - Monetización: Garaje con Coins/PRO + 🎬 Reparación Express (+20s / Revivir) + 🎬 x2 Coins (Adsgram / PRO).
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { radioEngine } from '../../core/radioEngine.js';
import { launchConfetti } from '../../confetti.js';
import { escapeHTML, formatNum } from '../../core/utils.js';
import {
  attachDoubleRewardButton,
  renderProBannerHtml,
  bindShopTriggers,
  showQuickCoinsPrompt,
  renderLeaderboardScopeToggleHtml,
} from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const W = 360;
const H = 480;
const SEG_LEN = 200;
const RUMBLE_LEN = 3;
const ROAD_W = 1050;
const CAM_HEIGHT = 1000;
const CAM_DEPTH = 0.84;
const DRAW_DIST = 95;
const TOTAL_SEGS = 480;
const TRACK_LEN = TOTAL_SEGS * SEG_LEN;

const BIOMES = [
  {
    name: '🌅 Atardecer Miami',
    skyTop: '#1E103C',
    skyBot: '#F97316',
    sunTop: '#FDE047',
    sunBot: '#EC4899',
    mountain: '#3B0764',
    grassA: '#133C36',
    grassB: '#0E2E29',
    roadA: '#1E1B2E',
    roadB: '#181526',
    rumbleA: '#F43F5E',
    rumbleB: '#F8FAFC',
    lane: 'rgba(253, 224, 71, 0.78)',
    prop: 'palm',
    rain: false,
  },
  {
    name: '🌃 Autopista Nocturna',
    skyTop: '#030614',
    skyBot: '#1E1B4B',
    sunTop: '#38BDF8',
    sunBot: '#6366F1',
    mountain: '#0F172A',
    grassA: '#09111E',
    grassB: '#0D1729',
    roadA: '#111827',
    roadB: '#0D1320',
    rumbleA: '#22D3EE',
    rumbleB: '#1E293B',
    lane: 'rgba(56, 189, 248, 0.75)',
    prop: 'lamp',
    rain: false,
  },
  {
    name: '⛈️ Tormenta Neón',
    skyTop: '#020617',
    skyBot: '#0F172A',
    sunTop: '#A855F7',
    sunBot: '#EC4899',
    mountain: '#1E1B4B',
    grassA: '#08121B',
    grassB: '#0B1A26',
    roadA: '#0F172A',
    roadB: '#162033',
    rumbleA: '#EC4899',
    rumbleB: '#22D3EE',
    lane: 'rgba(244, 114, 182, 0.82)',
    prop: 'arch',
    rain: true,
  },
  {
    name: '🏜️ Cañón Vaporwave',
    skyTop: '#2E1065',
    skyBot: '#EC4899',
    sunTop: '#FEF08A',
    sunBot: '#F97316',
    mountain: '#581C87',
    grassA: '#431407',
    grassB: '#361108',
    roadA: '#1F162B',
    roadB: '#191124',
    rumbleA: '#FACC15',
    rumbleB: '#9333EA',
    lane: 'rgba(254, 240, 138, 0.78)',
    prop: 'cactus',
    rain: false,
  },
];

const DEFAULT_CARS = [
  { id: 'testa86', name: 'Testa 86', tag: 'Clásico', priceCoins: 0, proFree: true, body: '#EF4444', trim: '#FACC15', glass: '#38BDF8', topSpeed: 330, handling: 1.0, nitroRate: 1.0 },
  { id: 'miami_white', name: 'Miami 87', tag: '+12% Giro', priceCoins: 150, proFree: true, body: '#F8FAFC', trim: '#EC4899', glass: '#22D3EE', topSpeed: 342, handling: 1.14, nitroRate: 1.05 },
  { id: 'cyber_cyan', name: 'DeLorean 86', tag: '+25% Nitro', priceCoins: 300, proFree: true, body: '#94A3B8', trim: '#22D3EE', glass: '#0EA5E9', topSpeed: 350, handling: 1.1, nitroRate: 1.25 },
  { id: 'night_purple', name: 'Diablo Synth', tag: '375 km/h', priceCoins: 450, proFree: true, body: '#9333EA', trim: '#F472B6', glass: '#FACC15', topSpeed: 375, handling: 1.15, nitroRate: 1.15 },
  { id: 'fenix_outrun', name: 'Fénix 86 PRO', tag: 'PRO · 390', priceCoins: 900, proFree: true, body: '#F97316', trim: '#FDE047', glass: '#38BDF8', topSpeed: 390, handling: 1.22, nitroRate: 1.3 },
];

const TRAFFIC_COLORS = [
  { body: '#38BDF8', trim: '#BAE6FD', type: 'coupe' },
  { body: '#FACC15', trim: '#FEF9C3', type: 'sport' },
  { body: '#EC4899', trim: '#FBCFE8', type: 'coupe' },
  { body: '#34D399', trim: '#A7F3D0', type: 'van' },
  { body: '#E2E8F0', trim: '#94A3B8', type: 'sedan' },
];

function hashDay(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildDailySegments(dayKey) {
  const rng = mulberry32(hashDay(`F3NIX_OUTRUN_${dayKey}`));
  const segs = [];

  // Armamos curvas suaves y colinas sinusoidales (enter/hold/exit)
  const curvePlan = [];
  let cursor = 0;
  while (cursor < TOTAL_SEGS) {
    const straightLen = 14 + Math.floor(rng() * 18);
    const enterLen = 12 + Math.floor(rng() * 10);
    const holdLen = 18 + Math.floor(rng() * 24);
    const exitLen = 12 + Math.floor(rng() * 10);
    const c = (rng() < 0.5 ? -1 : 1) * (1.8 + rng() * 2.8);
    const hDelta = (rng() < 0.5 ? -1 : 1) * (1200 + rng() * 2200);
    curvePlan.push({ start: cursor, straightLen, enterLen, holdLen, exitLen, curve: c, hill: hDelta });
    cursor += straightLen + enterLen + holdLen + exitLen;
  }

  let curY = 0;
  let planIdx = 0;
  for (let i = 0; i < TOTAL_SEGS; i += 1) {
    const p = curvePlan[planIdx] || curvePlan[curvePlan.length - 1];
    const rel = i - p.start;
    let curve = 0;
    let dy = 0;
    if (rel >= p.straightLen) {
      const r2 = rel - p.straightLen;
      if (r2 < p.enterLen) {
        const t = r2 / p.enterLen;
        curve = p.curve * (t * t);
        dy = (p.hill / (p.enterLen + p.holdLen + p.exitLen)) * Math.sin(t * Math.PI * 0.5);
      } else if (r2 < p.enterLen + p.holdLen) {
        curve = p.curve;
        dy = p.hill / (p.enterLen + p.holdLen + p.exitLen);
      } else if (r2 < p.enterLen + p.holdLen + p.exitLen) {
        const t = (r2 - p.enterLen - p.holdLen) / p.exitLen;
        curve = p.curve * (1 - t * t);
        dy = (p.hill / (p.enterLen + p.holdLen + p.exitLen)) * Math.cos(t * Math.PI * 0.5);
      } else if (planIdx < curvePlan.length - 1) {
        planIdx += 1;
      }
    }
    curY += dy;

    const biomeIdx = Math.floor(i / 120) % BIOMES.length;
    const isDark = Math.floor(i / RUMBLE_LEN) % 2 === 1;
    let leftProp = null;
    let rightProp = null;
    let hasArch = false;

    if (i % 120 === 0 && i > 0) {
      hasArch = true;
    } else if (i % 6 === 0) {
      leftProp = rng() < 0.72 ? BIOMES[biomeIdx].prop : 'billboard';
      rightProp = BIOMES[biomeIdx].prop;
    }

    segs.push({
      index: i,
      z: i * SEG_LEN,
      y: curY,
      curve,
      biomeIdx,
      isDark,
      leftProp,
      rightProp,
      hasArch,
      checkpoint: i % 120 === 0 && i > 0,
    });
  }
  return segs;
}

export function mountOutrunApp(container, ctx) {
  let dayKey = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  let segments = buildDailySegments(dayKey);
  let cars = DEFAULT_CARS;
  let leaderboard = [];
  let groupLeaderboard = [];
  let hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
  let lbScope = 'global';
  let myBestScore = 0;

  let phase = 'ready'; // ready | playing | paused | gameover
  let rafId = null;
  let lastTs = 0;
  let unmounted = false;

  // Input
  let holdLeft = false;
  let holdRight = false;
  let holdNitro = false;
  let dragAnchorX = null;
  let dragSteer = 0;

  // Estado 2.5D de la carretera y el auto
  let positionZ = 0;
  let playerX = 0; // -1.25 .. +1.25 (dentro pista -0.95 .. +0.95)
  let speed = 0; // unidades mundo/seg
  let nitro = 60;
  let nitroActive = false;
  let skyOffset = 0;
  let timeLeft = 48;
  let score = 0;
  let distanceKm = 0;
  let checkpoints = 0;
  let combo = 1;
  let comboTimer = 0;
  let nearMisses = 0;
  let invulnTimer = 0;
  let shakeTimer = 0;
  let camRoll = 0;
  let usedRevive = false;
  let overReason = '⏱️ ¡SIN TIEMPO!';
  let currentBiomeIdx = 0;

  let traffic = [];
  let floatTexts = [];
  const rainDrops = Array.from({ length: 42 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    len: 12 + Math.random() * 14,
  }));

  function activeCar() {
    const id = ctx.state.profile?.outrunCar || 'testa86';
    return cars.find((c) => c.id === id) || cars[0];
  }

  function spawnTraffic() {
    traffic = [];
    for (let i = 0; i < 24; i += 1) {
      const segIdx = (14 + i * 19) % TOTAL_SEGS;
      const laneChoices = [-0.62, 0, 0.62];
      const pal = TRAFFIC_COLORS[i % TRAFFIC_COLORS.length];
      traffic.push({
        z: segIdx * SEG_LEN,
        offset: laneChoices[i % laneChoices.length],
        targetOffset: laneChoices[i % laneChoices.length],
        speed: 4200 + (i % 4) * 950,
        pal,
        blinkCd: 2 + Math.random() * 4,
        passedFlag: false,
      });
    }
  }

  container.innerHTML = `
    <div id="or-root" class="screen-enter flex-1 flex flex-col gap-2">
      <!-- Telemetría Retro 2.5D -->
      <div class="glass-outrun rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span id="or-biome-hud" class="text-[10px] font-black uppercase tracking-wider text-pink-200 truncate">
              🌅 Atardecer Miami
            </span>
            <span id="or-combo-hud" class="hidden px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 text-[10px] font-black">×2</span>
          </div>
          <div class="flex items-center gap-2 mt-0.5 text-xs font-extrabold text-white tabular-nums">
            <span>⏱️ <strong id="or-time-hud" class="text-amber-300">48s</strong></span>
            <span class="text-slate-500">·</span>
            <span id="or-score-hud" class="text-cyan-300">0 pts</span>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <div class="text-right">
            <p class="font-display text-lg font-black text-white leading-none tabular-nums">
              <span id="or-speed-hud">0</span> <span class="text-[10px] font-bold text-pink-300">KM/H</span>
            </p>
            <p class="text-[9px] font-bold text-slate-400 mt-0.5">Récord: <span id="or-best-hud">0</span></p>
          </div>
          <button id="or-pause-btn" type="button" aria-label="Pausar"
            class="hidden w-8 h-8 rounded-xl glass-subtle text-white text-xs font-black flex items-center justify-center active:scale-90 transition">
            ⏸
          </button>
        </div>
      </div>

      <!-- Barra Nitro 86 -->
      <div class="glass-subtle rounded-xl px-3 py-1.5 flex items-center gap-2.5">
        <span class="text-[10px] font-black text-cyan-300 shrink-0">🔥 NITRO</span>
        <div class="flex-1 h-1.5 rounded-full bg-tg-bg overflow-hidden">
          <div id="or-nitro-bar" class="h-full rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-cyan-400 transition-all duration-100" style="width:60%"></div>
        </div>
        <span id="or-dist-hud" class="text-[10px] font-black text-slate-300 tabular-nums shrink-0">0.0 km</span>
      </div>

      <!-- Canvas Pseudo-3D 60fps -->
      <div class="flex-1 flex items-center justify-center min-h-0">
      <div class="w-full relative rounded-2xl overflow-hidden border border-pink-400/45 shadow-2xl bg-[#10061A] select-none touch-none">
        <canvas id="or-canvas" class="w-full block aspect-[3/4]"></canvas>

        <!-- Overlay Inicio -->
        <div id="or-overlay-ready" class="absolute inset-0 bg-black/62 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center space-y-3">
          <span class="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-pink-500/25 text-pink-200 border border-pink-400/45">
            🏎️ PSEUDO-3D · CÁMARA TRASERA
          </span>
          <h2 class="font-display text-2xl font-black text-white leading-none">OUTRUN CYBER 86</h2>
          <p class="text-xs text-slate-200 max-w-[265px] leading-snug">
            Curvas reales, subidas y bajadas 2.5D con inclinación de cámara. Pasá <strong>finito</strong> junto a rivales para multiplicar puntaje y cargar <strong>🔥 NITRO</strong> antes del Checkpoint.
          </p>
          <button id="or-start-btn" type="button"
            class="btn-hero-outrun px-7 py-3.5 rounded-2xl text-white font-display font-black text-sm shadow-xl active:scale-95 transition">
            🌅 SALIR A LA RUTA
          </button>
        </div>

        <!-- Overlay Pausa -->
        <div id="or-overlay-pause" class="hidden absolute inset-0 bg-black/78 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center space-y-3 z-20">
          <p class="text-2xl">⏸️</p>
          <h3 class="font-display text-xl font-black text-white">RUTA EN PAUSA</h3>
          <div class="grid grid-cols-2 gap-2 w-full max-w-[240px]">
            <button id="or-resume-btn" type="button"
              class="btn-hero-outrun py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              ▶ Seguir
            </button>
            <button id="or-restart-pause-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle text-white font-bold text-xs active:scale-95 transition">
              🔄 Reiniciar
            </button>
          </div>
        </div>

        <!-- Overlay Game Over -->
        <div id="or-overlay-over" class="hidden absolute inset-0 bg-black/82 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-2.5 z-20">
          <span id="or-over-reason" class="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/25 text-rose-200 border border-rose-400/45">
            ⏱️ ¡FIN DEL TRAMO!
          </span>
          <div>
            <p id="or-over-score" class="font-display text-3xl font-black text-white tabular-nums leading-none">0</p>
            <p id="or-over-meta" class="text-[11px] text-pink-200 font-bold mt-1">0.0 km · guardando...</p>
          </div>

          <button id="or-revive-btn" type="button"
            class="w-full max-w-[275px] py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-400 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
            🎬 Reparación Express (+22s + Full Nitro)
          </button>

          <button id="or-double-btn" type="button"
            class="hidden w-full max-w-[275px] py-2.5 px-3 rounded-xl bg-amber-400/20 border border-amber-400/50 text-amber-200 font-display font-extrabold text-xs active:scale-95 transition">
          </button>

          <div class="grid grid-cols-2 gap-2 w-full max-w-[275px]">
            <button id="or-retry-btn" type="button"
              class="btn-hero-outrun py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              🔄 Correr otra vez
            </button>
            <button id="or-share-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle hover:bg-tg-card-hover text-white font-bold text-xs active:scale-95 transition">
              📣 Retar grupo
            </button>
          </div>
        </div>
      </div>
      </div>

      <!-- Volante Táctil Anclado Abajo -->
      <div class="game-controls-dock grid grid-cols-3 gap-2 select-none touch-none pt-1">
        <button id="or-btn-left" type="button" aria-label="Doblar izquierda"
          class="py-5 rounded-2xl glass-card active:bg-pink-500/30 active:border-pink-400 text-2xl font-black text-white transition">
          ◀
        </button>
        <button id="or-btn-nitro" type="button" aria-label="Activar Nitro"
          class="py-5 rounded-2xl bg-gradient-to-r from-pink-500/25 to-cyan-500/25 border border-pink-400/50 active:scale-95 text-sm font-black text-cyan-100 transition">
          🔥 NITRO
        </button>
        <button id="or-btn-right" type="button" aria-label="Doblar derecha"
          class="py-5 rounded-2xl glass-card active:bg-pink-500/30 active:border-pink-400 text-2xl font-black text-white transition">
          ▶
        </button>
      </div>

      <div class="game-lobby-extras space-y-2.5">
      <!-- Garaje Synthwave 86 -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between">
          <h3 class="font-display text-xs font-extrabold text-white">🏎️ Garaje OutRun 86</h3>
          <span class="text-[10px] text-amber-300 font-bold">Coins o F3nix PRO</span>
        </div>
        <div id="or-garage-grid" class="grid grid-cols-5 gap-1"></div>
      </div>

      <!-- Ranking Diario Global / Grupo -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-xs font-extrabold text-white">🏆 Top OutRun Hoy</h3>
            <span id="or-day-label" class="text-[9px] text-slate-400 font-bold">${dayKey}</span>
          </div>
          <div id="or-lb-scope"></div>
        </div>
        <div id="or-board-list" class="space-y-1"></div>
      </div>

      ${
        !ctx.state.profile?.isPro
          ? renderProBannerHtml({
              headline: 'Fénix 86 PRO (390 km/h) · Sin anuncios',
              perk: 'Todos los bólidos desbloqueados y cero anuncios en las 21 apps.',
            })
          : ''
      }
      </div>
    </div>
  `;

  bindShopTriggers(container, ctx);

  const q = (s) => container.querySelector(s);
  const canvas = q('#or-canvas');
  const c2d = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  c2d.scale(dpr, dpr);

  function addFloat(text, color = '#FDE047') {
    floatTexts.push({ x: W / 2, y: H * 0.42, text, color, life: 1.0, maxLife: 1.0 });
  }

  function resetRun() {
    positionZ = 0;
    playerX = 0;
    speed = 1800;
    nitro = 60;
    nitroActive = false;
    skyOffset = 0;
    timeLeft = 48;
    score = 0;
    distanceKm = 0;
    checkpoints = 0;
    combo = 1;
    comboTimer = 0;
    nearMisses = 0;
    invulnTimer = 0;
    shakeTimer = 0;
    camRoll = 0;
    usedRevive = false;
    currentBiomeIdx = 0;
    floatTexts = [];
    spawnTraffic();
    q('#or-biome-hud').textContent = BIOMES[0].name;
    q('#or-combo-hud').classList.add('hidden');
  }

  function startRun() {
    soundEngine.unlock();
    soundEngine.play('go');
    triggerHaptic('medium');
    resetRun();
    phase = 'playing';
    q('#or-root')?.classList.add('game-shell-playing');
    q('#or-overlay-ready').classList.add('hidden');
    q('#or-overlay-over').classList.add('hidden');
    q('#or-overlay-pause').classList.add('hidden');
    q('#or-pause-btn').classList.remove('hidden');
    q('#or-pause-btn').textContent = '⏸';
    lastTs = performance.now();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function setPaused(nextPaused) {
    if (nextPaused && phase === 'playing') {
      phase = 'paused';
      soundEngine.stopEngineSound();
      q('#or-overlay-pause').classList.remove('hidden');
      q('#or-pause-btn').textContent = '▶';
    } else if (!nextPaused && phase === 'paused') {
      phase = 'playing';
      q('#or-overlay-pause').classList.add('hidden');
      q('#or-pause-btn').textContent = '⏸';
      lastTs = performance.now();
    }
  }

  function endRun(reason) {
    phase = 'gameover';
    q('#or-root')?.classList.remove('game-shell-playing');
    overReason = reason;
    soundEngine.stopEngineSound();
    soundEngine.play('crash');
    triggerHaptic('error');
    q('#or-pause-btn').classList.add('hidden');
    q('#or-overlay-pause').classList.add('hidden');

    const finalScore = Math.round(score);
    q('#or-over-reason').textContent = overReason;
    q('#or-over-score').textContent = formatNum(finalScore);
    q('#or-over-meta').textContent = `${distanceKm.toFixed(1)} km · ${nearMisses} finitos · guardando...`;
    q('#or-revive-btn').classList.toggle('hidden', usedRevive);
    q('#or-double-btn').classList.add('hidden');
    q('#or-overlay-over').classList.remove('hidden');

    api
      .submitArcadeRun('outrun', {
        score: finalScore,
        waveOrLevel: Math.max(1, checkpoints + 1),
        detail: `${distanceKm.toFixed(1)} km · Tramo ${checkpoints + 1}`,
        skinId: activeCar().id,
        playerName: ctx.getPlayerName(),
        chatInstance: ctx.state.tgCtx?.chatInstance,
      })
      .then((res) => {
        if (unmounted) return;
        if (res.profile) ctx.updateProfile(res.profile);
        if (res.leaderboard) leaderboard = res.leaderboard;
        if (res.groupLeaderboard) groupLeaderboard = res.groupLeaderboard;
        if (typeof res.hasGroup === 'boolean') hasGroup = res.hasGroup;
        if (finalScore > myBestScore) {
          myBestScore = finalScore;
          q('#or-best-hud').textContent = formatNum(myBestScore);
          if (finalScore >= 2500) launchConfetti({ particleCount: 45 });
        }
        q('#or-over-meta').textContent = `${distanceKm.toFixed(1)} km · ${nearMisses} finitos · +${res.coinsAward || 0} ⚡`;
        attachDoubleRewardButton(q('#or-double-btn'), ctx, {
          baseCoins: Math.max(30, res.coinsAward || 35),
        });
        renderLeaderboard();
        renderGarage();
      })
      .catch(() => {});
  }

  async function handleRevive() {
    if (usedRevive || phase !== 'gameover') return;
    soundEngine.play('click');
    const btn = q('#or-revive-btn');
    btn.disabled = true;
    try {
      await ctx.watchRewardedAd('revive');
      usedRevive = true;
      timeLeft = 22;
      nitro = 100;
      speed = 6200;
      invulnTimer = 2.6;
      playerX = 0;
      phase = 'playing';
      q('#or-root')?.classList.add('game-shell-playing');
      q('#or-overlay-over').classList.add('hidden');
      q('#or-pause-btn').classList.remove('hidden');
      q('#or-pause-btn').textContent = '⏸';
      soundEngine.play('powerup');
      addFloat('🔧 ¡REPARACIÓN EXPRESS! +22s', '#34D399');
      lastTs = performance.now();
    } catch (err) {
      ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
    } finally {
      btn.disabled = false;
    }
  }

  function update(dt) {
    if (phase === 'ready') {
      // Demo suave en autopista detrás del overlay de inicio
      positionZ = (positionZ + 3600 * dt) % TRACK_LEN;
      const bSeg = segments[Math.floor(positionZ / SEG_LEN) % TOTAL_SEGS];
      skyOffset = (skyOffset + bSeg.curve * 0.25) % W;
      return;
    }
    if (phase !== 'playing') return;

    const car = activeCar();
    const maxWorldSpeed = (car.topSpeed / 330) * 11800;

    if (invulnTimer > 0) invulnTimer -= dt;
    if (shakeTimer > 0) shakeTimer -= dt;
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 1;
        q('#or-combo-hud').classList.add('hidden');
      }
    }

    // Reloj de tramo
    timeLeft = Math.max(0, timeLeft - dt);
    if (timeLeft <= 0) {
      endRun('⏱️ ¡SE ACABÓ EL TIEMPO!');
      return;
    }

    // Nitro
    const wantNitro = holdNitro && nitro > 4;
    if (wantNitro && !nitroActive) {
      soundEngine.play('nitro');
      triggerHaptic('medium');
    }
    nitroActive = wantNitro;
    if (nitroActive) nitro = Math.max(0, nitro - 30 * dt);
    else nitro = Math.min(100, nitro + 3.2 * car.nitroRate * dt);

    const onShoulder = Math.abs(playerX) > 0.98;
    const targetSpd = nitroActive
      ? maxWorldSpeed * 1.24
      : onShoulder
        ? maxWorldSpeed * 0.52
        : maxWorldSpeed;
    speed += (targetSpd - speed) * Math.min(1, dt * (nitroActive ? 4.8 : 1.7));

    // Avance por segmentos + Checkpoint por bioma (120 segs)
    const prevBiome = Math.floor(positionZ / (120 * SEG_LEN));
    positionZ += speed * dt;
    while (positionZ >= TRACK_LEN) positionZ -= TRACK_LEN;
    const curSegIdx = Math.floor(positionZ / SEG_LEN) % TOTAL_SEGS;
    const curSeg = segments[curSegIdx];

    const newBiomeSlot = Math.floor(curSegIdx / 120);
    if (newBiomeSlot !== prevBiome % 4) {
      checkpoints += 1;
      timeLeft = Math.min(60, timeLeft + 18);
      score += 450;
      soundEngine.play('lap');
      triggerHaptic('success');
      addFloat(`🏁 CHECKPOINT +18s · ${BIOMES[curSeg.biomeIdx].name}`, '#34D399');
    }
    if (curSeg.biomeIdx !== currentBiomeIdx) {
      currentBiomeIdx = curSeg.biomeIdx;
      q('#or-biome-hud').textContent = BIOMES[currentBiomeIdx].name;
    }

    // Dirección + fuerza centrífuga real en curvas + inclinación suave de cámara
    const steerInput = holdLeft ? -1 : holdRight ? 1 : dragSteer;
    const speedRatio = speed / maxWorldSpeed;
    const dx = dt * 2.15 * speedRatio * car.handling;
    playerX += steerInput * dx;
    // Fuerza centrífuga de la curva 2.5D que te empuja hacia afuera!
    playerX -= dx * speedRatio * curSeg.curve * 0.34;
    playerX = Math.max(-1.45, Math.min(1.45, playerX));

    // Inclinación sutil de cámara al doblar
    const targetRoll = (steerInput * 0.042 - curSeg.curve * 0.012) * speedRatio;
    camRoll += (targetRoll - camRoll) * Math.min(1, dt * 8);
    skyOffset += curSeg.curve * speedRatio * dt * 24;

    // Sonido continuo motor (respeta F3nix Radio)
    soundEngine.setEngineRpm(speedRatio, !radioEngine.getState().isPlaying);

    // Distancia & Puntos
    const kmStep = (speed / 35000) * dt;
    distanceKm += kmStep;
    score += speed * 0.014 * (nitroActive ? 1.8 : 1) * combo * dt;

    // Lluvia en bioma tormenta
    if (BIOMES[currentBiomeIdx].rain) {
      rainDrops.forEach((rd) => {
        rd.x -= 95 * dt;
        rd.y += 420 * dt;
        if (rd.y > H) { rd.y = -15; rd.x = Math.random() * W; }
        if (rd.x < 0) rd.x += W;
      });
    }

    // Tráfico en autopista
    for (const tc of traffic) {
      const oldZ = tc.z;
      tc.z += tc.speed * dt;
      if (tc.z >= TRACK_LEN) {
        tc.z -= TRACK_LEN;
        tc.passedFlag = false;
      }

      tc.blinkCd -= dt;
      if (tc.blinkCd <= 0) {
        tc.blinkCd = 3 + Math.random() * 4;
        const lanes = [-0.62, 0, 0.62];
        tc.targetOffset = lanes[Math.floor(Math.random() * lanes.length)];
      }
      tc.offset += (tc.targetOffset - tc.offset) * Math.min(1, dt * 2.2);

      // Distancia relativa frente a playerZ (cíclico)
      let dz = tc.z - positionZ;
      if (dz < -TRACK_LEN / 2) dz += TRACK_LEN;
      if (dz > TRACK_LEN / 2) dz -= TRACK_LEN;

      // Colisión trasera
      if (invulnTimer <= 0 && dz > 30 && dz < 190 && Math.abs(playerX - tc.offset) < 0.34) {
        // Impacto: rebote fuerte, quita -5s y rompe combo (o Game Over si queda < 2s)
        speed = Math.max(1500, speed * 0.32);
        combo = 1;
        q('#or-combo-hud').classList.add('hidden');
        invulnTimer = 1.6;
        shakeTimer = 0.4;
        timeLeft = Math.max(0, timeLeft - 5);
        soundEngine.play('crash');
        triggerHaptic('error');
        addFloat('💥 ¡TOQUE! -5s', '#FB7185');
        if (timeLeft <= 0.1) {
          endRun('💥 ¡CHOQUE FATAL!');
          return;
        }
      } else if (!tc.passedFlag && oldZ > positionZ && dz < 0 && dz > -220) {
        // Sobrepasaste un rival: chequeo Near-Miss ("Finito")!
        tc.passedFlag = true;
        if (Math.abs(playerX - tc.offset) < 0.68) {
          nearMisses += 1;
          combo = Math.min(5, combo + 1);
          comboTimer = 4.2;
          nitro = Math.min(100, nitro + 18);
          const pts = 140 * combo;
          score += pts;
          soundEngine.play('nearmiss', combo);
          triggerHaptic('light');
          const cEl = q('#or-combo-hud');
          cEl.textContent = `×${combo}`;
          cEl.classList.remove('hidden');
          addFloat(`⚡ ¡FINITO ×${combo}! +${pts}`, '#FDE047');
        }
      }
    }

    for (let i = floatTexts.length - 1; i >= 0; i -= 1) {
      floatTexts[i].y -= 32 * dt;
      floatTexts[i].life -= dt;
      if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
    }

    // HUD live
    const kmh = Math.round((speed / maxWorldSpeed) * car.topSpeed * (nitroActive ? 1.1 : 1));
    q('#or-speed-hud').textContent = String(kmh);
    q('#or-time-hud').textContent = `${Math.ceil(timeLeft)}s`;
    q('#or-time-hud').className = timeLeft <= 10 ? 'text-rose-400 animate-pulse' : 'text-amber-300';
    q('#or-score-hud').textContent = `${formatNum(Math.round(score))} pts`;
    q('#or-nitro-bar').style.width = `${Math.round(nitro)}%`;
    q('#or-dist-hud').textContent = `${distanceKm.toFixed(1)} km`;
  }

  function drawTrap(x1, y1, w1, x2, y2, w2, color) {
    c2d.fillStyle = color;
    c2d.beginPath();
    c2d.moveTo(x1 - w1, y1);
    c2d.lineTo(x2 - w2, y2);
    c2d.lineTo(x2 + w2, y2);
    c2d.lineTo(x1 + w1, y1);
    c2d.closePath();
    c2d.fill();
  }

  function drawPropSprite(kind, sx, sy, scaleW, biome) {
    if (kind === 'palm') {
      const h = Math.max(12, scaleW * 2.2);
      const w = Math.max(3, h * 0.14);
      c2d.fillStyle = '#78350F';
      c2d.fillRect(sx - w / 2, sy - h, w, h);
      c2d.fillStyle = '#10B981';
      for (let a = -2; a <= 2; a += 1) {
        c2d.beginPath();
        c2d.ellipse(sx + a * h * 0.18, sy - h + Math.abs(a) * 2, h * 0.25, h * 0.08, a * 0.4, 0, Math.PI * 2);
        c2d.fill();
      }
    } else if (kind === 'lamp') {
      const h = Math.max(14, scaleW * 2.1);
      const w = Math.max(2, h * 0.09);
      c2d.fillStyle = '#475569';
      c2d.fillRect(sx - w / 2, sy - h, w, h);
      c2d.fillStyle = '#38BDF8';
      c2d.beginPath();
      c2d.arc(sx, sy - h, Math.max(2.5, scaleW * 0.24), 0, Math.PI * 2);
      c2d.fill();
    } else if (kind === 'billboard') {
      const bw = Math.max(14, scaleW * 1.35);
      const bh = bw * 0.56;
      c2d.fillStyle = '#1E293B';
      c2d.fillRect(sx - bw * 0.1, sy - bh * 1.4, bw * 0.2, bh * 1.4);
      c2d.fillStyle = '#0F172A';
      c2d.strokeStyle = biome.rumbleA;
      c2d.lineWidth = Math.max(1, scaleW * 0.05);
      c2d.fillRect(sx - bw / 2, sy - bh * 1.75, bw, bh);
      c2d.strokeRect(sx - bw / 2, sy - bh * 1.75, bw, bh);
      if (bw > 24) {
        c2d.fillStyle = '#FACC15';
        c2d.fillRect(sx - bw * 0.35, sy - bh * 1.35, bw * 0.7, bh * 0.2);
      }
    } else {
      // cactus / pórtico lateral
      const h = Math.max(12, scaleW * 1.7);
      const w = Math.max(3, h * 0.2);
      c2d.fillStyle = '#15803D';
      c2d.fillRect(sx - w / 2, sy - h, w, h);
      c2d.fillRect(sx - w * 1.4, sy - h * 0.65, w * 2.8, w * 0.75);
    }
  }

  function drawRearCar(cx, cy, halfW, pal, { isPlayer = false, tilt = 0, nitroGlow = false, nowMs = 0 } = {}) {
    const carH = halfW * 1.05;
    c2d.save();
    c2d.translate(cx, cy);
    c2d.rotate(tilt);

    // Sombra realista sobre el asfalto
    c2d.fillStyle = 'rgba(0,0,0,0.48)';
    c2d.beginPath();
    c2d.ellipse(0, 2, halfW * 1.08, carH * 0.22, 0, 0, Math.PI * 2);
    c2d.fill();

    // Ruedas traseras anchas
    c2d.fillStyle = '#090D16';
    c2d.fillRect(-halfW * 0.96, -carH * 0.36, halfW * 0.36, carH * 0.38);
    c2d.fillRect(halfW * 0.6, -carH * 0.36, halfW * 0.36, carH * 0.38);

    // Chasis principal 2.5D (base + cabina inclinada)
    c2d.fillStyle = pal.body;
    c2d.beginPath();
    c2d.roundRect(-halfW, -carH * 0.62, halfW * 2, carH * 0.56, Math.max(2, halfW * 0.14));
    c2d.fill();

    // Techo & luneta trasera
    c2d.fillStyle = pal.glass || '#1E293B';
    c2d.beginPath();
    c2d.moveTo(-halfW * 0.72, -carH * 0.6);
    c2d.lineTo(-halfW * 0.52, -carH * 0.96);
    c2d.lineTo(halfW * 0.52, -carH * 0.96);
    c2d.lineTo(halfW * 0.72, -carH * 0.6);
    c2d.closePath();
    c2d.fill();

    // Franja trasera / difusor
    c2d.fillStyle = '#0F172A';
    c2d.fillRect(-halfW * 0.9, -carH * 0.44, halfW * 1.8, carH * 0.22);

    // Faros traseros rojos brillantes
    c2d.fillStyle = '#EF4444';
    c2d.fillRect(-halfW * 0.85, -carH * 0.42, halfW * 0.44, carH * 0.16);
    c2d.fillRect(halfW * 0.41, -carH * 0.42, halfW * 0.44, carH * 0.16);

    // Alerón en jugador + luces nitro
    if (isPlayer) {
      c2d.fillStyle = pal.trim || '#FACC15';
      c2d.fillRect(-halfW * 0.95, -carH * 0.68, halfW * 1.9, Math.max(2.5, carH * 0.08));
      c2d.fillStyle = '#FEF08A';
      c2d.fillRect(-halfW * 0.2, -carH * 0.24, halfW * 0.4, carH * 0.12);

      if (nitroGlow) {
        const fl = halfW * (0.45 + ((nowMs % 90) / 90) * 0.35);
        c2d.fillStyle = '#38BDF8';
        c2d.beginPath();
        c2d.arc(-halfW * 0.5, -carH * 0.12, fl * 0.34, 0, Math.PI * 2);
        c2d.arc(halfW * 0.5, -carH * 0.12, fl * 0.34, 0, Math.PI * 2);
        c2d.fill();
      }
    }

    c2d.restore();
  }

  function render(nowMs) {
    const curSegIdx = Math.floor(positionZ / SEG_LEN) % TOTAL_SEGS;
    const basePercent = (positionZ % SEG_LEN) / SEG_LEN;
    const curSeg = segments[curSegIdx];
    const nextBase = segments[(curSegIdx + 1) % TOTAL_SEGS];
    const biome = BIOMES[curSeg.biomeIdx];

    c2d.save();
    if (shakeTimer > 0) {
      c2d.translate((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
    }

    // Inclinación sutil de cámara al doblar curvas!
    c2d.translate(W / 2, H / 2);
    c2d.rotate(camRoll);
    c2d.translate(-W / 2, -H / 2);

    // Cielo Degradado + Sol OutRun + Montañas Parallax
    const horizonY = H * 0.44;
    const skyG = c2d.createLinearGradient(0, 0, 0, horizonY);
    skyG.addColorStop(0, biome.skyTop);
    skyG.addColorStop(1, biome.skyBot);
    c2d.fillStyle = skyG;
    c2d.fillRect(-24, -24, W + 48, horizonY + 30);

    // Sol Synthwave rayado
    const sunX = W * 0.5 - ((skyOffset * 0.35) % (W * 0.4));
    const sunY = horizonY - 26;
    const sunG = c2d.createLinearGradient(0, sunY - 46, 0, sunY + 46);
    sunG.addColorStop(0, biome.sunTop);
    sunG.addColorStop(1, biome.sunBot);
    c2d.fillStyle = sunG;
    c2d.beginPath();
    c2d.arc(sunX, sunY, 44, 0, Math.PI * 2);
    c2d.fill();

    // Cortes horizontales en el sol
    c2d.fillStyle = biome.skyBot;
    for (let sy = sunY + 6; sy < sunY + 44; sy += 9) {
      c2d.fillRect(sunX - 48, sy, 96, 3);
    }

    // Montañas parallax
    c2d.fillStyle = biome.mountain;
    c2d.beginPath();
    c2d.moveTo(-30, horizonY + 8);
    for (let mx = -30; mx <= W + 60; mx += 48) {
      const mh = 18 + Math.abs(Math.sin((mx + skyOffset) * 0.032)) * 34;
      c2d.lineTo(mx, horizonY - mh);
    }
    c2d.lineTo(W + 60, horizonY + 8);
    c2d.closePath();
    c2d.fill();

    // Base inferior del suelo antes de proyectar segmentos
    c2d.fillStyle = biome.grassB;
    c2d.fillRect(-24, horizonY, W + 48, H - horizonY + 30);

    // Proyección Pseudo-3D de 95 segmentos adelante con Oclusión de Colinas!
    const playerY = curSeg.y + (nextBase.y - curSeg.y) * basePercent + CAM_HEIGHT;
    let camX = -playerX * ROAD_W;
    let dx = -(basePercent * curSeg.curve) * 6;
    let maxY = H + 20;

    const projectedList = [];
    for (let n = 0; n < DRAW_DIST; n += 1) {
      const idx = (curSegIdx + n) % TOTAL_SEGS;
      const seg = segments[idx];
      const loopWrap = idx < curSegIdx ? TRACK_LEN : 0;
      const z1 = seg.z + loopWrap - positionZ;
      const z2 = z1 + SEG_LEN;
      if (z1 <= 12) {
        camX += dx;
        dx += seg.curve * 6;
        continue;
      }

      const scale1 = CAM_DEPTH / z1;
      const scale2 = CAM_DEPTH / z2;
      const nextSeg = segments[(idx + 1) % TOTAL_SEGS];

      const x1 = W / 2 + scale1 * (camX + 0) * (W / 2);
      const y1 = H * 0.44 - scale1 * (seg.y - playerY) * (H * 0.56);
      const w1 = scale1 * ROAD_W * (W / 2);

      const nx = camX + dx;
      const x2 = W / 2 + scale2 * nx * (W / 2);
      const y2 = H * 0.44 - scale2 * (nextSeg.y - playerY) * (H * 0.56);
      const w2 = scale2 * ROAD_W * (W / 2);

      camX = nx;
      dx += seg.curve * 6;

      if (y2 >= maxY) continue; // Oculto detrás de una subida!

      const segBiome = BIOMES[seg.biomeIdx];
      const grassCol = seg.isDark ? segBiome.grassA : segBiome.grassB;
      const rumbleCol = seg.isDark ? segBiome.rumbleA : segBiome.rumbleB;
      const roadCol = seg.checkpoint ? '#F8FAFC' : seg.isDark ? segBiome.roadA : segBiome.roadB;

      // Pasto ancho
      c2d.fillStyle = grassCol;
      c2d.fillRect(-24, y2, W + 48, Math.max(1, y1 - y2 + 1));

      // Pianos laterales + Asfalto
      drawTrap(x1, y1, w1 * 1.18, x2, y2, w2 * 1.18, rumbleCol);
      drawTrap(x1, y1, w1, x2, y2, w2, roadCol);

      // Carriles divisorios (3 carriles)
      if (seg.isDark && !seg.checkpoint) {
        drawTrap(x1 - w1 * 0.34, y1, w1 * 0.025, x2 - w2 * 0.34, y2, w2 * 0.025, segBiome.lane);
        drawTrap(x1 + w1 * 0.34, y1, w1 * 0.025, x2 + w2 * 0.34, y2, w2 * 0.025, segBiome.lane);
      }

      projectedList.push({
        seg,
        segBiome,
        x1,
        y1,
        w1,
        clipY: maxY,
        idx,
      });
      maxY = y2;
    }

    // Dibujo de atrás hacia adelante: Props laterales, Pórticos Neón y Tráfico en perspectiva
    for (let pIdx = projectedList.length - 1; pIdx >= 0; pIdx -= 1) {
      const p = projectedList[pIdx];
      const { seg, segBiome, x1, y1, w1 } = p;

      if (seg.hasArch) {
        const archH = Math.max(16, w1 * 0.85);
        c2d.strokeStyle = '#38BDF8';
        c2d.lineWidth = Math.max(2, w1 * 0.07);
        c2d.strokeRect(x1 - w1 * 1.15, y1 - archH, w1 * 2.3, archH);
        if (w1 > 34) {
          c2d.fillStyle = '#FDE047';
          c2d.font = `900 ${Math.max(8, Math.round(w1 * 0.14))}px Inter, sans-serif`;
          c2d.textAlign = 'center';
          c2d.fillText('CHECKPOINT', x1, y1 - archH + Math.max(9, w1 * 0.17));
        }
      }

      if (seg.leftProp) drawPropSprite(seg.leftProp, x1 - w1 * 1.48, y1, w1 * 0.4, segBiome);
      if (seg.rightProp) drawPropSprite(seg.rightProp, x1 + w1 * 1.48, y1, w1 * 0.4, segBiome);

      // Autos de tráfico dentro de este segmento
      for (const tc of traffic) {
        const tIdx = Math.floor(tc.z / SEG_LEN) % TOTAL_SEGS;
        if (tIdx === seg.idx && w1 > 10) {
          const carCx = x1 + tc.offset * w1 * 0.72;
          const halfCarW = Math.max(5, w1 * 0.22);
          drawRearCar(carCx, y1, halfCarW, tc.pal, { nowMs });
        }
      }
    }

    // Auto 2.5D del Jugador abajo centrado
    const car = activeCar();
    const blink = invulnTimer > 0 && Math.floor(nowMs / 90) % 2 === 0;
    if (!blink) {
      const pTilt = (holdLeft ? -0.09 : holdRight ? 0.09 : dragSteer * 0.09);
      const bounce = Math.sin(positionZ * 0.05) * (speed > 2000 ? 1.3 : 0);
      drawRearCar(W / 2, H - 36 + bounce, 34, car, {
        isPlayer: true,
        tilt: pTilt,
        nitroGlow: nitroActive,
        nowMs,
      });
    }

    c2d.restore();

    // Lluvia en bioma tormenta
    if (biome.rain) {
      c2d.strokeStyle = 'rgba(186, 230, 253, 0.35)';
      c2d.lineWidth = 1.2;
      c2d.beginPath();
      rainDrops.forEach((rd) => {
        c2d.moveTo(rd.x, rd.y);
        c2d.lineTo(rd.x - 4, rd.y + rd.len);
      });
      c2d.stroke();
    }

    // Textos flotantes
    floatTexts.forEach((ft) => {
      c2d.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      c2d.font = '900 13px "Plus Jakarta Sans", Inter, sans-serif';
      c2d.textAlign = 'center';
      c2d.fillStyle = '#000000';
      c2d.fillText(ft.text, ft.x + 1, ft.y + 1);
      c2d.fillStyle = ft.color;
      c2d.fillText(ft.text, ft.x, ft.y);
    });
    c2d.globalAlpha = 1;
  }

  function loop(ts) {
    if (unmounted) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - (lastTs || ts)) / 1000));
    lastTs = ts;
    update(dt);
    render(ts);
    rafId = requestAnimationFrame(loop);
  }

  function renderGarage() {
    const grid = q('#or-garage-grid');
    if (!grid) return;
    const p = ctx.state.profile || {};
    const unlocked = new Set(p.outrunUnlocked || ['testa86']);
    const equipped = p.outrunCar || 'testa86';

    grid.innerHTML = cars
      .map((c) => {
        const owned = unlocked.has(c.id) || c.priceCoins === 0 || (p.isPro && c.proFree);
        const active = equipped === c.id;
        return `
          <button type="button" data-or-car="${c.id}" title="${escapeHTML(c.name)}"
            class="p-1.5 rounded-xl border text-center transition active:scale-95 space-y-1 ${
              active ? 'bg-pink-500/25 border-pink-400/70 shadow' : 'bg-tg-bg/75 border-white/8 hover:bg-tg-card-hover'
            }">
            <div class="w-6 h-3.5 mx-auto rounded-full border border-white/25" style="background:linear-gradient(90deg,${c.body},${c.trim})"></div>
            <p class="text-[9px] font-extrabold text-white truncate">${escapeHTML(c.name.split(' ')[0])}</p>
            <p class="text-[8px] font-bold ${active ? 'text-pink-200' : owned ? 'text-emerald-300' : 'text-amber-300'} truncate">
              ${active ? '✓' : owned ? 'Lista' : `⚡${c.priceCoins}`}
            </p>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-or-car]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        const carObj = cars.find((c) => c.id === btn.dataset.orCar);
        try {
          const res = await api.selectArcadeSkin('outrun', btn.dataset.orCar);
          if (res.profile) ctx.updateProfile(res.profile);
          ctx.showToast(res.message || 'Auto equipado', '🏎️');
          renderGarage();
        } catch (err) {
          if (carObj && carObj.priceCoins > 0 && /necesitás/i.test(err.message || '')) {
            showQuickCoinsPrompt(ctx, {
              itemName: carObj.name,
              priceCoins: carObj.priceCoins,
              onCoinsAdded: () => renderGarage(),
            });
          } else {
            ctx.showToast(err.message || 'Necesitás más Coins', '⚡');
          }
        }
      });
    });
  }

  function renderLeaderboard() {
    const scopeBox = q('#or-lb-scope');
    if (scopeBox) {
      scopeBox.innerHTML = renderLeaderboardScopeToggleHtml(lbScope);
      scopeBox.querySelectorAll('[data-lb-scope]').forEach((b) => {
        b.addEventListener('click', () => {
          soundEngine.play('click');
          lbScope = b.dataset.lbScope;
          renderLeaderboard();
        });
      });
    }
    const list = q('#or-board-list');
    if (!list) return;
    const rows = lbScope === 'group' ? groupLeaderboard : leaderboard;
    if (!rows.length) {
      list.innerHTML =
        lbScope === 'group'
          ? `<p class="text-[11px] text-slate-400 text-center py-2">${
              hasGroup
                ? 'Nadie de tu grupo salió a la ruta hoy todavía. ¡Sé el primero!'
                : 'Abrí OutRun 86 desde un grupo de Telegram para competir contra tus amigos.'
            }</p>`
          : '<p class="text-[11px] text-slate-400 text-center py-2">Marcá el primer puntaje hoy en la autopista 2.5D.</p>';
      return;
    }
    list.innerHTML = rows
      .slice(0, 6)
      .map(
        (r, i) => `
        <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-tg-bg/65 text-xs">
          <span class="font-bold text-slate-200 truncate">
            ${i === 0 ? '👑' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`} ${escapeHTML(r.player_name)} ${r.is_pro ? '⭐' : ''}
          </span>
          <span class="font-black text-pink-300 tabular-nums shrink-0">${formatNum(r.score)} pts · T${r.wave_or_level}</span>
        </div>
      `
      )
      .join('');
  }

  // Controles táctiles, drag en canvas y teclado
  function bindHold(btn, cb) {
    const down = (e) => { e.preventDefault(); dragAnchorX = null; dragSteer = 0; cb(true); };
    const up = () => cb(false);
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  }
  bindHold(q('#or-btn-left'), (v) => { holdLeft = v; });
  bindHold(q('#or-btn-right'), (v) => { holdRight = v; });
  bindHold(q('#or-btn-nitro'), (v) => { holdNitro = v; });

  canvas.addEventListener('pointerdown', (e) => {
    if (phase !== 'playing') return;
    dragAnchorX = e.clientX;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (phase !== 'playing' || dragAnchorX === null) return;
    const delta = e.clientX - dragAnchorX;
    dragSteer = Math.max(-1, Math.min(1, delta / 45));
  });
  canvas.addEventListener('pointerup', () => { dragAnchorX = null; dragSteer = 0; });
  canvas.addEventListener('pointercancel', () => { dragAnchorX = null; dragSteer = 0; });

  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') holdLeft = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') holdRight = true;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      if (phase === 'playing') e.preventDefault();
      holdNitro = true;
    }
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (phase === 'playing' || phase === 'paused')) {
      e.preventDefault();
      setPaused(phase === 'playing');
    }
  };
  const onKeyUp = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') holdLeft = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') holdRight = false;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') holdNitro = false;
  };
  const onVisChange = () => {
    if (document.hidden && phase === 'playing') setPaused(true);
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('visibilitychange', onVisChange);

  q('#or-start-btn').addEventListener('click', startRun);
  q('#or-retry-btn').addEventListener('click', startRun);
  q('#or-pause-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(phase === 'playing'); });
  q('#or-resume-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(false); });
  q('#or-restart-pause-btn').addEventListener('click', startRun);
  q('#or-revive-btn').addEventListener('click', handleRevive);
  q('#or-share-btn').addEventListener('click', async () => {
    soundEngine.play('click');
    const shareUrl = buildAppShareUrl({
      startParam: 'outrun',
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
      fallbackQuery: { app: 'outrun' },
    });
    const text = `🏎️ OutRun Cyber 86 (2.5D): hice ${formatNum(Math.round(score))} pts (${distanceKm.toFixed(1)} km y ${nearMisses} finitos). ¿Me ganás? 👇`;
    await copyToClipboard(`${text}\n${shareUrl}`);
    shareViaTelegram({ shareUrl, text });
  });

  renderGarage();
  renderLeaderboard();
  api
    .getArcadeToday('outrun', ctx.state.tgCtx?.chatInstance)
    .then((res) => {
      if (unmounted) return;
      if (res.dayKey && res.dayKey !== dayKey) {
        dayKey = res.dayKey;
        segments = buildDailySegments(dayKey);
      }
      if (Array.isArray(res.catalog) && res.catalog.length) cars = res.catalog;
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup || ctx.state.tgCtx?.chatInstance);
      myBestScore = res.myBest?.score || 0;
      q('#or-best-hud').textContent = formatNum(myBestScore);
      q('#or-day-label').textContent = dayKey;
      renderGarage();
      renderLeaderboard();
    })
    .catch(() => {});

  rafId = requestAnimationFrame(loop);

  return {
    onProfileUpdated() {
      renderGarage();
    },
    unmount() {
      unmounted = true;
      cancelAnimationFrame(rafId);
      soundEngine.stopEngineSound();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVisChange);
    },
  };
}
