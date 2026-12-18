/**
 * Módulo #9 de F3nix Hub: 🏎️ TURBO RUSH 84 (Estilo Road Fighter + OutRun Neo-Arcade 60fps).
 * - Autopista vertical a 360 km/h con 4 biomas dinámicos, conos de luz, chispas y marcas de goma.
 * - Combo "Finito" (Near Miss ×2..×5) que recarga Nitro + tráfico con luz de giro + aceite + rampas + nafta/checkpoints.
 * - Garaje de 6 autos con stats distintos + Ranking Diario + Revivir Express y x2 Coins (Adsgram / PRO).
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
const ROAD_LEFT = 58;
const ROAD_W = 244;
const ROAD_RIGHT = ROAD_LEFT + ROAD_W;
const LANE_COUNT = 4;
const LANE_W = ROAD_W / LANE_COUNT;
const LANE_CENTERS = [0, 1, 2, 3].map((i) => ROAD_LEFT + LANE_W * (i + 0.5));

const BIOMES = [
  {
    name: '🌃 Autopista Nocturna',
    shoulder: '#0D1322',
    asphalt: '#1C2230',
    asphaltAlt: '#1F2636',
    curbA: '#F43F5E',
    curbB: '#E2E8F0',
    line: 'rgba(248,250,252,0.52)',
    ambient: 'rgba(34,211,238,0.08)',
    night: true,
    prop: 'lamp',
  },
  {
    name: '🌅 Costa Atardecer',
    shoulder: '#C27D4B',
    shoulderLeft: '#0EA5E9',
    asphalt: '#282634',
    asphaltAlt: '#2D2B3B',
    curbA: '#F97316',
    curbB: '#FEF3C7',
    line: 'rgba(254,243,199,0.55)',
    ambient: 'rgba(249,115,22,0.1)',
    night: false,
    prop: 'palm',
  },
  {
    name: '🌉 Puente Colgante',
    shoulder: '#0C2D48',
    asphalt: '#242A36',
    asphaltAlt: '#29303E',
    curbA: '#FACC15',
    curbB: '#1E293B',
    line: 'rgba(250,204,21,0.55)',
    ambient: 'rgba(56,189,248,0.09)',
    night: true,
    prop: 'pillar',
  },
  {
    name: '🌵 Desierto Neón',
    shoulder: '#6B342B',
    asphalt: '#251D2B',
    asphaltAlt: '#2B2233',
    curbA: '#D946EF',
    curbB: '#22D3EE',
    line: 'rgba(34,211,238,0.52)',
    ambient: 'rgba(217,70,239,0.11)',
    night: false,
    prop: 'cactus',
  },
];

const TRAFFIC_PALETTES = [
  { body: '#FACC15', accent: '#FEF08A', type: 'sedan' },
  { body: '#38BDF8', accent: '#BAE6FD', type: 'sedan' },
  { body: '#10B981', accent: '#A7F3D0', type: 'sport' },
  { body: '#CBD5E1', accent: '#F8FAFC', type: 'sedan' },
  { body: '#A855F7', accent: '#E9D5FF', type: 'sport' },
  { body: '#F97316', accent: '#FFEDD5', type: 'truck' },
];

const DEFAULT_CARS = [
  { id: 'gt84', name: 'GT Clásico 84', tag: 'Equilibrado', priceCoins: 0, body: '#EF4444', accent: '#FCA5A5', stripe: '#FFFFFF', style: 'gt', topSpeed: 320, handling: 1.0, nitroCharge: 1.0, fuelRate: 1.0 },
  { id: 'f1_88', name: 'F1 Turbo 88', tag: 'Manejo Pro', priceCoins: 150, body: '#F8FAFC', accent: '#EF4444', stripe: '#DC2626', style: 'f1', topSpeed: 335, handling: 1.22, nitroCharge: 1.05, fuelRate: 0.98 },
  { id: 'interceptor', name: 'Interceptor', tag: 'Balizas + Vel.', priceCoins: 250, body: '#1E293B', accent: '#F8FAFC', stripe: '#38BDF8', style: 'police', topSpeed: 345, handling: 1.08, nitroCharge: 1.1, fuelRate: 0.96 },
  { id: 'cyber', name: 'Cyber Drift', tag: '+25% Nitro', priceCoins: 350, body: '#D946EF', accent: '#22D3EE', stripe: '#67E8F9', style: 'gt', topSpeed: 342, handling: 1.16, nitroCharge: 1.28, fuelRate: 0.95 },
  { id: 'gold_gt', name: 'Dorado Apex', tag: '+15% Tanque', priceCoins: 500, body: '#F59E0B', accent: '#FEF08A', stripe: '#1E293B', style: 'gt', topSpeed: 352, handling: 1.14, nitroCharge: 1.18, fuelRate: 0.85 },
  { id: 'fenix_pro', name: 'Hyper Fénix', tag: 'PRO · 365 km/h', priceCoins: 900, body: '#0EA5E9', accent: '#F97316', stripe: '#FDE047', style: 'hyper', topSpeed: 365, handling: 1.25, nitroCharge: 1.3, fuelRate: 0.82 },
];

export function mountTurboApp(container, ctx) {
  let dayKey = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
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
  let dragTargetX = null;

  // Estado físico de la corrida
  const player = {
    x: LANE_CENTERS[1] + LANE_W * 0.5,
    y: H - 82,
    vx: 0,
    tilt: 0,
    speed: 140, // km/h
    fuel: 100,
    nitro: 40,
    nitroActive: false,
    jumpZ: 0,
    jumpVz: 0,
    spinTimer: 0,
    invulnTimer: 0,
  };

  let score = 0;
  let distanceM = 0;
  let nextCheckpointM = 1000;
  let nearMisses = 0;
  let combo = 1;
  let comboTimer = 0;
  let roadScroll = 0;
  let shakeTimer = 0;
  let usedRevive = false;
  let crashReason = '¡Choque!';

  let traffic = [];
  let hazards = []; // oil | ramp | fuel
  let particles = [];
  let skids = [];
  let floatTexts = [];
  let spawnTrafficCd = 0.6;
  let spawnHazardCd = 2.4;
  let spawnFuelCd = 5.5;
  let lastBiomeIdx = 0;

  function activeCar() {
    const id = ctx.state.profile?.turboCar || 'gt84';
    return cars.find((c) => c.id === id) || cars[0];
  }

  container.innerHTML = `
    <div id="tr-root" class="screen-enter flex-1 flex flex-col gap-2">
      <!-- HUD Superior Neo-Arcade -->
      <div class="glass-turbo rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span id="tr-biome-pill" class="text-[10px] font-black uppercase tracking-wider text-orange-200 truncate">
              🌃 Autopista Nocturna
            </span>
          </div>
          <div class="flex items-center gap-2 mt-0.5 text-[11px] font-bold text-slate-300 tabular-nums">
            <span>🏁 <strong id="tr-score-hud" class="text-white">0</strong></span>
            <span>·</span>
            <span><strong id="tr-dist-hud" class="text-amber-300">0m</strong></span>
            <span id="tr-combo-hud" class="hidden px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 text-[10px] font-black">×2</span>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <div class="text-right">
            <p class="font-display text-lg font-black text-white leading-none tabular-nums">
              <span id="tr-speed-hud">0</span> <span class="text-[10px] font-bold text-orange-300">KM/H</span>
            </p>
            <p class="text-[9px] font-bold text-slate-400 mt-0.5">Récord: <span id="tr-best-hud">0</span></p>
          </div>
          <button id="tr-pause-btn" type="button" aria-label="Pausar"
            class="hidden w-8 h-8 rounded-xl glass-subtle text-white text-xs font-black flex items-center justify-center active:scale-90 transition">
            ⏸
          </button>
        </div>
      </div>

      <!-- Barras de Nafta y Nitro -->
      <div class="grid grid-cols-2 gap-2 px-0.5">
        <div class="glass-subtle rounded-xl px-2.5 py-1.5 space-y-1">
          <div class="flex items-center justify-between text-[10px] font-extrabold">
            <span class="text-emerald-300">⛽ NAFTA</span>
            <span id="tr-fuel-txt" class="text-white tabular-nums">100%</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-tg-bg overflow-hidden">
            <div id="tr-fuel-bar" class="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all duration-100" style="width:100%"></div>
          </div>
        </div>
        <div class="glass-subtle rounded-xl px-2.5 py-1.5 space-y-1">
          <div class="flex items-center justify-between text-[10px] font-extrabold">
            <span class="text-cyan-300">🔥 NITRO</span>
            <span id="tr-nitro-txt" class="text-white tabular-nums">40%</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-tg-bg overflow-hidden">
            <div id="tr-nitro-bar" class="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-fuchsia-400 transition-all duration-100" style="width:40%"></div>
          </div>
        </div>
      </div>

      <!-- Escenario Canvas 60fps -->
      <div class="flex-1 flex items-center justify-center min-h-0">
      <div class="w-full relative rounded-2xl overflow-hidden border border-orange-400/40 shadow-2xl bg-[#0B0E17] select-none touch-none">
        <canvas id="tr-canvas" class="w-full block aspect-[3/4]"></canvas>

        <!-- Overlay Pausa -->
        <div id="tr-overlay-pause" class="hidden absolute inset-0 bg-black/78 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center space-y-3 z-20">
          <p class="text-2xl">⏸️</p>
          <h3 class="font-display text-xl font-black text-white">CARRERA EN PAUSA</h3>
          <div class="grid grid-cols-2 gap-2 w-full max-w-[240px]">
            <button id="tr-resume-btn" type="button"
              class="btn-hero-turbo py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              ▶ Seguir
            </button>
            <button id="tr-restart-pause-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle text-white font-bold text-xs active:scale-95 transition">
              🔄 Reiniciar
            </button>
          </div>
        </div>

        <!-- Overlay Inicio -->
        <div id="tr-overlay-ready" class="absolute inset-0 bg-black/62 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center space-y-3">
          <span class="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-orange-500/25 text-orange-200 border border-orange-400/45">
            🏎️ NEO-ARCADE 1984 · 60 FPS
          </span>
          <h2 class="font-display text-2xl font-black text-white tracking-tight leading-none">
            TURBO RUSH 84
          </h2>
          <p class="text-xs text-slate-200 max-w-[260px] leading-snug">
            Pasá finito junto al tráfico para multiplicar puntos y cargar <strong>NITRO</strong>. ¡No te quedes sin nafta!
          </p>
          <button id="tr-start-btn" type="button"
            class="btn-hero-turbo px-7 py-3.5 rounded-2xl text-white font-display font-black text-sm shadow-xl active:scale-95 transition">
            🚦 ARRANCAR CARRERA
          </button>
          <p class="text-[10px] text-slate-300/80">Deslizá en la pista o usá los botones ◀ 🔥 ▶</p>
        </div>

        <!-- Overlay Fin de Carrera -->
        <div id="tr-overlay-over" class="hidden absolute inset-0 bg-black/78 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-2.5">
          <span id="tr-over-reason" class="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/25 text-rose-200 border border-rose-400/45">
            💥 ¡CHOQUE!
          </span>
          <div>
            <p id="tr-over-score" class="font-display text-3xl font-black text-white tabular-nums leading-none">0</p>
            <p id="tr-over-meta" class="text-[11px] text-amber-200 font-bold mt-1">0m · 0 finitos · +0 ⚡</p>
          </div>

          <button id="tr-revive-btn" type="button"
            class="w-full max-w-[270px] py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
            🎬 Reparación Express (Revivir + 100% Nafta)
          </button>

          <button id="tr-double-btn" type="button"
            class="hidden w-full max-w-[270px] py-2.5 px-3 rounded-xl bg-amber-400/20 border border-amber-400/50 text-amber-200 font-display font-extrabold text-xs active:scale-95 transition">
          </button>

          <div class="grid grid-cols-2 gap-2 w-full max-w-[270px]">
            <button id="tr-retry-btn" type="button"
              class="btn-hero-turbo py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              🔄 Correr otra vez
            </button>
            <button id="tr-share-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle hover:bg-tg-card-hover text-white font-bold text-xs active:scale-95 transition">
              📣 Retar grupo
            </button>
          </div>
        </div>
      </div>
      </div>

      <!-- Controles Táctiles Arcade Anclados Abajo -->
      <div class="game-controls-dock grid grid-cols-3 gap-2 select-none touch-none pt-1">
        <button id="tr-btn-left" type="button" aria-label="Izquierda"
          class="py-5 rounded-2xl glass-card active:bg-orange-500/30 active:border-orange-400 text-2xl font-black text-white transition">
          ◀
        </button>
        <button id="tr-btn-nitro" type="button" aria-label="Nitro"
          class="py-5 rounded-2xl bg-gradient-to-r from-cyan-500/25 to-fuchsia-500/25 border border-cyan-400/45 active:scale-95 text-sm font-black text-cyan-100 transition">
          🔥 NITRO
        </button>
        <button id="tr-btn-right" type="button" aria-label="Derecha"
          class="py-5 rounded-2xl glass-card active:bg-orange-500/30 active:border-orange-400 text-2xl font-black text-white transition">
          ▶
        </button>
      </div>

      <div class="game-lobby-extras space-y-2.5">
      <!-- Garaje de 6 Autos -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between">
          <h3 class="font-display text-xs font-extrabold text-white">🏎️ Garaje Turbo 84</h3>
          <span class="text-[10px] text-amber-300 font-bold">Desbloqueá con Coins o PRO</span>
        </div>
        <div id="tr-garage-grid" class="grid grid-cols-3 gap-1.5"></div>
      </div>

      <!-- Ranking Diario -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-xs font-extrabold text-white">🏆 Top Autopista Hoy</h3>
            <span id="tr-day-label" class="text-[9px] text-slate-400 font-bold">${dayKey}</span>
          </div>
          <div id="tr-lb-scope"></div>
        </div>
        <div id="tr-board-list" class="space-y-1"></div>
      </div>

      ${
        !ctx.state.profile?.isPro
          ? renderProBannerHtml({
              headline: 'Todos los autos desbloqueados · F3nix PRO',
              perk: 'Manejá el Hyper Fénix (365 km/h) gratis y jugá sin anuncios en las 21 apps.',
            })
          : ''
      }
      </div>
    </div>
  `;

  bindShopTriggers(container, ctx);

  const q = (s) => container.querySelector(s);
  const canvas = q('#tr-canvas');
  const c2d = canvas.getContext('2d');

  // Escalado Retina nítido
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  c2d.scale(dpr, dpr);

  function addFloatText(x, y, text, color = '#FDE047') {
    floatTexts.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
  }

  function spawnSparks(x, y, color = '#FDE047', count = 10) {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 170;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2 + Math.random() * 2.5,
        color,
        life: 0.35 + Math.random() * 0.25,
      });
    }
  }

  function resetRun() {
    const car = activeCar();
    player.x = LANE_CENTERS[1] + LANE_W * 0.5;
    player.vx = 0;
    player.tilt = 0;
    player.speed = 155;
    player.fuel = 100;
    player.nitro = 45;
    player.nitroActive = false;
    player.jumpZ = 0;
    player.jumpVz = 0;
    player.spinTimer = 0;
    player.invulnTimer = 1.2;

    score = 0;
    distanceM = 0;
    nextCheckpointM = 1000;
    nearMisses = 0;
    combo = 1;
    comboTimer = 0;
    shakeTimer = 0;
    usedRevive = false;
    lastBiomeIdx = 0;

    traffic = [];
    hazards = [];
    particles = [];
    skids = [];
    floatTexts = [];
    spawnTrafficCd = 0.7;
    spawnHazardCd = 3.2;
    spawnFuelCd = 5.0;

    q('#tr-biome-pill').textContent = BIOMES[0].name;
    q('#tr-score-hud').textContent = '0';
    q('#tr-dist-hud').textContent = '0m';
    q('#tr-speed-hud').textContent = String(Math.round(player.speed));
    q('#tr-combo-hud').classList.add('hidden');
    if (car.style === 'hyper') player.nitro = 65;
  }

  function startRun() {
    soundEngine.unlock();
    soundEngine.play('go');
    triggerHaptic('medium');
    resetRun();
    phase = 'playing';
    q('#tr-root')?.classList.add('game-shell-playing');
    q('#tr-overlay-ready').classList.add('hidden');
    q('#tr-overlay-over').classList.add('hidden');
    q('#tr-overlay-pause').classList.add('hidden');
    q('#tr-pause-btn').classList.remove('hidden');
    q('#tr-pause-btn').textContent = '⏸';
    lastTs = performance.now();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function setPaused(nextPaused) {
    if (nextPaused && phase === 'playing') {
      phase = 'paused';
      soundEngine.stopEngineSound();
      q('#tr-overlay-pause').classList.remove('hidden');
      q('#tr-pause-btn').textContent = '▶';
    } else if (!nextPaused && phase === 'paused') {
      phase = 'playing';
      q('#tr-overlay-pause').classList.add('hidden');
      q('#tr-pause-btn').textContent = '⏸';
      lastTs = performance.now();
    }
  }

  function endRun(reason) {
    phase = 'gameover';
    q('#tr-root')?.classList.remove('game-shell-playing');
    q('#tr-pause-btn').classList.add('hidden');
    q('#tr-overlay-pause').classList.add('hidden');
    crashReason = reason;
    soundEngine.stopEngineSound();
    soundEngine.play('crash');
    triggerHaptic('error');
    shakeTimer = 0.4;
    spawnSparks(player.x, player.y, '#F97316', 24);
    spawnSparks(player.x, player.y, '#FDE047', 14);

    const finalScore = Math.round(score);
    const finalDist = Math.round(distanceM);
    q('#tr-over-reason').textContent = reason;
    q('#tr-over-score').textContent = formatNum(finalScore);
    q('#tr-over-meta').textContent = `${formatNum(finalDist)}m · ${nearMisses} finitos · guardando...`;
    q('#tr-revive-btn').classList.toggle('hidden', usedRevive);
    q('#tr-double-btn').classList.add('hidden');
    q('#tr-overlay-over').classList.remove('hidden');

    api
      .submitTurboRun({
        score: finalScore,
        distance: finalDist,
        nearMisses,
        carId: activeCar().id,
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
          q('#tr-best-hud').textContent = formatNum(myBestScore);
          if (finalScore >= 2500) launchConfetti({ particleCount: 40 });
        }
        q('#tr-over-meta').textContent = `${formatNum(finalDist)}m · ${nearMisses} finitos · +${res.coinsAward || 0} ⚡`;
        attachDoubleRewardButton(q('#tr-double-btn'), ctx, {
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
    const btn = q('#tr-revive-btn');
    btn.disabled = true;
    try {
      await ctx.watchRewardedAd('revive');
      usedRevive = true;
      traffic = traffic.filter((t) => Math.abs(t.y - player.y) > 170);
      hazards = hazards.filter((h) => Math.abs(h.y - player.y) > 140);
      player.fuel = 100;
      player.nitro = Math.max(player.nitro, 60);
      player.speed = 195;
      player.spinTimer = 0;
      player.invulnTimer = 2.4;
      phase = 'playing';
      q('#tr-root')?.classList.add('game-shell-playing');
      q('#tr-overlay-over').classList.add('hidden');
      q('#tr-pause-btn').classList.remove('hidden');
      q('#tr-pause-btn').textContent = '⏸';
      soundEngine.play('powerup');
      lastTs = performance.now();
    } catch (err) {
      ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
    } finally {
      btn.disabled = false;
    }
  }

  function spawnTrafficVehicle() {
    // Evitar bloquear los 4 carriles a la vez: verificar carriles ocupados cerca de y=-60
    const blockedLanes = new Set(
      traffic.filter((t) => t.y < 115).map((t) => t.lane)
    );
    if (blockedLanes.size >= 3) return;

    const freeLanes = [0, 1, 2, 3].filter((l) => !blockedLanes.has(l));
    const lane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
    const pal = TRAFFIC_PALETTES[Math.floor(Math.random() * TRAFFIC_PALETTES.length)];
    const isTruck = pal.type === 'truck';
    const w = isTruck ? 34 : 28;
    const h = isTruck ? 86 : 50;
    const baseSpeed = isTruck ? 95 + Math.random() * 25 : 120 + Math.random() * 75;

    // 25% de los autos cambian de carril avisando con luz de giro 1.1s antes
    let willShift = !isTruck && distanceM > 350 && Math.random() < 0.28;
    let targetLane = lane;
    if (willShift) {
      const dirs = [];
      if (lane > 0) dirs.push(lane - 1);
      if (lane < LANE_COUNT - 1) dirs.push(lane + 1);
      targetLane = dirs[Math.floor(Math.random() * dirs.length)];
    }

    traffic.push({
      lane,
      targetLane,
      x: LANE_CENTERS[lane],
      y: -h - 20,
      w,
      h,
      speed: baseSpeed,
      body: pal.body,
      accent: pal.accent,
      type: pal.type,
      shiftState: willShift ? 'wait' : 'none', // wait -> blink -> shift -> done
      blinkTimer: 0,
      nearMissed: false,
    });
  }

  function spawnHazard(forceType = null) {
    const lane = Math.floor(Math.random() * LANE_COUNT);
    const type = forceType || (Math.random() < 0.52 ? 'oil' : 'ramp');
    hazards.push({
      type,
      x: LANE_CENTERS[lane],
      y: -45,
      w: type === 'fuel' ? 28 : 38,
      h: type === 'fuel' ? 32 : 44,
      used: false,
    });
  }

  function update(dt) {
    const car = activeCar();
    if (phase !== 'playing') {
      roadScroll = (roadScroll + 150 * dt) % 48;
      return;
    }

    // Progreso de biomas cada 1200m
    const biomeIdx = Math.floor(distanceM / 1200) % BIOMES.length;
    if (biomeIdx !== lastBiomeIdx) {
      lastBiomeIdx = biomeIdx;
      q('#tr-biome-pill').textContent = BIOMES[biomeIdx].name;
      addFloatText(W / 2, H * 0.34, BIOMES[biomeIdx].name, '#38BDF8');
      soundEngine.play('lap');
    }

    // Nitro & Velocidad objetivo
    const wantNitro = holdNitro && player.nitro > 4 && player.spinTimer <= 0;
    if (wantNitro && !player.nitroActive) {
      soundEngine.play('nitro');
      triggerHaptic('medium');
    }
    player.nitroActive = wantNitro;
    if (player.nitroActive) {
      player.nitro = Math.max(0, player.nitro - 28 * dt);
    } else {
      player.nitro = Math.min(100, player.nitro + 3.2 * dt);
    }

    const difficultyTop = Math.min(car.topSpeed, 215 + distanceM * 0.022);
    const targetSpeed = player.nitroActive
      ? car.topSpeed + 55
      : player.spinTimer > 0
        ? Math.max(120, difficultyTop * 0.65)
        : difficultyTop;
    player.speed += (targetSpeed - player.speed) * Math.min(1, dt * (player.nitroActive ? 5.5 : 2.2));

    // Motor sintetizado (se apaga solo si F3nix Radio está sonando!)
    const radioOn = radioEngine.getState().isPlaying;
    soundEngine.setEngineRpm((player.speed - 80) / 300, !radioOn);

    // Distancia, puntaje y nafta
    const pxPerSec = player.speed * 2.15;
    roadScroll = (roadScroll + pxPerSec * dt) % 48;
    const stepM = (player.speed / 3.6) * dt;
    distanceM += stepM;
    score += stepM * (player.nitroActive ? 2.4 : 1.15) * combo;

    // Checkpoint cada 1000m (+32% nafta + bonus)
    if (distanceM >= nextCheckpointM) {
      nextCheckpointM += 1000;
      player.fuel = Math.min(100, player.fuel + 34);
      score += 500;
      soundEngine.play('fuel');
      triggerHaptic('success');
      addFloatText(W / 2, H * 0.42, '🏁 CHECKPOINT +NAFTA +500', '#34D399');
    }

    player.fuel -= 4.35 * car.fuelRate * dt;
    if (player.fuel <= 0) {
      player.fuel = 0;
      endRun('⛽ ¡TE QUEDASTE SIN NAFTA!');
      return;
    }

    // Dirección táctil / botones / teclado
    const steerForce = 310 * car.handling;
    let targetVx = 0;
    if (player.spinTimer > 0) {
      player.spinTimer -= dt;
      targetVx = Math.sin(player.spinTimer * 22) * 145;
    } else if (dragTargetX !== null) {
      const diff = dragTargetX - player.x;
      targetVx = Math.max(-steerForce, Math.min(steerForce, diff * 7.5));
    } else {
      if (holdLeft) targetVx -= steerForce;
      if (holdRight) targetVx += steerForce;
    }

    player.vx += (targetVx - player.vx) * Math.min(1, dt * 13);
    player.x += player.vx * dt;
    player.x = Math.max(ROAD_LEFT + 18, Math.min(ROAD_RIGHT - 18, player.x));
    player.tilt = Math.max(-0.24, Math.min(0.24, player.vx / 950));

    if (Math.abs(player.vx) > 210 && player.jumpZ <= 0) {
      skids.push({ x: player.x - 10, y: player.y + 18, life: 0.45 });
      skids.push({ x: player.x + 10, y: player.y + 18, life: 0.45 });
    }

    // Salto de rampa
    if (player.jumpZ > 0 || player.jumpVz > 0) {
      player.jumpZ += player.jumpVz * dt;
      player.jumpVz -= 130 * dt;
      if (player.jumpZ <= 0) {
        player.jumpZ = 0;
        player.jumpVz = 0;
        spawnSparks(player.x, player.y + 20, '#E2E8F0', 6);
      }
    }

    if (player.invulnTimer > 0) player.invulnTimer -= dt;
    if (shakeTimer > 0) shakeTimer -= dt;
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 1;
    }

    // Spawns
    spawnTrafficCd -= dt;
    if (spawnTrafficCd <= 0) {
      spawnTrafficVehicle();
      const baseCd = Math.max(0.42, 1.05 - distanceM * 0.00012);
      spawnTrafficCd = baseCd + Math.random() * 0.35;
    }

    spawnHazardCd -= dt;
    if (spawnHazardCd <= 0) {
      spawnHazard();
      spawnHazardCd = 4.2 + Math.random() * 3.0;
    }

    spawnFuelCd -= dt;
    if (spawnFuelCd <= 0 || (player.fuel < 38 && spawnFuelCd < 2.2)) {
      spawnHazard('fuel');
      spawnFuelCd = 7.2 + Math.random() * 2.5;
    }

    // Actualizar objetos de pista (aceite, rampa, nafta)
    for (let i = hazards.length - 1; i >= 0; i -= 1) {
      const hz = hazards[i];
      hz.y += pxPerSec * dt;
      if (hz.y > H + 60) {
        hazards.splice(i, 1);
        continue;
      }
      if (!hz.used && player.jumpZ < 8) {
        const dx = Math.abs(hz.x - player.x);
        const dy = Math.abs(hz.y - player.y);
        if (dx < hz.w * 0.5 + 12 && dy < hz.h * 0.5 + 18) {
          hz.used = true;
          if (hz.type === 'fuel') {
            player.fuel = Math.min(100, player.fuel + 34);
            score += 200;
            soundEngine.play('fuel');
            triggerHaptic('success');
            addFloatText(hz.x, hz.y - 10, '⛽ +34% NAFTA', '#34D399');
            hazards.splice(i, 1);
          } else if (hz.type === 'ramp') {
            player.jumpVz = 46;
            score += 250;
            soundEngine.play('jump');
            triggerHaptic('medium');
            addFloatText(player.x, player.y - 24, '🚀 ¡SALTO! +250', '#38BDF8');
          } else if (hz.type === 'oil' && player.invulnTimer <= 0) {
            player.spinTimer = 0.55;
            soundEngine.play('drift');
            triggerHaptic('warning');
            addFloatText(player.x, player.y - 20, '🛢️ ¡DERRAPE!', '#FACC15');
          }
        }
      }
    }

    // Actualizar tráfico + colisiones + combo "Finito" (Near Miss)
    const pHalfW = 13;
    const pHalfH = 23;
    for (let i = traffic.length - 1; i >= 0; i -= 1) {
      const t = traffic[i];
      const relSpeedPx = Math.max(45, (player.speed - t.speed) * 2.15);
      t.y += relSpeedPx * dt;

      // IA justa con luz de giro 1.1s antes de cambiar carril
      if (t.shiftState === 'wait' && t.y > 40 && t.y < H * 0.45) {
        t.shiftState = 'blink';
        t.blinkTimer = 1.1;
      } else if (t.shiftState === 'blink') {
        t.blinkTimer -= dt;
        if (t.blinkTimer <= 0) t.shiftState = 'shift';
      } else if (t.shiftState === 'shift') {
        const destX = LANE_CENTERS[t.targetLane];
        const diff = destX - t.x;
        if (Math.abs(diff) < 2) {
          t.x = destX;
          t.lane = t.targetLane;
          t.shiftState = 'done';
        } else {
          t.x += Math.sign(diff) * 72 * dt;
        }
      }

      if (t.y > H + 110) {
        traffic.splice(i, 1);
        continue;
      }

      const dx = Math.abs(t.x - player.x);
      const dy = Math.abs(t.y - player.y);
      const hitX = t.w * 0.5 + pHalfW - 3;
      const hitY = t.h * 0.5 + pHalfH - 4;

      if (dx < hitX && dy < hitY) {
        if (player.jumpZ > 6 || player.invulnTimer > 0) {
          // Volando por encima o invulnerable
        } else {
          endRun('💥 ¡CHOQUE EN AUTOPISTA!');
          return;
        }
      } else if (
        !t.nearMissed &&
        player.jumpZ <= 4 &&
        player.speed > 165 &&
        dy < hitY + 12 &&
        dx < hitX + 24 &&
        t.y > player.y - 10
      ) {
        t.nearMissed = true;
        nearMisses += 1;
        combo = Math.min(5, combo + 1);
        comboTimer = 3.6;
        const bonus = 120 * combo;
        score += bonus;
        player.nitro = Math.min(100, player.nitro + 18 * car.nitroCharge);
        soundEngine.play('nearmiss', combo);
        triggerHaptic('light');
        const sparkX = player.x + (t.x > player.x ? 15 : -15);
        spawnSparks(sparkX, player.y, '#FDE047', 10);
        addFloatText(player.x, player.y - 28, `⚡ FINITO ×${combo} +${bonus}`, '#FDE047');
      }
    }

    // Partículas, skidmarks y textos flotantes
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = skids.length - 1; i >= 0; i -= 1) {
      skids[i].y += pxPerSec * dt;
      skids[i].life -= dt;
      if (skids[i].life <= 0) skids.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i -= 1) {
      floatTexts[i].y -= 48 * dt;
      floatTexts[i].life -= dt;
      if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
    }

    // Actualizar HUD ligero
    q('#tr-score-hud').textContent = formatNum(Math.round(score));
    q('#tr-dist-hud').textContent = `${formatNum(Math.round(distanceM))}m`;
    q('#tr-speed-hud').textContent = String(Math.round(player.speed));
    q('#tr-fuel-txt').textContent = `${Math.round(player.fuel)}%`;
    q('#tr-fuel-bar').style.width = `${Math.max(0, player.fuel)}%`;
    q('#tr-nitro-txt').textContent = `${Math.round(player.nitro)}%`;
    q('#tr-nitro-bar').style.width = `${Math.max(0, player.nitro)}%`;
    const comboEl = q('#tr-combo-hud');
    comboEl.classList.toggle('hidden', combo <= 1);
    comboEl.textContent = `×${combo}`;
  }

  function drawCarSprite(x, y, w, h, { body, accent, stripe = '#fff', style = 'gt', tilt = 0, isPlayer = false, scale = 1, nitro = false, blinkDir = 0, nowMs = 0 }) {
    c2d.save();
    c2d.translate(x, y);
    c2d.rotate(tilt);
    c2d.scale(scale, scale);

    // Sombra dinámica
    c2d.fillStyle = 'rgba(0,0,0,0.45)';
    c2d.beginPath();
    c2d.roundRect(-w / 2 + 3, -h / 2 + 5, w, h, 7);
    c2d.fill();

    // Conos de faros en modo nocturno / jugador
    if (isPlayer) {
      const grad = c2d.createLinearGradient(0, -h / 2, 0, -h / 2 - 110);
      grad.addColorStop(0, nitro ? 'rgba(56,189,248,0.34)' : 'rgba(254,249,195,0.28)');
      grad.addColorStop(1, 'rgba(254,249,195,0)');
      c2d.fillStyle = grad;
      c2d.beginPath();
      c2d.moveTo(-w * 0.36, -h / 2);
      c2d.lineTo(-w * 1.15, -h / 2 - 110);
      c2d.lineTo(w * 1.15, -h / 2 - 110);
      c2d.lineTo(w * 0.36, -h / 2);
      c2d.closePath();
      c2d.fill();
    }

    // Ruedas sobresalientes (especialmente en F1)
    c2d.fillStyle = '#090B10';
    const wheelW = style === 'f1' ? 6 : 4;
    c2d.fillRect(-w / 2 - wheelW + 1, -h / 2 + 6, wheelW, 12);
    c2d.fillRect(w / 2 - 1, -h / 2 + 6, wheelW, 12);
    c2d.fillRect(-w / 2 - wheelW + 1, h / 2 - 17, wheelW, 13);
    c2d.fillRect(w / 2 - 1, h / 2 - 17, wheelW, 13);

    // Carrocería principal
    c2d.fillStyle = body;
    c2d.beginPath();
    c2d.roundRect(-w / 2, -h / 2, w, h, style === 'f1' ? 9 : 6);
    c2d.fill();

    // Franja racing central
    c2d.fillStyle = stripe;
    c2d.fillRect(-3, -h / 2 + 2, 6, h - 4);

    // Parabrisas / cabina
    c2d.fillStyle = '#0F172A';
    c2d.beginPath();
    c2d.roundRect(-w * 0.36, -h * 0.16, w * 0.72, h * 0.36, 4);
    c2d.fill();
    c2d.fillStyle = 'rgba(255,255,255,0.22)';
    c2d.fillRect(-w * 0.3, -h * 0.14, w * 0.6, 3);

    // Alerón trasero / cabina camión
    if (style === 'truck') {
      c2d.fillStyle = '#E2E8F0';
      c2d.fillRect(-w / 2 + 2, -h / 2 + 20, w - 4, h - 24);
      c2d.fillStyle = 'rgba(15,23,42,0.16)';
      c2d.fillRect(-w / 2 + 4, -h / 2 + 24, w - 8, h - 32);
    } else {
      c2d.fillStyle = accent;
      c2d.fillRect(-w / 2 - 1, h / 2 - 6, w + 2, 4);
    }

    // Balizas policía en Interceptor
    if (style === 'police') {
      const flash = Math.floor(nowMs / 130) % 2 === 0;
      c2d.fillStyle = flash ? '#EF4444' : '#38BDF8';
      c2d.fillRect(-w * 0.34, -2, w * 0.34, 4);
      c2d.fillStyle = flash ? '#38BDF8' : '#EF4444';
      c2d.fillRect(0, -2, w * 0.34, 4);
    }

    // Luces delanteras y traseras
    c2d.fillStyle = '#FEF08A';
    c2d.fillRect(-w / 2 + 3, -h / 2, 5, 3);
    c2d.fillRect(w / 2 - 8, -h / 2, 5, 3);
    c2d.fillStyle = '#F43F5E';
    c2d.fillRect(-w / 2 + 3, h / 2 - 2, 6, 3);
    c2d.fillRect(w / 2 - 9, h / 2 - 2, 6, 3);

    // Luz de giro ámbar telegrafiada (tráfico inteligente)
    if (blinkDir !== 0 && Math.floor(nowMs / 140) % 2 === 0) {
      c2d.fillStyle = '#FBBF24';
      const bx = blinkDir < 0 ? -w / 2 - 3 : w / 2 - 2;
      c2d.fillRect(bx, -h / 2 + 3, 5, 6);
      c2d.fillRect(bx, h / 2 - 9, 5, 6);
    }

    // Llama de Nitro por el escape
    if (isPlayer && nitro) {
      const fLen = 14 + Math.random() * 14;
      c2d.fillStyle = '#38BDF8';
      c2d.beginPath();
      c2d.moveTo(-7, h / 2 + 1);
      c2d.lineTo(-4, h / 2 + fLen);
      c2d.lineTo(-1, h / 2 + 1);
      c2d.moveTo(1, h / 2 + 1);
      c2d.lineTo(4, h / 2 + fLen);
      c2d.lineTo(7, h / 2 + 1);
      c2d.fill();
      c2d.fillStyle = '#FDE047';
      c2d.fillRect(-5, h / 2 + 1, 3, 6);
      c2d.fillRect(2, h / 2 + 1, 3, 6);
    }

    c2d.restore();
  }

  function render(nowMs) {
    const biome = BIOMES[Math.floor(distanceM / 1200) % BIOMES.length];
    const car = activeCar();

    c2d.save();
    if (shakeTimer > 0) {
      c2d.translate((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
    }

    // Banquinas / paisajes laterales
    c2d.fillStyle = biome.shoulderLeft || biome.shoulder;
    c2d.fillRect(0, 0, ROAD_LEFT, H);
    c2d.fillStyle = biome.shoulder;
    c2d.fillRect(ROAD_RIGHT, 0, W - ROAD_RIGHT, H);

    // Olas animadas en Costa Atardecer
    if (biome.prop === 'palm') {
      c2d.fillStyle = 'rgba(255,255,255,0.22)';
      for (let y = (roadScroll * 1.2) % 48; y < H; y += 48) {
        c2d.fillRect(8, y, 22, 3);
        c2d.fillRect(28, y + 20, 18, 2);
      }
    }

    // Asfalto con textura sutil
    c2d.fillStyle = biome.asphalt;
    c2d.fillRect(ROAD_LEFT, 0, ROAD_W, H);
    c2d.fillStyle = biome.asphaltAlt;
    for (let y = roadScroll - 48; y < H; y += 48) {
      c2d.fillRect(ROAD_LEFT, y, ROAD_W, 24);
    }

    // Pianos laterales rojo/blanco o neón
    const curbH = 24;
    for (let y = roadScroll - 48; y < H + curbH; y += curbH) {
      const alt = Math.floor((y - roadScroll + 4800) / curbH) % 2 === 0;
      c2d.fillStyle = alt ? biome.curbA : biome.curbB;
      c2d.fillRect(ROAD_LEFT - 7, y, 7, curbH);
      c2d.fillRect(ROAD_RIGHT, y, 7, curbH);
    }

    // Líneas divisorias de carriles
    c2d.fillStyle = biome.line;
    for (let l = 1; l < LANE_COUNT; l += 1) {
      const lx = ROAD_LEFT + l * LANE_W - 1.5;
      for (let y = roadScroll - 48; y < H; y += 48) {
        c2d.fillRect(lx, y, 3, 22);
      }
    }

    // Elementos decorativos de banquina (faroles, palmeras, pilares, cactus)
    for (let y = (roadScroll * 2) % 96 - 48; y < H + 48; y += 96) {
      if (biome.prop === 'lamp') {
        c2d.fillStyle = '#334155';
        c2d.fillRect(22, y, 6, 6);
        c2d.fillRect(W - 28, y, 6, 6);
        c2d.fillStyle = 'rgba(56,189,248,0.22)';
        c2d.beginPath();
        c2d.arc(25, y + 3, 18, 0, Math.PI * 2);
        c2d.arc(W - 25, y + 3, 18, 0, Math.PI * 2);
        c2d.fill();
      } else if (biome.prop === 'palm') {
        c2d.fillStyle = '#15803D';
        c2d.beginPath();
        c2d.arc(W - 26, y, 14, 0, Math.PI * 2);
        c2d.fill();
        c2d.fillStyle = '#22C55E';
        c2d.beginPath();
        c2d.arc(W - 24, y - 3, 8, 0, Math.PI * 2);
        c2d.fill();
      } else if (biome.prop === 'pillar') {
        c2d.fillStyle = '#64748B';
        c2d.fillRect(36, y, 12, 16);
        c2d.fillRect(W - 48, y, 12, 16);
        c2d.fillStyle = '#FACC15';
        c2d.fillRect(40, y + 4, 4, 8);
        c2d.fillRect(W - 44, y + 4, 4, 8);
      } else {
        c2d.fillStyle = '#166534';
        c2d.fillRect(22, y - 6, 6, 16);
        c2d.fillRect(W - 28, y - 6, 6, 16);
      }
    }

    // Marcas de goma en asfalto
    skids.forEach((sk) => {
      c2d.fillStyle = `rgba(0,0,0,${Math.min(0.45, sk.life)})`;
      c2d.fillRect(sk.x - 2, sk.y, 4, 10);
    });

    // Obstáculos y pickups (aceite, rampa, bidón nafta)
    hazards.forEach((hz) => {
      if (hz.type === 'oil') {
        c2d.fillStyle = '#090B12';
        c2d.beginPath();
        c2d.ellipse(hz.x, hz.y, 18, 13, 0.2, 0, Math.PI * 2);
        c2d.fill();
        c2d.strokeStyle = 'rgba(168,85,247,0.45)';
        c2d.lineWidth = 1.5;
        c2d.stroke();
      } else if (hz.type === 'ramp') {
        c2d.fillStyle = '#FACC15';
        c2d.fillRect(hz.x - 19, hz.y - 20, 38, 40);
        c2d.fillStyle = '#0F172A';
        c2d.fillRect(hz.x - 19, hz.y - 12, 38, 6);
        c2d.fillRect(hz.x - 19, hz.y + 4, 38, 6);
        c2d.fillStyle = '#EF4444';
        c2d.beginPath();
        c2d.moveTo(hz.x, hz.y - 18);
        c2d.lineTo(hz.x - 10, hz.y - 4);
        c2d.lineTo(hz.x + 10, hz.y - 4);
        c2d.closePath();
        c2d.fill();
      } else if (hz.type === 'fuel') {
        const pulse = 1 + Math.sin(nowMs / 130) * 0.08;
        c2d.save();
        c2d.translate(hz.x, hz.y);
        c2d.scale(pulse, pulse);
        c2d.fillStyle = '#10B981';
        c2d.beginPath();
        c2d.roundRect(-12, -14, 24, 28, 5);
        c2d.fill();
        c2d.strokeStyle = '#A7F3D0';
        c2d.lineWidth = 2;
        c2d.stroke();
        c2d.fillStyle = '#FFFFFF';
        c2d.font = 'bold 12px Inter, sans-serif';
        c2d.textAlign = 'center';
        c2d.fillText('⛽', 0, 5);
        c2d.restore();
      }
    });

    // Tráfico
    traffic.forEach((t) => {
      const blinkDir = t.shiftState === 'blink' ? Math.sign(t.targetLane - t.lane) : 0;
      drawCarSprite(t.x, t.y, t.w, t.h, {
        body: t.body,
        accent: t.accent,
        stripe: 'rgba(255,255,255,0.22)',
        style: t.type,
        blinkDir,
        nowMs,
      });
    });

    // Auto del jugador (con escala y parpadeo si invulnerable / saltando)
    const invBlink = player.invulnTimer > 0 && Math.floor(nowMs / 90) % 2 === 0;
    if (!invBlink) {
      const jumpScale = 1 + player.jumpZ * 0.014;
      drawCarSprite(player.x, player.y - player.jumpZ * 0.7, 30, 52, {
        body: car.body,
        accent: car.accent,
        stripe: car.stripe,
        style: car.style,
        tilt: player.spinTimer > 0 ? player.spinTimer * 10 : player.tilt,
        isPlayer: true,
        scale: jumpScale,
        nitro: player.nitroActive,
        nowMs,
      });
    }

    // Líneas de velocidad cuando Nitro está activo
    if (player.nitroActive) {
      c2d.strokeStyle = 'rgba(56,189,248,0.38)';
      c2d.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const sx = ROAD_LEFT + Math.random() * ROAD_W;
        const sy = Math.random() * H;
        c2d.beginPath();
        c2d.moveTo(sx, sy);
        c2d.lineTo(sx, sy + 42);
        c2d.stroke();
      }
    }

    // Partículas
    particles.forEach((pt) => {
      c2d.globalAlpha = Math.max(0, pt.life * 2);
      c2d.fillStyle = pt.color;
      c2d.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    });
    c2d.globalAlpha = 1;

    // Textos flotantes arcade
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

    // Tinte ambiental sutil del bioma
    c2d.fillStyle = biome.ambient;
    c2d.fillRect(0, 0, W, H);
    c2d.restore();
  }

  function loop(ts) {
    if (unmounted) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - (lastTs || ts)) / 1000));
    lastTs = ts;
    if (phase !== 'paused') update(dt);
    render(ts);
    rafId = requestAnimationFrame(loop);
  }

  function renderGarage() {
    const grid = q('#tr-garage-grid');
    if (!grid) return;
    const p = ctx.state.profile || {};
    const unlocked = new Set(p.turboUnlocked || ['gt84']);
    const equipped = p.turboCar || 'gt84';

    grid.innerHTML = cars
      .map((c) => {
        const owned = unlocked.has(c.id) || c.priceCoins === 0 || (p.isPro && c.proFree);
        const active = equipped === c.id;
        return `
          <button type="button" data-turbo-car="${c.id}"
            class="p-2 rounded-xl border text-center transition active:scale-95 space-y-1 ${
              active
                ? 'bg-orange-500/20 border-orange-400/65 shadow'
                : 'bg-tg-bg/75 border-white/8 hover:bg-tg-card-hover'
            }">
            <div class="w-8 h-4 mx-auto rounded-full border border-white/25" style="background:linear-gradient(90deg,${c.body},${c.accent})"></div>
            <p class="text-[10px] font-extrabold text-white truncate">${escapeHTML(c.name)}</p>
            <p class="text-[9px] font-bold ${active ? 'text-orange-200' : owned ? 'text-emerald-300' : 'text-amber-300'} truncate">
              ${active ? '✓ Activo' : owned ? c.tag : `⚡ ${c.priceCoins}`}
            </p>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-turbo-car]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        const carObj = cars.find((c) => c.id === btn.dataset.turboCar);
        try {
          const res = await api.selectTurboCar(btn.dataset.turboCar);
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
            ctx.showToast(err.message || 'No tenés suficientes Coins', '⚡');
          }
        }
      });
    });
  }

  function renderLeaderboard() {
    const scopeBox = q('#tr-lb-scope');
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
    const list = q('#tr-board-list');
    if (!list) return;
    const rows = lbScope === 'group' ? groupLeaderboard : leaderboard;
    if (!rows.length) {
      list.innerHTML =
        lbScope === 'group'
          ? `<p class="text-[11px] text-slate-400 text-center py-2">${
              hasGroup
                ? 'Nadie de tu grupo corrió hoy todavía. ¡Sé el primero!'
                : 'Abrí Turbo Rush desde un grupo de Telegram para competir contra tus amigos.'
            }</p>`
          : '<p class="text-[11px] text-slate-400 text-center py-2">Sé el primero en marcar récord hoy en la autopista.</p>';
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
          <span class="font-black text-orange-300 tabular-nums shrink-0">${formatNum(r.score)} pts · ${formatNum(r.distance)}m</span>
        </div>
      `
      )
      .join('');
  }

  // Controles táctiles de botones y arrastre en Canvas
  function bindHoldButton(btn, onChange) {
    const down = (e) => {
      e.preventDefault();
      dragTargetX = null;
      onChange(true);
    };
    const up = () => onChange(false);
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  }

  bindHoldButton(q('#tr-btn-left'), (v) => { holdLeft = v; });
  bindHoldButton(q('#tr-btn-right'), (v) => { holdRight = v; });
  bindHoldButton(q('#tr-btn-nitro'), (v) => { holdNitro = v; });

  canvas.addEventListener('pointerdown', (e) => {
    if (phase !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    dragTargetX = ((e.clientX - rect.left) / rect.width) * W;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (phase !== 'playing' || e.buttons === 0) return;
    const rect = canvas.getBoundingClientRect();
    dragTargetX = ((e.clientX - rect.left) / rect.width) * W;
  });
  canvas.addEventListener('pointerup', () => { dragTargetX = null; });
  canvas.addEventListener('pointercancel', () => { dragTargetX = null; });

  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { holdLeft = true; dragTargetX = null; }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { holdRight = true; dragTargetX = null; }
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      if (phase === 'playing') e.preventDefault();
      holdNitro = true;
    }
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (phase === 'playing' || phase === 'paused')) {
      e.preventDefault();
      setPaused(phase === 'playing');
    }
  };
  const onVisChange = () => {
    if (document.hidden && phase === 'playing') setPaused(true);
  };
  const onKeyUp = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') holdLeft = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') holdRight = false;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') holdNitro = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('visibilitychange', onVisChange);

  q('#tr-start-btn').addEventListener('click', startRun);
  q('#tr-retry-btn').addEventListener('click', startRun);
  q('#tr-pause-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(phase === 'playing'); });
  q('#tr-resume-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(false); });
  q('#tr-restart-pause-btn').addEventListener('click', startRun);
  q('#tr-revive-btn').addEventListener('click', handleRevive);
  q('#tr-share-btn').addEventListener('click', async () => {
    soundEngine.play('click');
    const shareUrl = buildAppShareUrl({
      startParam: 'turbo',
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
      fallbackQuery: { app: 'turbo' },
    });
    const text = `🏎️ Turbo Rush 84: hice ${formatNum(Math.round(score))} pts (${formatNum(Math.round(distanceM))}m y ${nearMisses} finitos) a 360 km/h. ¿Me ganás? 👇`;
    await copyToClipboard(`${text}\n${shareUrl}`);
    shareViaTelegram({ shareUrl, text });
  });

  renderGarage();
  renderLeaderboard();
  api
    .getTurboToday(ctx.state.tgCtx?.chatInstance)
    .then((res) => {
      if (unmounted) return;
      dayKey = res.dayKey || dayKey;
      if (Array.isArray(res.cars) && res.cars.length) cars = res.cars;
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup || ctx.state.tgCtx?.chatInstance);
      myBestScore = res.myBest?.score || 0;
      q('#tr-best-hud').textContent = formatNum(myBestScore);
      q('#tr-day-label').textContent = dayKey;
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
