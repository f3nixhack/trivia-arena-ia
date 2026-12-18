/**
 * Módulo #15 de F3nix Hub: 🥊 DOJO BRAWL 2.5D (Beat 'em up estilo Streets of Rage / Tatami).
 * - Movimiento 2.5D real en profundidad lateral (X + Y tatami con ordenamiento Z y escala + Z salto/patada aérea).
 * - Combos de 3 golpes, derribos, sacos rompedibles (🍙 +HP) y Llaves Finales BJJ (Armbar / Mataleón / Double-Leg).
 * - Conexión única con BJJ F3nix Arena: usa tu Cinturón BJJ real (+bonus de daño/HP), tus Kimonos/Rashguards en el Canvas y suma bjjXp.
 * - Monetización: Tienda de Kimonos compartida, 🎬 Segunda Oportunidad + Furia (Adsgram), 🎬 x2 Coins y F3nix PRO.
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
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
import { computeBeltProgress } from '../bjj/data.js';

const W = 360;
const H = 430;
const FLOOR_TOP = 178;
const FLOOR_BOT = 408;

const DEFAULT_GIS = [
  { id: 'classic_white', name: 'Gi Blanco', tag: 'Clásico', priceCoins: 0, proFree: true, primary: '#F8FAFC', trim: '#94A3B8' },
  { id: 'comp_blue', name: 'Gi Azul', tag: 'IBJJF', priceCoins: 150, proFree: true, primary: '#2563EB', trim: '#93C5FD' },
  { id: 'ninja_black', name: 'Gi Negro', tag: 'Samurai', priceCoins: 300, proFree: true, primary: '#18181B', trim: '#F43F5E' },
  { id: 'nogi_crimson', name: 'No-Gi Rojo', tag: 'Rashguard', priceCoins: 450, proFree: true, primary: '#DC2626', trim: '#FACC15' },
  { id: 'fenix_pro_gi', name: 'Fénix PRO', tag: 'PRO · Oro', priceCoins: 850, proFree: true, primary: '#F59E0B', trim: '#FEF08A' },
];

const DOJO_STAGES = [
  { name: 'PISO 1 · DOJO CENTRAL', wallTop: '#241317', wallBot: '#3A1D22', matA: '#134E4A', matB: '#115E59', accent: '#F59E0B' },
  { name: 'PISO 2 · TATAMI NOCTURNO', wallTop: '#0F172A', wallBot: '#1E293B', matA: '#1E3A8A', matB: '#1D4ED8', accent: '#38BDF8' },
  { name: 'PISO 3 · TEMPLO DORADO', wallTop: '#2D1B09', wallBot: '#451A03', matA: '#7F1D1D', matB: '#991B1B', accent: '#FACC15' },
];

const FINISHER_MOVES = ['ARMBAR ⚡', 'MATALEÓN 💥', 'DOUBLE-LEG 🔥', 'TRIÁNGULO 🥋'];

const BELT_BONUSES = {
  white: { dmg: 1.0, hp: 0, label: 'Base' },
  blue: { dmg: 1.12, hp: 15, label: '+12% Daño · +15 HP' },
  purple: { dmg: 1.24, hp: 25, label: '+24% Daño · +25 HP' },
  brown: { dmg: 1.36, hp: 40, label: '+36% Daño · +40 HP' },
  black: { dmg: 1.5, hp: 55, label: '+50% Daño · +55 HP' },
};

export function mountBrawlApp(container, ctx) {
  let dayKey = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  let gis = DEFAULT_GIS;
  let leaderboard = [];
  let groupLeaderboard = [];
  let hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
  let lbScope = 'global';
  let myBestScore = 0;

  let phase = 'ready'; // ready | playing | paused | gameover
  let rafId = null;
  let lastTs = 0;
  let unmounted = false;

  // Input Joystick 2.5D (X + Y) y teclado
  const keys = { left: false, right: false, up: false, down: false };
  let joyVec = { x: 0, y: 0 };
  let joyActiveId = null;

  // Estado del Luchador + Tatami 2.5D
  const player = {
    x: 110,
    y: 260,
    z: 0,
    vz: 0,
    facing: 1,
    hp: 100,
    maxHp: 100,
    fury: 35, // 0..100 para Llave Final BJJ
    comboStep: 0,
    comboResetCd: 0,
    attackTimer: 0,
    attackKind: 'punch', // punch1 | punch2 | upper | kick | grab
    hitCd: 0,
    invuln: 0,
    walkAnim: 0,
  };

  let wave = 1;
  let score = 0;
  let kos = 0;
  let hitsCombo = 0;
  let hitsComboTimer = 0;
  let shakeTimer = 0;
  let bannerTimer = 0;
  let bannerText = '';
  let usedRevive = false;

  let enemies = [];
  let props = []; // sacos rompedibles y comida/monedas
  let pickups = [];
  let sparks = [];
  let floatTexts = [];
  let shockwaves = [];

  function currentBelt() {
    const bjjXp = ctx.state.profile?.bjjXp || 0;
    const progress = computeBeltProgress(bjjXp);
    const bonus = BELT_BONUSES[progress.tier.id] || BELT_BONUSES.white;
    return { ...progress, bonus };
  }

  function activeGi() {
    const id = ctx.state.profile?.bjjGi || 'classic_white';
    return gis.find((g) => g.id === id) || gis[0];
  }

  container.innerHTML = `
    <div id="br-root" class="screen-enter flex-1 flex flex-col gap-2">
      <!-- HUD Tatami 2.5D + Cinturón BJJ Compartido -->
      <div class="glass-brawl rounded-2xl px-3 py-2 space-y-1.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span id="br-belt-chip" class="px-2 py-0.5 rounded-full text-[9px] font-black border border-white/25 shrink-0"></span>
            <span id="br-wave-hud" class="text-[10px] font-black uppercase tracking-wider text-amber-200 truncate">OLEADA 1</span>
            <span id="br-combo-hud" class="hidden px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 text-[9px] font-black">×2</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <div class="text-right">
              <p id="br-score-hud" class="font-display text-base font-black text-white leading-none tabular-nums">0 pts</p>
              <p class="text-[9px] font-bold text-slate-400">Récord: <span id="br-best-hud">0</span></p>
            </div>
            <button id="br-pause-btn" type="button" aria-label="Pausar"
              class="hidden w-7 h-7 rounded-xl glass-subtle text-white text-xs font-black flex items-center justify-center active:scale-90 transition">
              ⏸
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <div class="flex justify-between text-[9px] font-extrabold text-emerald-300 mb-0.5">
              <span>❤️ VIDA</span><span id="br-hp-txt">100/100</span>
            </div>
            <div class="h-1.5 rounded-full bg-tg-bg overflow-hidden">
              <div id="br-hp-bar" class="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all duration-100" style="width:100%"></div>
            </div>
          </div>
          <div>
            <div class="flex justify-between text-[9px] font-extrabold text-amber-300 mb-0.5">
              <span>🥋 LLAVE BJJ</span><span id="br-fury-txt">35%</span>
            </div>
            <div class="h-1.5 rounded-full bg-tg-bg overflow-hidden">
              <div id="br-fury-bar" class="h-full rounded-full bg-gradient-to-r from-orange-500 to-yellow-300 transition-all duration-100" style="width:35%"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Canvas Beat 'em Up 2.5D -->
      <div class="flex-1 flex items-center justify-center min-h-0">
      <div class="w-full relative rounded-2xl overflow-hidden border border-red-400/45 shadow-2xl bg-[#12080A] select-none touch-none">
        <canvas id="br-canvas" class="w-full block aspect-[36/43]"></canvas>

        <!-- Barra de Jefe de Piso -->
        <div id="br-boss-wrap" class="hidden absolute top-2 left-3 right-3 bg-slate-950/88 border border-rose-500/60 rounded-xl px-2.5 py-1.5 space-y-1">
          <div class="flex justify-between text-[10px] font-black text-rose-200">
            <span id="br-boss-name">👺 SENSEI KURO</span>
            <span id="br-boss-pct" class="tabular-nums">100%</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div id="br-boss-bar" class="h-full rounded-full bg-gradient-to-r from-rose-600 to-amber-400 transition-all duration-75" style="width:100%"></div>
          </div>
        </div>

        <!-- Overlay Inicio -->
        <div id="br-overlay-ready" class="absolute inset-0 bg-black/66 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center space-y-3">
          <span class="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-red-500/25 text-amber-200 border border-amber-400/45">
            🥊 BEAT 'EM UP 2.5D · CONECTADO A BJJ ARENA
          </span>
          <h2 class="font-display text-2xl font-black text-white leading-none">DOJO BRAWL 2.5D</h2>
          <p id="br-ready-perk" class="text-xs text-slate-200 max-w-[270px] leading-snug">
            Movete en profundidad por el tatami, saltá con patada aérea y cerrá llaves <strong>BJJ</strong> con tu mismo Cinturón y Kimono de BJJ Arena.
          </p>
          <button id="br-start-btn" type="button"
            class="btn-hero-brawl px-7 py-3.5 rounded-2xl text-white font-display font-black text-sm shadow-xl active:scale-95 transition">
            🥋 ENTRAR AL DOJO
          </button>
        </div>

        <!-- Overlay Pausa -->
        <div id="br-overlay-pause" class="hidden absolute inset-0 bg-black/78 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center space-y-3 z-20">
          <p class="text-2xl">⏸️</p>
          <h3 class="font-display text-xl font-black text-white">COMBATE EN PAUSA</h3>
          <div class="grid grid-cols-2 gap-2 w-full max-w-[240px]">
            <button id="br-resume-btn" type="button"
              class="btn-hero-brawl py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              ▶ Seguir
            </button>
            <button id="br-restart-pause-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle text-white font-bold text-xs active:scale-95 transition">
              🔄 Reiniciar
            </button>
          </div>
        </div>

        <!-- Overlay K.O. -->
        <div id="br-overlay-over" class="hidden absolute inset-0 bg-black/82 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-2.5 z-20">
          <span class="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/25 text-rose-200 border border-rose-400/45">
            💥 ¡K.O. EN EL DOJO!
          </span>
          <div>
            <p id="br-over-score" class="font-display text-3xl font-black text-white tabular-nums leading-none">0</p>
            <p id="br-over-meta" class="text-[11px] text-amber-200 font-bold mt-1">Oleada 1 · guardando...</p>
          </div>

          <button id="br-revive-btn" type="button"
            class="w-full max-w-[275px] py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
            🎬 Segunda Oportunidad (100% HP + Llave BJJ)
          </button>

          <button id="br-double-btn" type="button"
            class="hidden w-full max-w-[275px] py-2.5 px-3 rounded-xl bg-amber-400/20 border border-amber-400/50 text-amber-200 font-display font-extrabold text-xs active:scale-95 transition">
          </button>

          <div class="grid grid-cols-2 gap-2 w-full max-w-[275px]">
            <button id="br-retry-btn" type="button"
              class="btn-hero-brawl py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              🔄 Otro combate
            </button>
            <button id="br-share-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle hover:bg-tg-card-hover text-white font-bold text-xs active:scale-95 transition">
              📣 Retar dojo
            </button>
          </div>
        </div>
      </div>
      </div>

      <!-- Controles Arcade Beat 'em up Anclados Abajo -->
      <div class="game-controls-dock flex items-center justify-between gap-2.5 select-none touch-none px-0.5 pt-1">
        <!-- Joystick Virtual 8 Direcciones -->
        <div id="br-joy-pad"
          class="relative w-[104px] h-[104px] rounded-full glass-card border border-white/15 flex items-center justify-center shrink-0 touch-none">
          <span class="absolute bottom-1.5 text-[8px] font-black tracking-wider text-slate-400/75 pointer-events-none select-none">MOVER</span>
          <div id="br-joy-knob"
            class="relative z-10 w-11 h-11 rounded-full bg-gradient-to-tr from-red-500 to-amber-400 border-2 border-white/75 shadow-lg pointer-events-none transition-transform duration-75"></div>
        </div>

        <!-- 3 Botones de Acción -->
        <div class="flex-1 grid grid-cols-2 gap-2">
          <button id="br-punch-btn" type="button"
            class="py-4 px-2 rounded-2xl bg-gradient-to-tr from-red-600/35 to-orange-500/35 border border-red-400/55 active:scale-95 text-xs font-black text-white transition">
            👊 GOLPE
          </button>
          <button id="br-jump-btn" type="button"
            class="py-4 px-2 rounded-2xl glass-card border border-sky-400/40 active:scale-95 text-xs font-black text-sky-200 transition">
            🤸 SALTO
          </button>
          <button id="br-special-btn" type="button"
            class="col-span-2 py-3 px-3 rounded-2xl bg-gradient-to-r from-amber-500/25 to-emerald-500/25 border border-amber-400/45 active:scale-95 text-xs font-black text-amber-200 transition flex items-center justify-center gap-1.5">
            <span>🥋 LLAVE BJJ FINAL</span>
            <span id="br-special-ready" class="text-[10px] px-1.5 py-0.2 rounded bg-white/10">35%</span>
          </button>
        </div>
      </div>

      <div class="game-lobby-extras space-y-2.5">
      <!-- Kimonos & Rashguards Compartidos con BJJ Arena -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-display text-xs font-extrabold text-white">🥋 Kimonos (compartido c/ BJJ Arena)</h3>
          <span class="text-[10px] text-amber-300 font-bold shrink-0">Coins o PRO</span>
        </div>
        <div id="br-gi-grid" class="grid grid-cols-5 gap-1"></div>
      </div>

      <!-- Ranking Diario Global / Grupo -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-xs font-extrabold text-white">🏆 Top Dojo Brawl Hoy</h3>
            <span id="br-day-label" class="text-[9px] text-slate-400 font-bold">${dayKey}</span>
          </div>
          <div id="br-lb-scope"></div>
        </div>
        <div id="br-board-list" class="space-y-1"></div>
      </div>

      ${
        !ctx.state.profile?.isPro
          ? renderProBannerHtml({
              headline: 'Kimono Fénix Dorado · F3nix PRO',
              perk: 'Todos los kimonos desbloqueados y cero anuncios en las 21 apps.',
            })
          : ''
      }
      </div>
    </div>
  `;

  bindShopTriggers(container, ctx);

  const q = (s) => container.querySelector(s);
  const canvas = q('#br-canvas');
  const c2d = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  c2d.scale(dpr, dpr);

  function addFloat(x, y, text, color = '#FDE047') {
    floatTexts.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  }

  function addSparks(x, y, color = '#FACC15', count = 10) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 170;
      sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 2 + Math.random() * 2.5, color, life: 0.28 + Math.random() * 0.22 });
    }
  }

  function syncBeltUI() {
    const belt = currentBelt();
    const chip = q('#br-belt-chip');
    if (chip) {
      chip.textContent = `${belt.tier.label} ${belt.stripes}º`;
      chip.style.background = belt.tier.bg;
      chip.style.color = belt.tier.text;
    }
    const perkEl = q('#br-ready-perk');
    if (perkEl) {
      perkEl.innerHTML = `Cinturón <strong>${escapeHTML(belt.tier.label)}</strong> (${escapeHTML(belt.bonus.label)}). Movete en profundidad por el tatami, saltá con patada aérea y cerrá llaves <strong>BJJ</strong>.`;
    }
  }

  function syncHud() {
    q('#br-wave-hud').textContent = wave % 3 === 0 ? `JEFE PISO ${wave / 3}` : `OLEADA ${wave}`;
    q('#br-score-hud').textContent = `${formatNum(Math.round(score))} pts`;
    q('#br-hp-txt').textContent = `${Math.max(0, Math.round(player.hp))}/${player.maxHp}`;
    q('#br-hp-bar').style.width = `${Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100))}%`;
    const fPct = Math.round(player.fury);
    q('#br-fury-txt').textContent = `${fPct}%`;
    q('#br-fury-bar').style.width = `${fPct}%`;
    const spReady = q('#br-special-ready');
    const spBtn = q('#br-special-btn');
    if (spReady && spBtn) {
      spReady.textContent = fPct >= 100 ? '¡LISTA!' : `${fPct}%`;
      spBtn.classList.toggle('ring-2', fPct >= 100);
      spBtn.classList.toggle('ring-amber-300', fPct >= 100);
    }

    const activeBoss = enemies.find((e) => e.isBoss && e.hp > 0);
    const bossWrap = q('#br-boss-wrap');
    if (activeBoss) {
      bossWrap.classList.remove('hidden');
      q('#br-boss-name').textContent = `👺 ${activeBoss.name}`;
      const bp = Math.max(0, Math.round((activeBoss.hp / activeBoss.maxHp) * 100));
      q('#br-boss-pct').textContent = `${bp}%`;
      q('#br-boss-bar').style.width = `${bp}%`;
    } else {
      bossWrap.classList.add('hidden');
    }
  }

  function spawnWave(wNum) {
    wave = wNum;
    bannerTimer = 1.6;
    enemies = [];
    props = [];

    const stageBoss = wave % 3 === 0;
    bannerText = stageBoss ? `⚠️ JEFE PISO ${wave / 3}` : `🥋 OLEADA ${wave}`;

    // Sacos rompedibles (sueltan comida o Coins!)
    const bagCount = 1 + (wave % 2);
    for (let b = 0; b < bagCount; b += 1) {
      props.push({
        x: 80 + b * 190 + Math.random() * 35,
        y: FLOOR_TOP + 45 + Math.random() * 110,
        hp: 25,
        drop: b === 0 ? 'food' : 'coin',
      });
    }

    const count = stageBoss ? 2 : Math.min(8, 3 + wave);
    for (let i = 0; i < count; i += 1) {
      const fromLeft = i % 2 === 0;
      const tier = i % 3;
      enemies.push({
        id: `${wNum}_${i}`,
        name: tier === 2 ? 'Ninja' : tier === 1 ? 'Grappler' : 'Striker',
        x: fromLeft ? -24 - i * 32 : W + 24 + i * 32,
        y: FLOOR_TOP + 25 + ((i * 39) % (FLOOR_BOT - FLOOR_TOP - 40)),
        z: 0,
        vz: 0,
        facing: fromLeft ? 1 : -1,
        hp: (38 + wave * 9) * (tier === 1 ? 1.35 : 1),
        maxHp: (38 + wave * 9) * (tier === 1 ? 1.35 : 1),
        speed: tier === 2 ? 78 : tier === 1 ? 52 : 64,
        giColor: tier === 2 ? '#1E293B' : tier === 1 ? '#1D4ED8' : '#E2E8F0',
        beltColor: tier === 2 ? '#EF4444' : tier === 1 ? '#7C3AED' : '#0F172A',
        stunTimer: 0,
        atkCd: 1.0 + Math.random() * 0.9,
        atkAnim: 0,
        flash: 0,
        isBoss: false,
      });
    }

    if (stageBoss) {
      const floorNum = wave / 3;
      const bossNames = ['SENSEI KURO', 'COLOSO SAMBO', 'GRAN MAESTRO FÉNIX'];
      const bMaxHp = 180 + floorNum * 75;
      enemies.push({
        id: `boss_${wNum}`,
        name: bossNames[(floorNum - 1) % bossNames.length],
        x: W + 40,
        y: (FLOOR_TOP + FLOOR_BOT) * 0.52,
        z: 0,
        vz: 0,
        facing: -1,
        hp: bMaxHp,
        maxHp: bMaxHp,
        speed: 58 + floorNum * 4,
        giColor: '#450A0A',
        beltColor: '#FACC15',
        stunTimer: 0,
        atkCd: 1.2,
        atkAnim: 0,
        flash: 0,
        isBoss: true,
      });
      soundEngine.play('beep');
    }
    syncHud();
  }

  function resetMatch() {
    const belt = currentBelt();
    player.maxHp = 100 + belt.bonus.hp;
    player.hp = player.maxHp;
    player.x = 110;
    player.y = 260;
    player.z = 0;
    player.vz = 0;
    player.facing = 1;
    player.fury = 40;
    player.comboStep = 0;
    player.comboResetCd = 0;
    player.attackTimer = 0;
    player.invuln = 1.2;

    score = 0;
    kos = 0;
    hitsCombo = 0;
    hitsComboTimer = 0;
    shakeTimer = 0;
    usedRevive = false;
    pickups = [];
    sparks = [];
    floatTexts = [];
    shockwaves = [];
    spawnWave(1);
  }

  function startMatch() {
    soundEngine.unlock();
    soundEngine.play('go');
    triggerHaptic('medium');
    resetMatch();
    phase = 'playing';
    q('#br-root')?.classList.add('game-shell-playing');
    q('#br-overlay-ready').classList.add('hidden');
    q('#br-overlay-over').classList.add('hidden');
    q('#br-overlay-pause').classList.add('hidden');
    q('#br-pause-btn').classList.remove('hidden');
    q('#br-pause-btn').textContent = '⏸';
    lastTs = performance.now();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function setPaused(nextPaused) {
    if (nextPaused && phase === 'playing') {
      phase = 'paused';
      q('#br-overlay-pause').classList.remove('hidden');
      q('#br-pause-btn').textContent = '▶';
    } else if (!nextPaused && phase === 'paused') {
      phase = 'playing';
      q('#br-overlay-pause').classList.add('hidden');
      q('#br-pause-btn').textContent = '⏸';
      lastTs = performance.now();
    }
  }

  function endMatch() {
    phase = 'gameover';
    q('#br-root')?.classList.remove('game-shell-playing');
    soundEngine.play('crash');
    triggerHaptic('error');
    q('#br-pause-btn').classList.add('hidden');
    q('#br-overlay-pause').classList.add('hidden');

    const finalScore = Math.round(score);
    q('#br-over-score').textContent = formatNum(finalScore);
    q('#br-over-meta').textContent = `Oleada ${wave} · ${kos} K.O. · guardando...`;
    q('#br-revive-btn').classList.toggle('hidden', usedRevive);
    q('#br-double-btn').classList.add('hidden');
    q('#br-overlay-over').classList.remove('hidden');

    api
      .submitArcadeRun('brawl', {
        score: finalScore,
        waveOrLevel: wave,
        detail: `Oleada ${wave} · ${kos} K.O.`,
        skinId: activeGi().id,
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
          q('#br-best-hud').textContent = formatNum(myBestScore);
          if (finalScore >= 1800) launchConfetti({ particleCount: 45 });
        }
        q('#br-over-meta').textContent = `Oleada ${wave} · ${kos} K.O. · +${res.coinsAward || 0} ⚡ & +XP Cinturón`;
        attachDoubleRewardButton(q('#br-double-btn'), ctx, {
          baseCoins: Math.max(30, res.coinsAward || 35),
        });
        syncBeltUI();
        renderGiShop();
        renderLeaderboard();
      })
      .catch(() => {});
  }

  async function handleRevive() {
    if (usedRevive || phase !== 'gameover') return;
    soundEngine.play('click');
    const btn = q('#br-revive-btn');
    btn.disabled = true;
    try {
      await ctx.watchRewardedAd('revive');
      usedRevive = true;
      player.hp = player.maxHp;
      player.fury = 100;
      player.invuln = 2.5;
      phase = 'playing';
      q('#br-root')?.classList.add('game-shell-playing');
      q('#br-overlay-over').classList.add('hidden');
      q('#br-pause-btn').classList.remove('hidden');
      q('#br-pause-btn').textContent = '⏸';
      triggerSpecial();
      lastTs = performance.now();
    } catch (err) {
      ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
    } finally {
      btn.disabled = false;
    }
  }

  function dealHitBox(reachX, reachY, dmg, knockX, isLauncher = false, isFinisher = false) {
    const beltMult = currentBelt().bonus.dmg;
    const finalDmg = Math.round(dmg * beltMult);
    let hitAny = false;

    for (const en of enemies) {
      if (en.hp <= 0) continue;
      const dx = (en.x - player.x) * player.facing;
      const dy = Math.abs(en.y - player.y);
      const inRange = isFinisher
        ? Math.hypot(en.x - player.x, en.y - player.y) < reachX
        : dx > -16 && dx < reachX && dy < reachY;

      if (inRange) {
        hitAny = true;
        en.hp -= finalDmg;
        en.flash = 0.14;
        en.stunTimer = isLauncher || isFinisher ? 0.85 : 0.38;
        en.x = Math.max(18, Math.min(W - 18, en.x + (en.x >= player.x ? 1 : -1) * knockX));
        if (isLauncher && en.z === 0) en.vz = 230;
        score += finalDmg * 3;
        addSparks(en.x, en.y - 26 - en.z, isFinisher ? '#FACC15' : '#FB7185', isFinisher ? 18 : 8);
        addFloat(en.x, en.y - 52 - en.z, `-${finalDmg}`, isFinisher ? '#FDE047' : '#FFFFFF');

        if (en.hp <= 0) {
          kos += 1;
          score += en.isBoss ? 750 : 180;
          soundEngine.play(en.isBoss ? 'finish' : 'explode');
          addSparks(en.x, en.y - 24, '#F59E0B', 20);
          addFloat(en.x, en.y - 60, en.isBoss ? '🏆 ¡JEFE K.O.!' : '💥 K.O.!', '#34D399');
        }
      }
    }

    // Romper sacos de entrenamiento
    for (let i = props.length - 1; i >= 0; i -= 1) {
      const pr = props[i];
      const dx = (pr.x - player.x) * player.facing;
      const dy = Math.abs(pr.y - player.y);
      if (Math.hypot(pr.x - player.x, pr.y - player.y) < (isFinisher ? reachX : 54) || (dx > -12 && dx < reachX && dy < reachY)) {
        hitAny = true;
        pr.hp -= finalDmg;
        addSparks(pr.x, pr.y - 20, '#FBBF24', 7);
        if (pr.hp <= 0) {
          pickups.push({ x: pr.x, y: pr.y, kind: pr.drop, life: 12 });
          props.splice(i, 1);
          soundEngine.play('slide');
        }
      }
    }

    if (hitAny) {
      hitsCombo += 1;
      hitsComboTimer = 2.6;
      player.fury = Math.min(100, player.fury + (isFinisher ? 0 : 12));
      if (!isFinisher) soundEngine.play('stamp');
      triggerHaptic(isFinisher || isLauncher ? 'medium' : 'light');
      const cEl = q('#br-combo-hud');
      if (hitsCombo >= 2 && cEl) {
        cEl.textContent = `${hitsCombo} HITS`;
        cEl.classList.remove('hidden');
      }
      if (isLauncher || isFinisher) shakeTimer = 0.24;
    }
    syncHud();
  }

  function triggerPunch() {
    if (phase !== 'playing' || player.attackTimer > 0.04) return;
    if (player.z > 6) {
      player.attackKind = 'kick';
      player.attackTimer = 0.26;
      soundEngine.play('jump');
      dealHitBox(64, 34, 24, 24, true, false);
      return;
    }

    if (player.comboResetCd <= 0) player.comboStep = 0;
    player.comboStep = (player.comboStep % 3) + 1;
    player.comboResetCd = 0.65;
    player.attackKind = player.comboStep === 3 ? 'upper' : `punch${player.comboStep}`;
    player.attackTimer = player.comboStep === 3 ? 0.28 : 0.17;
    soundEngine.play('card');
    const isEnd = player.comboStep === 3;
    dealHitBox(isEnd ? 64 : 56, 30, isEnd ? 26 : 15, isEnd ? 28 : 9, isEnd, false);
  }

  function triggerJump() {
    if (phase !== 'playing' || player.z > 1) return;
    player.vz = 385;
    soundEngine.play('jump');
    triggerHaptic('light');
  }

  function triggerSpecial() {
    if (phase !== 'playing') return;
    if (player.fury < 100) {
      ctx.showToast(`Cargá la Llave BJJ al 100% (${Math.round(player.fury)}%)`, '🥋');
      return;
    }
    player.fury = 0;
    player.invuln = 1.3;
    player.attackKind = 'grab';
    player.attackTimer = 0.38;
    shockwaves.push({ x: player.x, y: player.y, r: 12, maxR: 120 });
    soundEngine.play('emp');
    triggerHaptic('success');
    const moveName = FINISHER_MOVES[Math.floor(Math.random() * FINISHER_MOVES.length)];
    addFloat(player.x, player.y - 68, `🥋 ¡${moveName}!`, '#FDE047');
    dealHitBox(125, 85, 58, 42, true, true);
  }

  function update(dt) {
    if (phase !== 'playing') return;

    if (bannerTimer > 0) bannerTimer -= dt;
    if (shakeTimer > 0) shakeTimer -= dt;
    if (player.invuln > 0) player.invuln -= dt;
    if (player.attackTimer > 0) player.attackTimer -= dt;
    if (player.comboResetCd > 0) player.comboResetCd -= dt;
    if (hitsComboTimer > 0) {
      hitsComboTimer -= dt;
      if (hitsComboTimer <= 0) {
        hitsCombo = 0;
        q('#br-combo-hud').classList.add('hidden');
      }
    }

    // Movimiento 2.5D (Teclado + Joystick virtual)
    let mx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let my = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (Math.abs(joyVec.x) > 0.08 || Math.abs(joyVec.y) > 0.08) {
      mx = joyVec.x;
      my = joyVec.y;
    }
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    if (mx !== 0) player.facing = mx > 0 ? 1 : -1;
    player.x = Math.max(20, Math.min(W - 20, player.x + mx * 155 * dt));
    player.y = Math.max(FLOOR_TOP + 12, Math.min(FLOOR_BOT, player.y + my * 105 * dt));
    if (mag > 0.1 && player.z <= 1) player.walkAnim += dt * 11;

    // Salto eje Z real
    if (player.z > 0 || player.vz > 0) {
      player.z += player.vz * dt;
      player.vz -= 980 * dt;
      if (player.z <= 0) {
        player.z = 0;
        player.vz = 0;
      }
    }

    // IA de enemigos avanzando hacia el jugador en profundidad X+Y
    let aliveCount = 0;
    for (const en of enemies) {
      if (en.hp <= 0) continue;
      aliveCount += 1;
      if (en.flash > 0) en.flash -= dt;
      if (en.atkAnim > 0) en.atkAnim -= dt;
      if (en.z > 0 || en.vz !== 0) {
        en.z += en.vz * dt;
        en.vz -= 920 * dt;
        if (en.z <= 0) { en.z = 0; en.vz = 0; }
      }
      if (en.stunTimer > 0) {
        en.stunTimer -= dt;
        continue;
      }

      const targetX = player.x + (en.x >= player.x ? 38 : -38);
      const dx = targetX - en.x;
      const dy = player.y - en.y;
      en.facing = player.x >= en.x ? 1 : -1;

      if (Math.hypot(dx, dy) > 10) {
        const d = Math.hypot(dx, dy);
        en.x += (dx / d) * en.speed * dt;
        en.y += (dy / d) * en.speed * 0.72 * dt;
        en.y = Math.max(FLOOR_TOP + 12, Math.min(FLOOR_BOT, en.y));
      }

      en.atkCd -= dt;
      if (en.atkCd <= 0 && Math.abs(player.x - en.x) < 46 && Math.abs(player.y - en.y) < 22 && player.z < 18) {
        en.atkCd = en.isBoss ? 1.1 : 1.55;
        en.atkAnim = 0.24;
        if (player.invuln <= 0) {
          const dmg = en.isBoss ? 16 : 9 + Math.floor(wave / 2);
          player.hp = Math.max(0, player.hp - dmg);
          player.invuln = 0.65;
          player.fury = Math.min(100, player.fury + 8);
          shakeTimer = 0.18;
          soundEngine.play('wrong');
          triggerHaptic('error');
          addSparks(player.x, player.y - 26, '#EF4444', 7);
          addFloat(player.x, player.y - 54, `-${dmg} HP`, '#FB7185');
          if (player.hp <= 0) {
            syncHud();
            endMatch();
            return;
          }
        }
      }
    }

    // Recoger ítems caídos en el tatami
    for (let i = pickups.length - 1; i >= 0; i -= 1) {
      const pk = pickups[i];
      pk.life -= dt;
      if (Math.hypot(pk.x - player.x, pk.y - player.y) < 34 && player.z < 24) {
        if (pk.kind === 'food') {
          player.hp = Math.min(player.maxHp, player.hp + 35);
          soundEngine.play('powerup');
          addFloat(player.x, player.y - 46, '🍙 +35 HP!', '#34D399');
        } else {
          score += 200;
          player.fury = Math.min(100, player.fury + 20);
          soundEngine.play('coin');
          addFloat(player.x, player.y - 46, '⚡ +200 PTS', '#FACC15');
        }
        triggerHaptic('success');
        pickups.splice(i, 1);
      } else if (pk.life <= 0) {
        pickups.splice(i, 1);
      }
    }

    // Ondas de llave + chispas + flotantes
    for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
      shockwaves[i].r += 340 * dt;
      if (shockwaves[i].r >= shockwaves[i].maxR) shockwaves.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const sp = sparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) sparks.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i -= 1) {
      floatTexts[i].y -= 32 * dt;
      floatTexts[i].life -= dt;
      if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
    }

    // Siguiente Oleada al limpiar piso
    if (aliveCount === 0) {
      score += 250 + wave * 60;
      player.hp = Math.min(player.maxHp, player.hp + 12);
      soundEngine.play('lap');
      spawnWave(wave + 1);
    }
    syncHud();
  }

  function drawFighter({ x, y, z = 0, facing = 1, giColor, beltColor, trim = '#F8FAFC', hpRatio = 1, isPlayer = false, attacking = null, stunned = false, flash = false, isBoss = false, walk = 0, nowMs = 0 }) {
    // Escala perspectiva según profundidad Y del tatami!
    const depthScale = (0.86 + ((y - FLOOR_TOP) / (FLOOR_BOT - FLOOR_TOP)) * 0.24) * (isBoss ? 1.24 : 1.0);
    const shadowScale = Math.max(0.45, 1 - z / 110);

    // Sombra ovalada proyectada siempre sobre el piso Y (esencial en 2.5D!)
    c2d.fillStyle = 'rgba(0,0,0,0.45)';
    c2d.beginPath();
    c2d.ellipse(x, y, 16 * depthScale * shadowScale, 6 * depthScale * shadowScale, 0, 0, Math.PI * 2);
    c2d.fill();

    c2d.save();
    c2d.translate(x, y - z);
    c2d.scale(depthScale * facing, depthScale);

    const legBob = Math.sin(walk) * 3.5;

    // Piernas pantalón kimono
    c2d.fillStyle = flash ? '#FFFFFF' : giColor;
    c2d.fillRect(-8, -16 + legBob * 0.5, 6, 16);
    c2d.fillRect(2, -16 - legBob * 0.5, 6, 16);

    // Torso kimono + solapa
    c2d.fillStyle = flash ? '#FFFFFF' : giColor;
    c2d.beginPath();
    c2d.roundRect(-11, -40, 22, 25, 4);
    c2d.fill();

    c2d.strokeStyle = trim;
    c2d.lineWidth = 1.5;
    c2d.beginPath();
    c2d.moveTo(-4, -39);
    c2d.lineTo(3, -24);
    c2d.stroke();

    // Cinturón BJJ real en la cintura!
    c2d.fillStyle = beltColor;
    c2d.fillRect(-11, -21, 22, 4);

    // Cabeza + cinta marcial
    c2d.fillStyle = '#FDBA74';
    c2d.beginPath();
    c2d.arc(0, -49, 8.5, 0, Math.PI * 2);
    c2d.fill();
    c2d.fillStyle = isPlayer ? '#EF4444' : isBoss ? '#FACC15' : '#0F172A';
    c2d.fillRect(-8.5, -54, 17, 4);
    // Ojo mirando al frente
    c2d.fillStyle = '#0F172A';
    c2d.fillRect(3, -50, 2.5, 2.5);

    // Brazos / Animación de Golpe o Patada Aérea
    if (attacking) {
      c2d.fillStyle = flash ? '#FFFFFF' : '#FDBA74';
      if (attacking === 'kick') {
        c2d.fillStyle = giColor;
        c2d.fillRect(6, -18, 20, 7);
      } else if (attacking === 'upper' || attacking === 'grab') {
        c2d.fillStyle = '#FDE047';
        c2d.beginPath();
        c2d.arc(19, -34, 8, 0, Math.PI * 2);
        c2d.fill();
      } else {
        c2d.fillRect(8, -35, 16, 6);
        c2d.fillStyle = '#FACC15';
        c2d.beginPath();
        c2d.arc(24, -32, 5, 0, Math.PI * 2);
        c2d.fill();
      }
    } else {
      c2d.fillStyle = giColor;
      c2d.fillRect(6, -36, 7, 13);
    }

    if (stunned) {
      c2d.fillStyle = '#FACC15';
      c2d.beginPath();
      c2d.arc(Math.sin(nowMs / 80) * 8, -62, 2.4, 0, Math.PI * 2);
      c2d.arc(-Math.sin(nowMs / 80) * 8, -62, 2.4, 0, Math.PI * 2);
      c2d.fill();
    }

    c2d.restore();

    // Mini barra de vida sobre enemigos
    if (!isPlayer && hpRatio < 1) {
      const bw = isBoss ? 46 : 28;
      c2d.fillStyle = 'rgba(0,0,0,0.75)';
      c2d.fillRect(x - bw / 2, y - z - 66 * depthScale, bw, 4);
      c2d.fillStyle = isBoss ? '#F43F5E' : '#F59E0B';
      c2d.fillRect(x - bw / 2, y - z - 66 * depthScale, bw * Math.max(0, hpRatio), 4);
    }
  }

  function render(nowMs) {
    const st = DOJO_STAGES[Math.floor((wave - 1) / 3) % DOJO_STAGES.length];
    c2d.save();
    if (shakeTimer > 0) {
      c2d.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
    }

    // Pared trasera del Dojo en perspectiva 2.5D
    const wallG = c2d.createLinearGradient(0, 0, 0, FLOOR_TOP);
    wallG.addColorStop(0, st.wallTop);
    wallG.addColorStop(1, st.wallBot);
    c2d.fillStyle = wallG;
    c2d.fillRect(0, 0, W, FLOOR_TOP);

    // Ventanales Shoji + Farolillos Japoneses
    for (let sx = 24; sx < W - 20; sx += 90) {
      c2d.fillStyle = 'rgba(254, 243, 199, 0.08)';
      c2d.strokeStyle = 'rgba(255,255,255,0.12)';
      c2d.lineWidth = 2;
      c2d.fillRect(sx, 24, 58, 92);
      c2d.strokeRect(sx, 24, 58, 92);
      c2d.beginPath();
      c2d.moveTo(sx + 29, 24);
      c2d.lineTo(sx + 29, 116);
      c2d.moveTo(sx, 70);
      c2d.lineTo(sx + 58, 70);
      c2d.stroke();

      // Farol rojo brillante
      const lx = sx + 29 + Math.sin(nowMs / 450 + sx) * 2;
      c2d.fillStyle = '#EF4444';
      c2d.beginPath();
      c2d.ellipse(lx, 26, 7, 10, 0, 0, Math.PI * 2);
      c2d.fill();
    }

    // Cartel Dojo
    c2d.fillStyle = 'rgba(0,0,0,0.55)';
    c2d.fillRect(W / 2 - 96, 122, 192, 22);
    c2d.strokeStyle = st.accent;
    c2d.lineWidth = 1.5;
    c2d.strokeRect(W / 2 - 96, 122, 192, 22);
    c2d.font = '800 10px "Plus Jakarta Sans", Inter, sans-serif';
    c2d.textAlign = 'center';
    c2d.fillStyle = '#FDE68A';
    c2d.fillText(st.name, W / 2, 137);

    // Suelo de Tatami en perspectiva convergente
    const matG = c2d.createLinearGradient(0, FLOOR_TOP, 0, H);
    matG.addColorStop(0, st.matA);
    matG.addColorStop(1, st.matB);
    c2d.fillStyle = matG;
    c2d.fillRect(0, FLOOR_TOP, W, H - FLOOR_TOP);

    // Líneas de profundidad del tatami (convergen arriba!)
    c2d.strokeStyle = 'rgba(255,255,255,0.1)';
    c2d.lineWidth = 1;
    for (let i = -3; i <= 3; i += 1) {
      c2d.beginPath();
      c2d.moveTo(W / 2 + i * 52, FLOOR_TOP);
      c2d.lineTo(W / 2 + i * 86, H);
      c2d.stroke();
    }
    for (let ry = FLOOR_TOP + 34; ry < H; ry += 42) {
      c2d.beginPath();
      c2d.moveTo(0, ry);
      c2d.lineTo(W, ry);
      c2d.stroke();
    }

    // Ondas de Llave BJJ
    shockwaves.forEach((sw) => {
      c2d.strokeStyle = '#FACC15';
      c2d.lineWidth = 3;
      c2d.globalAlpha = Math.max(0, 1 - sw.r / sw.maxR);
      c2d.beginPath();
      c2d.ellipse(sw.x, sw.y, sw.r, sw.r * 0.42, 0, 0, Math.PI * 2);
      c2d.stroke();
      c2d.globalAlpha = 1;
    });

    // Painter's Algorithm por profundidad Y (los más atrás se dibujan primero!)
    const belt = currentBelt();
    const gi = activeGi();
    const renderables = [];

    props.forEach((pr) => renderables.push({ kind: 'prop', y: pr.y, obj: pr }));
    pickups.forEach((pk) => renderables.push({ kind: 'pickup', y: pk.y, obj: pk }));
    enemies.forEach((en) => {
      if (en.hp > 0) renderables.push({ kind: 'enemy', y: en.y, obj: en });
    });
    const blink = player.invuln > 0 && Math.floor(nowMs / 80) % 2 === 0;
    if (!blink && phase !== 'gameover') {
      renderables.push({ kind: 'player', y: player.y, obj: player });
    }

    renderables.sort((a, b) => a.y - b.y);

    for (const item of renderables) {
      if (item.kind === 'prop') {
        const pr = item.obj;
        c2d.fillStyle = 'rgba(0,0,0,0.4)';
        c2d.beginPath();
        c2d.ellipse(pr.x, pr.y, 15, 5, 0, 0, Math.PI * 2);
        c2d.fill();
        c2d.fillStyle = '#92400E';
        c2d.strokeStyle = '#F59E0B';
        c2d.lineWidth = 1.5;
        c2d.fillRect(pr.x - 13, pr.y - 34, 26, 34);
        c2d.strokeRect(pr.x - 13, pr.y - 34, 26, 34);
      } else if (item.kind === 'pickup') {
        const pk = item.obj;
        const bob = Math.sin(nowMs / 130) * 3;
        c2d.font = '18px sans-serif';
        c2d.textAlign = 'center';
        c2d.fillText(pk.kind === 'food' ? '🍙' : '⚡', pk.x, pk.y - 6 + bob);
      } else if (item.kind === 'enemy') {
        const en = item.obj;
        drawFighter({
          x: en.x,
          y: en.y,
          z: en.z,
          facing: en.facing,
          giColor: en.giColor,
          beltColor: en.beltColor,
          hpRatio: en.hp / en.maxHp,
          attacking: en.atkAnim > 0 ? 'punch1' : null,
          stunned: en.stunTimer > 0,
          flash: en.flash > 0,
          isBoss: en.isBoss,
          walk: nowMs * 0.008,
          nowMs,
        });
      } else {
        drawFighter({
          x: player.x,
          y: player.y,
          z: player.z,
          facing: player.facing,
          giColor: gi.primary,
          beltColor: belt.tier.bg,
          trim: gi.trim,
          isPlayer: true,
          attacking: player.attackTimer > 0 ? player.attackKind : null,
          walk: player.walkAnim,
          nowMs,
        });
      }
    }

    // Chispas y textos flotantes
    sparks.forEach((sp) => {
      c2d.globalAlpha = Math.max(0, sp.life * 2);
      c2d.fillStyle = sp.color;
      c2d.fillRect(sp.x - sp.r / 2, sp.y - sp.r / 2, sp.r, sp.r);
    });
    c2d.globalAlpha = 1;

    floatTexts.forEach((ft) => {
      c2d.globalAlpha = Math.max(0.15, Math.min(1, (ft.life / ft.maxLife) * 1.35));
      c2d.font = '900 13px "Plus Jakarta Sans", Inter, sans-serif';
      c2d.textAlign = 'center';
      c2d.lineWidth = 3;
      c2d.strokeStyle = 'rgba(0, 0, 0, 0.92)';
      c2d.strokeText(ft.text, ft.x, ft.y);
      c2d.fillStyle = ft.color;
      c2d.fillText(ft.text, ft.x, ft.y);
    });
    c2d.globalAlpha = 1;

    if (bannerTimer > 0 && phase === 'playing') {
      c2d.globalAlpha = Math.min(1, bannerTimer);
      c2d.font = '900 20px "Plus Jakarta Sans", Inter, sans-serif';
      c2d.textAlign = 'center';
      c2d.fillStyle = '#FDE047';
      c2d.fillText(bannerText, W / 2, H * 0.44);
      c2d.globalAlpha = 1;
    }

    c2d.restore();
  }

  function loop(ts) {
    if (unmounted) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - (lastTs || ts)) / 1000));
    lastTs = ts;
    update(dt);
    render(ts);
    rafId = requestAnimationFrame(loop);
  }

  function renderGiShop() {
    const grid = q('#br-gi-grid');
    if (!grid) return;
    const p = ctx.state.profile || {};
    const unlocked = new Set(p.bjjUnlocked || ['classic_white']);
    const equipped = p.bjjGi || 'classic_white';

    grid.innerHTML = gis
      .map((g) => {
        const owned = unlocked.has(g.id) || g.priceCoins === 0 || (p.isPro && g.proFree);
        const active = equipped === g.id;
        return `
          <button type="button" data-br-gi="${g.id}"
            class="p-1.5 rounded-xl border text-center transition active:scale-95 space-y-1 ${
              active ? 'bg-amber-500/20 border-amber-400/70 shadow' : 'bg-tg-bg/75 border-white/8 hover:bg-tg-card-hover'
            }">
            <div class="w-6 h-4 mx-auto rounded-md border border-white/25" style="background:linear-gradient(135deg,${g.primary},${g.trim})"></div>
            <p class="text-[9px] font-extrabold text-white truncate">${escapeHTML(g.name.replace(/^Gi\s+/, '').replace('No-Gi Rojo', 'No-Gi').replace('Fénix PRO', 'Fénix'))}</p>
            <p class="text-[8px] font-bold ${active ? 'text-amber-200' : owned ? 'text-emerald-300' : 'text-amber-300'} truncate">
              ${active ? '✓' : owned ? g.tag : `⚡${g.priceCoins}`}
            </p>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-br-gi]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        const giObj = gis.find((g) => g.id === btn.dataset.brGi);
        try {
          const res = await api.selectArcadeSkin('brawl', btn.dataset.brGi);
          if (res.profile) ctx.updateProfile(res.profile);
          ctx.showToast(res.message || 'Kimono equipado (también en BJJ Arena)', '🥋');
          renderGiShop();
        } catch (err) {
          if (giObj && giObj.priceCoins > 0 && /necesitás/i.test(err.message || '')) {
            showQuickCoinsPrompt(ctx, {
              itemName: giObj.name,
              priceCoins: giObj.priceCoins,
              onCoinsAdded: () => renderGiShop(),
            });
          } else {
            ctx.showToast(err.message || 'Necesitás más Coins', '⚡');
          }
        }
      });
    });
  }

  function renderLeaderboard() {
    const scopeBox = q('#br-lb-scope');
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
    const list = q('#br-board-list');
    if (!list) return;
    const rows = lbScope === 'group' ? groupLeaderboard : leaderboard;
    if (!rows.length) {
      list.innerHTML =
        lbScope === 'group'
          ? `<p class="text-[11px] text-slate-400 text-center py-2">${
              hasGroup
                ? 'Nadie de tu grupo entró al Dojo hoy todavía. ¡Sé el primero!'
                : 'Abrí Dojo Brawl desde un grupo de Telegram para competir contra tu academia.'
            }</p>`
          : '<p class="text-[11px] text-slate-400 text-center py-2">Entrá al tatami hoy y liderá el Dojo 2.5D.</p>';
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
          <span class="font-black text-amber-300 tabular-nums shrink-0">${formatNum(r.score)} pts · O${r.wave_or_level}</span>
        </div>
      `
      )
      .join('');
  }

  // Joystick virtual 360° en #br-joy-pad
  const joyPad = q('#br-joy-pad');
  const joyKnob = q('#br-joy-knob');
  function updateJoy(clientX, clientY) {
    const rect = joyPad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.34;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    joyVec = { x: dx / maxR, y: dy / maxR };
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  function resetJoy() {
    joyActiveId = null;
    joyVec = { x: 0, y: 0 };
    joyKnob.style.transform = 'translate(0px, 0px)';
  }
  joyPad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    joyActiveId = e.pointerId;
    joyPad.setPointerCapture?.(e.pointerId);
    updateJoy(e.clientX, e.clientY);
  });
  joyPad.addEventListener('pointermove', (e) => {
    if (joyActiveId !== e.pointerId) return;
    updateJoy(e.clientX, e.clientY);
  });
  joyPad.addEventListener('pointerup', resetJoy);
  joyPad.addEventListener('pointercancel', resetJoy);

  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { if (phase === 'playing') e.preventDefault(); keys.up = true; }
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { if (phase === 'playing') e.preventDefault(); keys.down = true; }
    if ((e.key === 'j' || e.key === 'J' || e.key === 'z' || e.key === 'Z') && phase === 'playing') triggerPunch();
    if ((e.key === ' ' || e.key === 'k' || e.key === 'K') && phase === 'playing') { e.preventDefault(); triggerJump(); }
    if ((e.key === 'l' || e.key === 'L' || e.key === 'x' || e.key === 'X') && phase === 'playing') triggerSpecial();
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (phase === 'playing' || phase === 'paused')) {
      e.preventDefault();
      setPaused(phase === 'playing');
    }
  };
  const onKeyUp = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
  };
  const onVisChange = () => {
    if (document.hidden && phase === 'playing') setPaused(true);
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('visibilitychange', onVisChange);

  q('#br-punch-btn').addEventListener('pointerdown', (e) => { e.preventDefault(); triggerPunch(); });
  q('#br-jump-btn').addEventListener('pointerdown', (e) => { e.preventDefault(); triggerJump(); });
  q('#br-special-btn').addEventListener('click', triggerSpecial);
  q('#br-start-btn').addEventListener('click', startMatch);
  q('#br-retry-btn').addEventListener('click', startMatch);
  q('#br-pause-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(phase === 'playing'); });
  q('#br-resume-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(false); });
  q('#br-restart-pause-btn').addEventListener('click', startMatch);
  q('#br-revive-btn').addEventListener('click', handleRevive);
  q('#br-share-btn').addEventListener('click', async () => {
    soundEngine.play('click');
    const belt = currentBelt();
    const shareUrl = buildAppShareUrl({
      startParam: 'brawl',
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
      fallbackQuery: { app: 'brawl' },
    });
    const text = `🥊 Dojo Brawl 2.5D (Cinturón ${belt.tier.label}): llegué a la Oleada ${wave} con ${formatNum(Math.round(score))} pts (${kos} K.O.). ¿Podés limpiar el Dojo? 👇`;
    await copyToClipboard(`${text}\n${shareUrl}`);
    shareViaTelegram({ shareUrl, text });
  });

  syncBeltUI();
  renderGiShop();
  renderLeaderboard();
  api
    .getArcadeToday('brawl', ctx.state.tgCtx?.chatInstance)
    .then((res) => {
      if (unmounted) return;
      dayKey = res.dayKey || dayKey;
      if (Array.isArray(res.catalog) && res.catalog.length) gis = res.catalog;
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup || ctx.state.tgCtx?.chatInstance);
      myBestScore = res.myBest?.score || 0;
      if (res.profile) ctx.updateProfile(res.profile);
      q('#br-best-hud').textContent = formatNum(myBestScore);
      q('#br-day-label').textContent = dayKey;
      syncBeltUI();
      renderGiShop();
      renderLeaderboard();
    })
    .catch(() => {});

  rafId = requestAnimationFrame(loop);

  return {
    onProfileUpdated() {
      syncBeltUI();
      renderGiShop();
    },
    unmount() {
      unmounted = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVisChange);
    },
  };
}
