/**
 * Módulo #10 de F3nix Hub: 🏁 APEX GP 90 (Estilo Retro Racing / Super Arcade Racing Top-Down).
 * - 6 Circuitos Diarios rotativos con pianos rojo/blanco, marcas de derrape persistentes y minimapa.
 * - Física real de Drift (derrape en curvas + salida con Mini-Turbo) + semáforo F1 clásico.
 * - Fantasmas reales de tus amigos corriendo en vivo en la misma pista (tipo Trackmania 2D).
 * - Escuderías desbloqueables + Reintento con Turbo de Largada + x2 Coins (Adsgram / PRO).
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { radioEngine } from '../../core/radioEngine.js';
import { launchConfetti } from '../../confetti.js';
import { escapeHTML } from '../../core/utils.js';
import {
  attachDoubleRewardButton,
  renderProBannerHtml,
  bindShopTriggers,
  showQuickCoinsPrompt,
  renderLeaderboardScopeToggleHtml,
} from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const VIEW_W = 360;
const VIEW_H = 420;
const WORLD_W = 1200;
const WORLD_H = 900;
const TRACK_HALF_W = 52;
const TOTAL_LAPS = 3;

const CIRCUITS = [
  {
    name: '🇮🇹 Monza Retro GP',
    grassA: '#134E2E',
    grassB: '#165B36',
    points: [
      [340, 740], [840, 740], [1020, 620], [1020, 320],
      [860, 175], [640, 260], [450, 170], [210, 250], [180, 560],
    ],
  },
  {
    name: '🇧🇷 Interlagos S-Curves',
    grassA: '#14532D',
    grassB: '#166534',
    points: [
      [320, 750], [880, 750], [1030, 560], [840, 440],
      [980, 240], [680, 160], [490, 360], [250, 220], [160, 520],
    ],
  },
  {
    name: '🇲🇨 Mónaco Nocturno',
    grassA: '#0F293A',
    grassB: '#13344A',
    points: [
      [300, 740], [780, 740], [1010, 650], [990, 430],
      [740, 400], [860, 195], [520, 160], [230, 220], [340, 460], [175, 590],
    ],
  },
  {
    name: '🇬🇧 Silverstone Speed',
    grassA: '#164E35',
    grassB: '#1B5E40',
    points: [
      [340, 755], [900, 740], [1040, 480], [920, 210],
      [620, 170], [450, 300], [240, 190], [160, 430], [210, 640],
    ],
  },
  {
    name: '🇦🇷 Buenos Aires #9',
    grassA: '#1A4D2E',
    grassB: '#1E5A36',
    points: [
      [340, 745], [860, 745], [1030, 580], [920, 360],
      [680, 450], [580, 190], [280, 190], [170, 390], [220, 620],
    ],
  },
  {
    name: '🇯🇵 Suzuka Drift GP',
    grassA: '#154C34',
    grassB: '#19593D',
    points: [
      [320, 745], [860, 745], [1025, 590], [880, 390],
      [1010, 210], [690, 170], [440, 330], [260, 185], [165, 450],
    ],
  },
];

const DEFAULT_CARS = [
  { id: 'red90', name: 'Scuderia 90', tag: 'Clásico', priceCoins: 0, body: '#DC2626', wing: '#111827', accent: '#FACC15', topSpeed: 1.0, grip: 1.0, driftBoost: 1.0 },
  { id: 'senna', name: 'MP4 Turbo', tag: '+Agilidad', priceCoins: 150, body: '#F8FAFC', wing: '#EF4444', accent: '#EF4444', topSpeed: 1.02, grip: 1.08, driftBoost: 1.05 },
  { id: 'williams', name: 'Blue Aero 92', tag: '+Velocidad', priceCoins: 250, body: '#2563EB', wing: '#FACC15', accent: '#FFFFFF', topSpeed: 1.05, grip: 1.04, driftBoost: 1.06 },
  { id: 'lotus', name: 'Black Gold 86', tag: '+Drift Boost', priceCoins: 400, body: '#111827', wing: '#F59E0B', accent: '#FBBF24', topSpeed: 1.04, grip: 1.07, driftBoost: 1.14 },
  { id: 'fenix_f1', name: 'F3nix Hyper GP', tag: 'PRO · Tope', priceCoins: 800, body: '#06B6D4', wing: '#F97316', accent: '#FDE047', topSpeed: 1.07, grip: 1.1, driftBoost: 1.18 },
];

function formatMs(ms) {
  const safe = Math.max(0, Math.round(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function hashDayIndex(dayKey, len) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dayKey.length; i += 1) {
    h ^= dayKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % len;
}

// Interpolación Catmull-Rom cerrada para curvas suaves de circuito
function buildSmoothSpline(controlPts, samplesPerSeg = 22) {
  const n = controlPts.length;
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = controlPts[(i - 1 + n) % n];
    const p1 = controlPts[i];
    const p2 = controlPts[(i + 1) % n];
    const p3 = controlPts[(i + 2) % n];

    for (let s = 0; s < samplesPerSeg; s += 1) {
      const t = s / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      pts.push({ x, y });
    }
  }
  return pts;
}

function renderTrackOffscreen(circuit, spline) {
  const off = document.createElement('canvas');
  off.width = WORLD_W;
  off.height = WORLD_H;
  const g = off.getContext('2d');

  // Césped con franjas tipo estadio
  g.fillStyle = circuit.grassA;
  g.fillRect(0, 0, WORLD_W, WORLD_H);
  g.fillStyle = circuit.grassB;
  for (let y = 0; y < WORLD_H; y += 36) {
    g.fillRect(0, y, WORLD_W, 18);
  }

  const tracePath = () => {
    g.beginPath();
    spline.forEach((p, idx) => {
      if (idx === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    });
    g.closePath();
  };

  // Grava / escapatoria exterior
  g.lineJoin = 'round';
  g.lineCap = 'round';
  tracePath();
  g.strokeStyle = 'rgba(214, 188, 146, 0.35)';
  g.lineWidth = TRACK_HALF_W * 2 + 34;
  g.stroke();

  // Pianos rojo y blanco (curbs clásicos de F1)
  tracePath();
  g.strokeStyle = '#FFFFFF';
  g.lineWidth = TRACK_HALF_W * 2 + 12;
  g.stroke();

  tracePath();
  g.strokeStyle = '#DC2626';
  g.setLineDash([18, 18]);
  g.lineWidth = TRACK_HALF_W * 2 + 12;
  g.stroke();
  g.setLineDash([]);

  // Asfalto principal
  tracePath();
  g.strokeStyle = '#1E2430';
  g.lineWidth = TRACK_HALF_W * 2;
  g.stroke();

  // Traza de caucho sutil + línea central discontinua
  tracePath();
  g.strokeStyle = 'rgba(15, 19, 28, 0.45)';
  g.lineWidth = TRACK_HALF_W * 1.15;
  g.stroke();

  tracePath();
  g.strokeStyle = 'rgba(255,255,255,0.18)';
  g.setLineDash([14, 22]);
  g.lineWidth = 2;
  g.stroke();
  g.setLineDash([]);

  // Línea de Meta a cuadros en spline[0]
  const p0 = spline[0];
  const p1 = spline[1];
  const startAngle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  g.save();
  g.translate(p0.x, p0.y);
  g.rotate(startAngle);
  const rows = 10;
  const cell = (TRACK_HALF_W * 2) / rows;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < 2; c += 1) {
      g.fillStyle = (r + c) % 2 === 0 ? '#FFFFFF' : '#0B0F19';
      g.fillRect(-cell + c * cell, -TRACK_HALF_W + r * cell, cell, cell);
    }
  }
  g.restore();

  // Árboles decorativos seguros fuera de pista
  for (let i = 0; i < 42; i += 1) {
    const tx = 60 + ((i * 277) % (WORLD_W - 120));
    const ty = 60 + ((i * 193) % (WORLD_H - 120));
    let minD = 9999;
    for (let k = 0; k < spline.length; k += 4) {
      const d = Math.hypot(tx - spline[k].x, ty - spline[k].y);
      if (d < minD) minD = d;
    }
    if (minD > TRACK_HALF_W + 46) {
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.beginPath();
      g.arc(tx + 4, ty + 5, 16, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0F5132';
      g.beginPath();
      g.arc(tx, ty, 15, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#198754';
      g.beginPath();
      g.arc(tx - 3, ty - 3, 9, 0, Math.PI * 2);
      g.fill();
    }
  }

  return off;
}

export function mountApexApp(container, ctx) {
  let dayKey = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  let circuit = CIRCUITS[hashDayIndex(dayKey, CIRCUITS.length)];
  let spline = buildSmoothSpline(circuit.points, 22);
  let trackCanvas = renderTrackOffscreen(circuit, spline);
  let skidCanvas = document.createElement('canvas');
  skidCanvas.width = WORLD_W;
  skidCanvas.height = WORLD_H;
  let skidCtx = skidCanvas.getContext('2d');

  let cars = DEFAULT_CARS;
  let leaderboard = [];
  let groupLeaderboard = [];
  let hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
  let lbScope = 'global';
  let ghosts = [];
  let myBestMs = null;

  let phase = 'ready'; // ready | countdown | racing | paused | finished
  let countdownTimer = 0;
  let lastBeepStage = 0;
  let launchTurboArmed = false;
  let rafId = null;
  let lastTs = 0;
  let unmounted = false;

  // Controles
  let holdLeft = false;
  let holdRight = false;
  let holdDrift = false;

  // Física del auto
  const carState = {
    x: spline[0].x,
    y: spline[0].y,
    angle: Math.atan2(spline[1].y - spline[0].y, spline[1].x - spline[0].x),
    vx: 0,
    vy: 0,
    speed: 0,
    driftCharge: 0,
    boostTimer: 0,
    drifting: false,
    offRoad: false,
  };

  let lap = 1;
  let maxGateReached = 0; // 0 -> 1 (25%) -> 2 (50%) -> 3 (75%)
  let raceElapsedMs = 0;
  let lapStartMs = 0;
  let bestLapMs = Infinity;
  let recordedFrames = [];
  let nextRecordMs = 0;
  let smokeParticles = [];

  function activeCar() {
    const id = ctx.state.profile?.apexCar || 'red90';
    return cars.find((c) => c.id === id) || cars[0];
  }

  function rebuildCircuitForDay(newDayKey) {
    dayKey = newDayKey;
    circuit = CIRCUITS[hashDayIndex(dayKey, CIRCUITS.length)];
    spline = buildSmoothSpline(circuit.points, 22);
    trackCanvas = renderTrackOffscreen(circuit, spline);
    skidCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    const titleEl = container.querySelector('#ap-circuit-name');
    if (titleEl) titleEl.textContent = circuit.name;
    resetCarToGrid();
  }

  function resetCarToGrid() {
    const p0 = spline[0];
    const p1 = spline[1];
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    // Posicionar justo detrás de la línea de meta
    carState.x = p0.x - Math.cos(ang) * 24;
    carState.y = p0.y - Math.sin(ang) * 24;
    carState.angle = ang;
    carState.vx = 0;
    carState.vy = 0;
    carState.speed = 0;
    carState.driftCharge = 0;
    carState.boostTimer = 0;
    carState.drifting = false;
    carState.offRoad = false;

    lap = 1;
    maxGateReached = 0;
    raceElapsedMs = 0;
    lapStartMs = 0;
    bestLapMs = Infinity;
    recordedFrames = [];
    nextRecordMs = 0;
    smokeParticles = [];
    skidCtx.clearRect(0, 0, WORLD_W, WORLD_H);
  }

  container.innerHTML = `
    <div id="ap-root" class="screen-enter flex-1 flex flex-col gap-2">
      <!-- Telemetría Superior GP -->
      <div class="glass-apex rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <p id="ap-circuit-name" class="text-[10px] font-black uppercase tracking-wider text-yellow-300 truncate">
            ${escapeHTML(circuit.name)}
          </p>
          <div class="flex items-center gap-2 mt-0.5 text-xs font-extrabold text-white tabular-nums">
            <span>VUELTA <strong id="ap-lap-hud" class="text-amber-300">1/${TOTAL_LAPS}</strong></span>
            <span class="text-slate-500">·</span>
            <span id="ap-pos-hud" class="text-emerald-300">POS 1</span>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <div class="text-right">
            <p id="ap-timer-hud" class="font-display text-lg font-black text-white leading-none tabular-nums">
              00:00.000
            </p>
            <p class="text-[9px] font-bold text-slate-400 mt-0.5">
              Récord: <span id="ap-best-hud">--:--.---</span>
            </p>
          </div>
          <button id="ap-pause-btn" type="button" aria-label="Pausar"
            class="hidden w-8 h-8 rounded-xl glass-subtle text-white text-xs font-black flex items-center justify-center active:scale-90 transition">
            ⏸
          </button>
        </div>
      </div>

      <!-- Canvas Circuito 60fps -->
      <div class="flex-1 flex items-center justify-center min-h-0">
      <div class="w-full relative rounded-2xl overflow-hidden border border-yellow-400/35 shadow-2xl bg-[#0B1410] select-none touch-none">
        <canvas id="ap-canvas" class="w-full block aspect-[6/7]"></canvas>

        <!-- Overlay Pausa -->
        <div id="ap-overlay-pause" class="hidden absolute inset-0 bg-black/78 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center space-y-3 z-20">
          <p class="text-2xl">⏸️</p>
          <h3 class="font-display text-xl font-black text-white">GRAN PREMIO EN PAUSA</h3>
          <div class="grid grid-cols-2 gap-2 w-full max-w-[240px]">
            <button id="ap-resume-btn" type="button"
              class="btn-hero-apex py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              ▶ Seguir
            </button>
            <button id="ap-restart-pause-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle text-white font-bold text-xs active:scale-95 transition">
              🔄 Reiniciar
            </button>
          </div>
        </div>

        <!-- Semáforo F1 Clásico -->
        <div id="ap-lights-box" class="hidden absolute top-4 left-1/2 -translate-x-1/2 bg-slate-950/90 border border-white/15 rounded-2xl px-4 py-2.5 flex items-center gap-2.5 shadow-2xl">
          <span id="ap-l1" class="w-6 h-6 rounded-full bg-slate-800 border border-white/15"></span>
          <span id="ap-l2" class="w-6 h-6 rounded-full bg-slate-800 border border-white/15"></span>
          <span id="ap-l3" class="w-6 h-6 rounded-full bg-slate-800 border border-white/15"></span>
        </div>

        <!-- Overlay Inicio -->
        <div id="ap-overlay-ready" class="absolute inset-0 bg-black/62 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center space-y-3">
          <span class="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-yellow-500/25 text-yellow-200 border border-yellow-400/45">
            🏁 CIRCUITO DIARIO · 3 VUELTAS
          </span>
          <h2 class="font-display text-2xl font-black text-white leading-none">APEX GP 90</h2>
          <p class="text-xs text-slate-200 max-w-[260px] leading-snug">
            Aceleración automática: doblá con <strong>◀ ▶</strong> y mantené <strong>💨 DRIFT</strong> en curvas cerradas para salir con Turbo contra los fantasmas de tus amigos.
          </p>
          <button id="ap-start-btn" type="button"
            class="btn-hero-apex px-7 py-3.5 rounded-2xl text-white font-display font-black text-sm shadow-xl active:scale-95 transition">
            🚦 LARGAR GRAN PREMIO
          </button>
        </div>

        <!-- Overlay Bandera a Cuadros -->
        <div id="ap-overlay-done" class="hidden absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-2.5">
          <span id="ap-done-badge" class="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 border border-emerald-400/45">
            🏁 ¡BANDERA A CUADROS!
          </span>
          <div>
            <p id="ap-done-time" class="font-display text-3xl font-black text-white tabular-nums leading-none">00:00.000</p>
            <p id="ap-done-meta" class="text-[11px] text-amber-200 font-bold mt-1">Mejor vuelta -- · guardando...</p>
          </div>

          <button id="ap-turbo-retry-btn" type="button"
            class="w-full max-w-[270px] py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
            🎬 Reintento con Turbo de Largada (15s)
          </button>

          <button id="ap-double-btn" type="button"
            class="hidden w-full max-w-[270px] py-2.5 px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-display font-extrabold text-xs active:scale-95 transition">
          </button>

          <div class="grid grid-cols-2 gap-2 w-full max-w-[270px]">
            <button id="ap-retry-btn" type="button"
              class="btn-hero-apex py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              🔄 Correr otra vez
            </button>
            <button id="ap-share-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle hover:bg-tg-card-hover text-white font-bold text-xs active:scale-95 transition">
              📣 Retar grupo
            </button>
          </div>
        </div>
      </div>
      </div>

      <!-- Pedales Táctiles Anclados Abajo -->
      <div class="game-controls-dock grid grid-cols-3 gap-2 select-none touch-none pt-1">
        <button id="ap-btn-left" type="button" aria-label="Girar izquierda"
          class="py-5 rounded-2xl glass-card active:bg-red-500/30 active:border-red-400 text-2xl font-black text-white transition">
          ◀
        </button>
        <button id="ap-btn-drift" type="button" aria-label="Drift en curva"
          class="py-5 rounded-2xl bg-gradient-to-r from-amber-500/25 to-red-500/25 border border-amber-400/45 active:scale-95 text-sm font-black text-amber-100 transition">
          💨 DRIFT
        </button>
        <button id="ap-btn-right" type="button" aria-label="Girar derecha"
          class="py-5 rounded-2xl glass-card active:bg-red-500/30 active:border-red-400 text-2xl font-black text-white transition">
          ▶
        </button>
      </div>

      <div class="game-lobby-extras space-y-2.5">
      <!-- Escuderías (Garaje de 5 autos GP) -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between">
          <h3 class="font-display text-xs font-extrabold text-white">🏎️ Escuderías Apex GP</h3>
          <span class="text-[10px] text-amber-300 font-bold">Coins o F3nix PRO</span>
        </div>
        <div id="ap-garage-grid" class="grid grid-cols-5 gap-1"></div>
      </div>

      <!-- Podio de Tiempos + Fantasmas de Hoy -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-xs font-extrabold text-white">👻 Top Vueltas & Fantasmas Hoy</h3>
            <span id="ap-day-label" class="text-[9px] text-slate-400 font-bold">${dayKey}</span>
          </div>
          <div id="ap-lb-scope"></div>
        </div>
        <div id="ap-board-list" class="space-y-1"></div>
      </div>

      ${
        !ctx.state.profile?.isPro
          ? renderProBannerHtml({
              headline: 'Escudería F3nix Hyper GP · PRO',
              perk: 'Desbloqueá todas las escuderías y corré sin anuncios en las 21 apps.',
            })
          : ''
      }
      </div>
    </div>
  `;

  bindShopTriggers(container, ctx);

  const q = (s) => container.querySelector(s);
  const canvas = q('#ap-canvas');
  const c2d = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW_W * dpr;
  canvas.height = VIEW_H * dpr;
  c2d.scale(dpr, dpr);

  function setLightsVisual(stage) {
    const box = q('#ap-lights-box');
    const l1 = q('#ap-l1');
    const l2 = q('#ap-l2');
    const l3 = q('#ap-l3');
    if (stage === 0) {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    const onRed = 'w-6 h-6 rounded-full bg-red-500 shadow-[0_0_16px_#EF4444] border border-red-200';
    const onGreen = 'w-6 h-6 rounded-full bg-emerald-400 shadow-[0_0_18px_#34D399] border border-emerald-100';
    const off = 'w-6 h-6 rounded-full bg-slate-800 border border-white/15';
    if (stage === 4) {
      l1.className = onGreen;
      l2.className = onGreen;
      l3.className = onGreen;
    } else {
      l1.className = stage >= 1 ? onRed : off;
      l2.className = stage >= 2 ? onRed : off;
      l3.className = stage >= 3 ? onRed : off;
    }
  }

  function startRace({ withTurboStart = false } = {}) {
    soundEngine.unlock();
    resetCarToGrid();
    launchTurboArmed = withTurboStart;
    phase = 'countdown';
    q('#ap-root')?.classList.add('game-shell-playing');
    countdownTimer = 2.4;
    lastBeepStage = 0;
    q('#ap-overlay-ready').classList.add('hidden');
    q('#ap-overlay-done').classList.add('hidden');
    q('#ap-overlay-pause').classList.add('hidden');
    q('#ap-pause-btn').classList.remove('hidden');
    q('#ap-pause-btn').textContent = '⏸';
    q('#ap-lap-hud').textContent = `1/${TOTAL_LAPS}`;
    q('#ap-timer-hud').textContent = '00:00.000';
    lastTs = performance.now();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function setPaused(nextPaused) {
    if (nextPaused && phase === 'racing') {
      phase = 'paused';
      soundEngine.stopEngineSound();
      q('#ap-overlay-pause').classList.remove('hidden');
      q('#ap-pause-btn').textContent = '▶';
    } else if (!nextPaused && phase === 'paused') {
      phase = 'racing';
      q('#ap-overlay-pause').classList.add('hidden');
      q('#ap-pause-btn').textContent = '⏸';
      lastTs = performance.now();
    }
  }

  function finishRace() {
    phase = 'finished';
    q('#ap-root')?.classList.remove('game-shell-playing');
    q('#ap-pause-btn').classList.add('hidden');
    q('#ap-overlay-pause').classList.add('hidden');
    soundEngine.stopEngineSound();
    soundEngine.play('finish');
    triggerHaptic('success');
    launchConfetti({ particleCount: 55 });

    const totalMs = Math.round(raceElapsedMs);
    const bestLap = Math.round(Math.min(bestLapMs, totalMs));
    const isPb = myBestMs === null || totalMs < myBestMs;

    q('#ap-done-badge').textContent = isPb ? '🔥 ¡NUEVO RÉCORD PERSONAL HOY!' : '🏁 ¡CARRERA COMPLETADA!';
    q('#ap-done-time').textContent = formatMs(totalMs);
    q('#ap-done-meta').textContent = `Mejor vuelta: ${formatMs(bestLap)} · guardando fantasma...`;
    q('#ap-double-btn').classList.add('hidden');
    q('#ap-overlay-done').classList.remove('hidden');

    api
      .submitApexRun({
        totalTimeMs: totalMs,
        bestLapMs: bestLap,
        carId: activeCar().id,
        ghostFrames: recordedFrames,
        playerName: ctx.getPlayerName(),
        chatInstance: ctx.state.tgCtx?.chatInstance,
      })
      .then((res) => {
        if (unmounted) return;
        if (res.profile) ctx.updateProfile(res.profile);
        if (res.leaderboard) leaderboard = res.leaderboard;
        if (res.groupLeaderboard) groupLeaderboard = res.groupLeaderboard;
        if (typeof res.hasGroup === 'boolean') hasGroup = res.hasGroup;
        if (res.ghosts) ghosts = res.ghosts;
        if (isPb) {
          myBestMs = totalMs;
          q('#ap-best-hud').textContent = formatMs(myBestMs);
        }
        q('#ap-done-meta').textContent = `Mejor vuelta: ${formatMs(bestLap)} · +${res.coinsAward || 0} ⚡`;
        attachDoubleRewardButton(q('#ap-double-btn'), ctx, {
          baseCoins: Math.max(30, res.coinsAward || 35),
        });
        renderLeaderboard();
        renderGarage();
      })
      .catch(() => {});
  }

  function findNearestSplineIndex(x, y) {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < spline.length; i += 2) {
      const dx = x - spline[i].x;
      const dy = y - spline[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    return { idx: bestIdx, dist: Math.sqrt(bestDistSq) };
  }

  function sampleGhostPose(ghost, elapsedMs) {
    const f = ghost.frames;
    if (!f || !f.length) return null;
    if (elapsedMs >= f[f.length - 1][0]) {
      const last = f[f.length - 1];
      return { x: last[1], y: last[2], angle: last[3], finished: true };
    }
    let lo = 0;
    let hi = f.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (f[mid][0] <= elapsedMs) lo = mid;
      else hi = mid;
    }
    const a = f[lo];
    const b = f[hi];
    const span = Math.max(1, b[0] - a[0]);
    const t = Math.max(0, Math.min(1, (elapsedMs - a[0]) / span));
    // Interpolación corta de ángulo
    let diff = b[3] - a[3];
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return {
      x: a[1] + (b[1] - a[1]) * t,
      y: a[2] + (b[2] - a[2]) * t,
      angle: a[3] + diff * t,
      finished: false,
    };
  }

  function update(dt) {
    if (phase === 'countdown') {
      countdownTimer -= dt;
      const stage = countdownTimer > 1.6 ? 1 : countdownTimer > 0.8 ? 2 : countdownTimer > 0 ? 3 : 4;
      if (stage !== lastBeepStage) {
        lastBeepStage = stage;
        setLightsVisual(stage);
        soundEngine.play(stage === 4 ? 'go' : 'beep');
        triggerHaptic(stage === 4 ? 'success' : 'light');
      }
      if (countdownTimer <= 0) {
        phase = 'racing';
        if (launchTurboArmed) {
          carState.boostTimer = 1.6;
          soundEngine.play('nitro');
        }
        setTimeout(() => setLightsVisual(0), 650);
      }
      return;
    }

    if (phase !== 'racing') return;

    const spec = activeCar();
    raceElapsedMs += dt * 1000;

    // Verificar superficie (asfalto vs césped)
    const near = findNearestSplineIndex(carState.x, carState.y);
    carState.offRoad = near.dist > TRACK_HALF_W + 6;

    // Física de dirección + Drift real
    const steerInput = (holdRight ? 1 : 0) - (holdLeft ? 1 : 0);
    const speedMag = Math.hypot(carState.vx, carState.vy);
    const isDrifting = holdDrift && Math.abs(steerInput) > 0 && speedMag > 130 && !carState.offRoad;
    carState.drifting = isDrifting;

    const turnRate = (isDrifting ? 3.55 : 2.65) * spec.grip;
    if (speedMag > 15) {
      carState.angle += steerInput * turnRate * dt;
    }

    // Cargar Mini-Turbo durante drift y soltarlo al enderezar
    if (isDrifting) {
      carState.driftCharge = Math.min(1.2, carState.driftCharge + dt);
      if (Math.random() < 0.35) {
        smokeParticles.push({
          x: carState.x - Math.cos(carState.angle) * 14,
          y: carState.y - Math.sin(carState.angle) * 14,
          life: 0.42,
          color: carState.driftCharge > 0.6 ? 'rgba(251,191,36,0.75)' : 'rgba(226,232,240,0.55)',
          r: 4 + Math.random() * 4,
        });
      }
      // Marcas negras de derrape persistentes en pista
      const perpX = -Math.sin(carState.angle) * 7;
      const perpY = Math.cos(carState.angle) * 7;
      const rearX = carState.x - Math.cos(carState.angle) * 11;
      const rearY = carState.y - Math.sin(carState.angle) * 11;
      skidCtx.fillStyle = 'rgba(0,0,0,0.34)';
      skidCtx.fillRect(rearX + perpX - 1.5, rearY + perpY - 1.5, 3.2, 3.2);
      skidCtx.fillRect(rearX - perpX - 1.5, rearY - perpY - 1.5, 3.2, 3.2);
    } else if (carState.driftCharge > 0.55) {
      carState.boostTimer = Math.max(carState.boostTimer, 0.7 * spec.driftBoost);
      carState.driftCharge = 0;
      soundEngine.play('nitro');
      triggerHaptic('light');
    } else {
      carState.driftCharge = Math.max(0, carState.driftCharge - dt * 1.6);
    }

    if (carState.boostTimer > 0) carState.boostTimer -= dt;

    // Aceleración automática + agarre lateral (menor agarre lateral durante drift = coleo real!)
    const baseMax = 295 * spec.topSpeed;
    const maxSpeed = carState.offRoad
      ? baseMax * 0.54
      : carState.boostTimer > 0
        ? baseMax * (launchTurboArmed ? 1.24 : 1.18)
        : isDrifting
          ? baseMax * 0.94
          : baseMax;

    const fwdX = Math.cos(carState.angle);
    const fwdY = Math.sin(carState.angle);
    const accel = carState.boostTimer > 0 ? 460 : carState.offRoad ? 190 : 310;
    carState.vx += fwdX * accel * dt;
    carState.vy += fwdY * accel * dt;

    // Descomponer velocidad en frontal y lateral para física de drift auténtica
    const fwdVel = carState.vx * fwdX + carState.vy * fwdY;
    const rightX = -fwdY;
    const rightY = fwdX;
    const latVel = carState.vx * rightX + carState.vy * rightY;

    const latGrip = isDrifting ? 0.93 : 0.78;
    const clampedFwd = Math.min(maxSpeed, fwdVel * (carState.offRoad ? 0.96 : 0.992));
    const dampedLat = latVel * Math.pow(latGrip, dt * 60);

    carState.vx = fwdX * clampedFwd + rightX * dampedLat;
    carState.vy = fwdY * clampedFwd + rightY * dampedLat;
    carState.speed = Math.hypot(carState.vx, carState.vy);

    carState.x = Math.max(36, Math.min(WORLD_W - 36, carState.x + carState.vx * dt));
    carState.y = Math.max(36, Math.min(WORLD_H - 36, carState.y + carState.vy * dt));

    // Partículas de pasto si sale de pista
    if (carState.offRoad && Math.random() < 0.45) {
      smokeParticles.push({
        x: carState.x,
        y: carState.y,
        life: 0.35,
        color: 'rgba(134,239,172,0.55)',
        r: 4,
      });
    }

    // Audio de motor respetando F3nix Radio
    soundEngine.setEngineRpm(carState.speed / 310, !radioEngine.getState().isPlaying);

    // Progreso de sectores (0..100%) para contar vueltas limpias sin atajos
    const progress = near.idx / spline.length;
    if (maxGateReached === 0 && progress > 0.2 && progress < 0.45) maxGateReached = 1;
    else if (maxGateReached === 1 && progress > 0.45 && progress < 0.72) maxGateReached = 2;
    else if (maxGateReached === 2 && progress > 0.72) maxGateReached = 3;
    else if (maxGateReached === 3 && progress < 0.14) {
      const lapDuration = raceElapsedMs - lapStartMs;
      if (lapDuration < bestLapMs) bestLapMs = lapDuration;
      lapStartMs = raceElapsedMs;
      maxGateReached = 0;

      if (lap >= TOTAL_LAPS) {
        recordedFrames.push([Math.round(raceElapsedMs), carState.x, carState.y, carState.angle]);
        finishRace();
        return;
      }
      lap += 1;
      q('#ap-lap-hud').textContent = `${lap}/${TOTAL_LAPS}`;
      soundEngine.play('lap');
      triggerHaptic('medium');
    }

    // Grabar frame de fantasma cada 160ms
    if (raceElapsedMs >= nextRecordMs && recordedFrames.length < 215) {
      recordedFrames.push([Math.round(raceElapsedMs), carState.x, carState.y, carState.angle]);
      nextRecordMs += 160;
    }

    // Actualizar humo
    for (let i = smokeParticles.length - 1; i >= 0; i -= 1) {
      smokeParticles[i].life -= dt;
      if (smokeParticles[i].life <= 0) smokeParticles.splice(i, 1);
    }

    // Posición en vivo vs fantasmas
    const myTotalProgress = (lap - 1) + progress;
    let rank = 1;
    ghosts.forEach((g) => {
      const gp = sampleGhostPose(g, raceElapsedMs);
      if (!gp) return;
      if (gp.finished) {
        rank += 1;
      } else {
        const gRatio = Math.min(TOTAL_LAPS, (raceElapsedMs / Math.max(1000, g.bestTimeMs)) * TOTAL_LAPS);
        if (gRatio > myTotalProgress) rank += 1;
      }
    });

    q('#ap-timer-hud').textContent = formatMs(raceElapsedMs);
    q('#ap-pos-hud').textContent = `POS ${rank}/${ghosts.length + 1}`;
  }

  function drawFormulaCar(x, y, angle, spec, { alpha = 1, label = null, boost = false } = {}) {
    c2d.save();
    c2d.globalAlpha = alpha;
    c2d.translate(x, y);
    c2d.rotate(angle);

    // Sombra
    c2d.fillStyle = 'rgba(0,0,0,0.42)';
    c2d.beginPath();
    c2d.roundRect(-14, -9, 30, 20, 5);
    c2d.fill();

    // 4 neumáticos anchos F1
    c2d.fillStyle = '#090B10';
    c2d.fillRect(5, -12, 8, 5);
    c2d.fillRect(5, 7, 8, 5);
    c2d.fillRect(-13, -12, 9, 5);
    c2d.fillRect(-13, 7, 9, 5);

    // Alerón trasero y delantero
    c2d.fillStyle = spec.wing || '#111827';
    c2d.fillRect(-16, -10, 5, 20);
    c2d.fillRect(12, -9, 4, 18);

    // Chasis F1 aerodinámico
    c2d.fillStyle = spec.body || '#DC2626';
    c2d.beginPath();
    c2d.moveTo(16, 0);
    c2d.lineTo(8, -7);
    c2d.lineTo(-12, -8);
    c2d.lineTo(-12, 8);
    c2d.lineTo(8, 7);
    c2d.closePath();
    c2d.fill();

    // Franja y casco piloto
    c2d.fillStyle = spec.accent || '#FACC15';
    c2d.fillRect(-6, -2.5, 16, 5);
    c2d.fillStyle = '#0F172A';
    c2d.beginPath();
    c2d.arc(-1, 0, 4.2, 0, Math.PI * 2);
    c2d.fill();
    c2d.fillStyle = '#FFFFFF';
    c2d.beginPath();
    c2d.arc(0, 0, 2.2, 0, Math.PI * 2);
    c2d.fill();

    if (boost) {
      c2d.fillStyle = '#38BDF8';
      c2d.beginPath();
      c2d.moveTo(-16, -4);
      c2d.lineTo(-27 - Math.random() * 8, 0);
      c2d.lineTo(-16, 4);
      c2d.closePath();
      c2d.fill();
    }

    c2d.restore();

    if (label) {
      c2d.save();
      c2d.font = '800 10px Inter, sans-serif';
      c2d.textAlign = 'center';
      c2d.fillStyle = 'rgba(0,0,0,0.7)';
      c2d.fillRect(x - 28, y - 26, 56, 13);
      c2d.fillStyle = '#67E8F9';
      c2d.fillText(label.slice(0, 9), x, y - 16);
      c2d.restore();
    }
  }

  function render() {
    c2d.clearRect(0, 0, VIEW_W, VIEW_H);

    // Cámara suave centrada en el auto con leve anticipación en dirección de marcha
    const camX = Math.max(0, Math.min(WORLD_W - VIEW_W, carState.x + Math.cos(carState.angle) * 32 - VIEW_W / 2));
    const camY = Math.max(0, Math.min(WORLD_H - VIEW_H, carState.y + Math.sin(carState.angle) * 32 - VIEW_H / 2));

    c2d.save();
    c2d.translate(-camX, -camY);

    // Circuito pre-renderizado + capa de marcas de derrape
    c2d.drawImage(trackCanvas, 0, 0);
    c2d.drawImage(skidCanvas, 0, 0);

    // Humo de drift / pasto
    smokeParticles.forEach((sp) => {
      c2d.globalAlpha = Math.max(0, sp.life * 2);
      c2d.fillStyle = sp.color;
      c2d.beginPath();
      c2d.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      c2d.fill();
    });
    c2d.globalAlpha = 1;

    // Fantasmas de amigos en pista
    const ghostPoses = [];
    ghosts.forEach((g) => {
      const pose = sampleGhostPose(g, raceElapsedMs);
      if (!pose) return;
      ghostPoses.push(pose);
      const gCar = cars.find((c) => c.id === g.carId) || cars[0];
      drawFormulaCar(pose.x, pose.y, pose.angle, gCar, {
        alpha: 0.45,
        label: `👻 ${g.name}`,
      });
    });

    // Auto del jugador
    drawFormulaCar(carState.x, carState.y, carState.angle, activeCar(), {
      alpha: 1,
      boost: carState.boostTimer > 0,
    });

    c2d.restore();

    // Minimapa Radar en esquina superior derecha
    const mmW = 92;
    const mmH = 70;
    const mmX = VIEW_W - mmW - 8;
    const mmY = 8;
    c2d.save();
    c2d.fillStyle = 'rgba(7, 11, 20, 0.78)';
    c2d.strokeStyle = 'rgba(255,255,255,0.16)';
    c2d.lineWidth = 1;
    c2d.beginPath();
    c2d.roundRect(mmX, mmY, mmW, mmH, 10);
    c2d.fill();
    c2d.stroke();

    c2d.beginPath();
    spline.forEach((p, idx) => {
      const sx = mmX + 6 + (p.x / WORLD_W) * (mmW - 12);
      const sy = mmY + 6 + (p.y / WORLD_H) * (mmH - 12);
      if (idx === 0) c2d.moveTo(sx, sy);
      else c2d.lineTo(sx, sy);
    });
    c2d.closePath();
    c2d.strokeStyle = 'rgba(226,232,240,0.45)';
    c2d.lineWidth = 3;
    c2d.stroke();

    // Puntos de fantasmas en minimapa
    ghostPoses.forEach((gp) => {
      c2d.fillStyle = '#22D3EE';
      c2d.beginPath();
      c2d.arc(mmX + 6 + (gp.x / WORLD_W) * (mmW - 12), mmY + 6 + (gp.y / WORLD_H) * (mmH - 12), 2.5, 0, Math.PI * 2);
      c2d.fill();
    });

    // Punto del jugador en minimapa
    c2d.fillStyle = '#FACC15';
    c2d.beginPath();
    c2d.arc(mmX + 6 + (carState.x / WORLD_W) * (mmW - 12), mmY + 6 + (carState.y / WORLD_H) * (mmH - 12), 3.3, 0, Math.PI * 2);
    c2d.fill();
    c2d.restore();

    // Barra de carga Drift en esquina inferior izquierda
    if (carState.driftCharge > 0.05 || carState.boostTimer > 0) {
      c2d.save();
      c2d.fillStyle = 'rgba(7,11,20,0.75)';
      c2d.beginPath();
      c2d.roundRect(10, VIEW_H - 26, 110, 14, 7);
      c2d.fill();
      const pct = carState.boostTimer > 0 ? 1 : Math.min(1, carState.driftCharge / 0.7);
      c2d.fillStyle = carState.boostTimer > 0 ? '#38BDF8' : pct >= 0.8 ? '#FACC15' : '#F97316';
      c2d.beginPath();
      c2d.roundRect(12, VIEW_H - 24, 106 * pct, 10, 5);
      c2d.fill();
      c2d.restore();
    }
  }

  function loop(ts) {
    if (unmounted) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - (lastTs || ts)) / 1000));
    lastTs = ts;
    update(dt);
    render();
    rafId = requestAnimationFrame(loop);
  }

  function renderGarage() {
    const grid = q('#ap-garage-grid');
    if (!grid) return;
    const p = ctx.state.profile || {};
    const unlocked = new Set(p.apexUnlocked || ['red90']);
    const equipped = p.apexCar || 'red90';

    grid.innerHTML = cars
      .map((c) => {
        const owned = unlocked.has(c.id) || c.priceCoins === 0 || (p.isPro && c.proFree);
        const active = equipped === c.id;
        return `
          <button type="button" data-apex-car="${c.id}" title="${escapeHTML(c.name)}"
            class="p-1.5 rounded-xl border text-center transition active:scale-95 space-y-1 ${
              active
                ? 'bg-yellow-500/20 border-yellow-400/65 shadow'
                : 'bg-tg-bg/75 border-white/8 hover:bg-tg-card-hover'
            }">
            <div class="w-6 h-3.5 mx-auto rounded-full border border-white/25" style="background:linear-gradient(90deg,${c.body},${c.accent})"></div>
            <p class="text-[9px] font-extrabold text-white truncate">${escapeHTML(c.name.split(' ')[0])}</p>
            <p class="text-[8px] font-bold ${active ? 'text-yellow-200' : owned ? 'text-emerald-300' : 'text-amber-300'} truncate">
              ${active ? '✓' : owned ? 'Lista' : `⚡${c.priceCoins}`}
            </p>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-apex-car]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        const carObj = cars.find((c) => c.id === btn.dataset.apexCar);
        try {
          const res = await api.selectApexCar(btn.dataset.apexCar);
          if (res.profile) ctx.updateProfile(res.profile);
          ctx.showToast(res.message || 'Escudería equipada', '🏁');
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
    const scopeBox = q('#ap-lb-scope');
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
    const list = q('#ap-board-list');
    if (!list) return;
    const rows = lbScope === 'group' ? groupLeaderboard : leaderboard;
    if (!rows.length) {
      list.innerHTML =
        lbScope === 'group'
          ? `<p class="text-[11px] text-slate-400 text-center py-2">${
              hasGroup
                ? 'Todavía nadie de tu grupo marcó vuelta hoy. ¡Dejá el primer fantasma!'
                : 'Abrí Apex GP desde un grupo de Telegram para competir contra los fantasmas de tus amigos.'
            }</p>`
          : '<p class="text-[11px] text-slate-400 text-center py-2">Marcá el primer tiempo del día para dejar tu fantasma en la pista.</p>';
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
          <span class="font-black text-yellow-300 tabular-nums shrink-0">${formatMs(r.best_time_ms)}</span>
        </div>
      `
      )
      .join('');
  }

  function bindHold(btn, cb) {
    const down = (e) => { e.preventDefault(); cb(true); };
    const up = () => cb(false);
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  }

  bindHold(q('#ap-btn-left'), (v) => { holdLeft = v; });
  bindHold(q('#ap-btn-right'), (v) => { holdRight = v; });
  bindHold(q('#ap-btn-drift'), (v) => { holdDrift = v; });

  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') holdLeft = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') holdRight = true;
    if (e.key === ' ' || e.key === 'Shift') {
      if (phase === 'racing') e.preventDefault();
      holdDrift = true;
    }
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (phase === 'racing' || phase === 'paused')) {
      e.preventDefault();
      setPaused(phase === 'racing');
    }
  };
  const onVisChange = () => {
    if (document.hidden && phase === 'racing') setPaused(true);
  };
  const onKeyUp = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') holdLeft = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') holdRight = false;
    if (e.key === ' ' || e.key === 'Shift') holdDrift = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('visibilitychange', onVisChange);

  q('#ap-start-btn').addEventListener('click', () => startRace({ withTurboStart: false }));
  q('#ap-retry-btn').addEventListener('click', () => startRace({ withTurboStart: false }));
  q('#ap-pause-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(phase === 'racing'); });
  q('#ap-resume-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(false); });
  q('#ap-restart-pause-btn').addEventListener('click', () => startRace({ withTurboStart: false }));
  q('#ap-turbo-retry-btn').addEventListener('click', async (e) => {
    soundEngine.play('click');
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await ctx.watchRewardedAd('revive');
      startRace({ withTurboStart: true });
    } catch (err) {
      ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
    } finally {
      btn.disabled = false;
    }
  });

  q('#ap-share-btn').addEventListener('click', async () => {
    soundEngine.play('click');
    const shareUrl = buildAppShareUrl({
      startParam: 'apex',
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
      fallbackQuery: { app: 'apex' },
    });
    const text = `🏁 Apex GP 90 (${circuit.name}): marqué ${formatMs(raceElapsedMs)} en 3 vueltas. ¡Corré contra mi fantasma y bajame el tiempo! 👇`;
    await copyToClipboard(`${text}\n${shareUrl}`);
    shareViaTelegram({ shareUrl, text });
  });

  resetCarToGrid();
  renderGarage();
  renderLeaderboard();
  api
    .getApexToday(ctx.state.tgCtx?.chatInstance)
    .then((res) => {
      if (unmounted) return;
      if (res.dayKey && res.dayKey !== dayKey) rebuildCircuitForDay(res.dayKey);
      if (Array.isArray(res.cars) && res.cars.length) cars = res.cars;
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup || ctx.state.tgCtx?.chatInstance);
      ghosts = res.ghosts || [];
      myBestMs = res.myBest?.bestTimeMs || null;
      if (myBestMs) q('#ap-best-hud').textContent = formatMs(myBestMs);
      q('#ap-day-label').textContent = dayKey;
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
