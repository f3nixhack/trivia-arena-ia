/**
 * Módulo #11 de F3nix Hub: 🚀 GALACTIC PHOENIX 88 (Estilo Galaga / 1942 / Raiden Neo-Arcade 60fps).
 * - Control táctil 1 dedo (auto-disparo) + patrones geométricos de proyectiles neón.
 * - Cápsulas de poder: Disparo Triple, Láser Plasma, Drones Escolta (×2), Escudo y Bomba PEM limpia-pantalla.
 * - Jefes gigantes cada 5 oleadas con torretas destructibles y barra de vida + fondo espacial parallax 3 capas.
 * - Hangar de 5 naves + Ranking Diario + Revivir con Escudo & PEM + x2 Coins (Adsgram / PRO).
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

const W = 360;
const H = 480;

const DEFAULT_SHIPS = [
  { id: 'mk88', name: 'Phoenix 88', tag: 'Equilibrada', priceCoins: 0, proFree: true, hull: '#F8FAFC', wing: '#EF4444', glow: '#38BDF8', fireRate: 1.0, startDrones: 0, startBombs: 1, startShield: false, startWeapon: 'normal' },
  { id: 'viper', name: 'Viper Cian', tag: '+20% Cadencia', priceCoins: 150, proFree: true, hull: '#22D3EE', wing: '#0284C7', glow: '#67E8F9', fireRate: 1.2, startDrones: 0, startBombs: 1, startShield: false, startWeapon: 'normal' },
  { id: 'valkyrie', name: 'Valkyrie', tag: '1 Dron inicial', priceCoins: 300, proFree: true, hull: '#FACC15', wing: '#1E293B', glow: '#FDE047', fireRate: 1.1, startDrones: 1, startBombs: 1, startShield: false, startWeapon: 'normal' },
  { id: 'spectre', name: 'Spectre', tag: 'Escudo + 2 PEM', priceCoins: 450, proFree: true, hull: '#C084FC', wing: '#6D28D9', glow: '#F472B6', fireRate: 1.14, startDrones: 0, startBombs: 2, startShield: true, startWeapon: 'normal' },
  { id: 'solar_pro', name: 'Solar PRO', tag: 'PRO · Triple', priceCoins: 900, proFree: true, hull: '#F97316', wing: '#FACC15', glow: '#38BDF8', fireRate: 1.22, startDrones: 1, startBombs: 2, startShield: true, startWeapon: 'triple' },
];

const POWERUP_META = {
  triple: { icon: '⚡', label: 'TRIPLE', color: '#FACC15' },
  laser: { icon: '💠', label: 'LÁSER', color: '#22D3EE' },
  drone: { icon: '🛸', label: 'DRON', color: '#A855F7' },
  bomb: { icon: '💣', label: 'PEM', color: '#F43F5E' },
  shield: { icon: '🛡️', label: 'ESCUDO', color: '#34D399' },
};

export function mountPhoenixApp(container, ctx) {
  let dayKey = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  let ships = DEFAULT_SHIPS;
  let leaderboard = [];
  let groupLeaderboard = [];
  let hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
  let lbScope = 'global';
  let myBestScore = 0;

  let phase = 'ready'; // ready | playing | paused | gameover
  let rafId = null;
  let lastTs = 0;
  let unmounted = false;

  // Parallax 3 capas
  const stars = Array.from({ length: 78 }, (_, i) => ({
    x: Math.random() * W,
    y: Math.random() * H,
    layer: i % 3,
    size: (i % 3) * 0.75 + 1.1,
    speed: (i % 3) * 42 + 28,
    color: i % 9 === 0 ? '#67E8F9' : i % 11 === 0 ? '#F472B6' : '#E2E8F0',
  }));

  // Estado del jugador y batalla
  const player = {
    x: W / 2,
    y: H - 72,
    targetX: null,
    targetY: null,
    lives: 3,
    shield: false,
    weapon: 'normal', // normal | triple | laser
    weaponLevel: 1,
    drones: 0,
    bombs: 1,
    invuln: 0,
    fireCd: 0,
    droneCd: 0,
  };

  let score = 0;
  let wave = 1;
  let bossesDefeated = 0;
  let enemiesToSpawn = 0;
  let spawnCd = 0;
  let waveBannerTimer = 0;
  let waveBannerText = '';
  let shakeTimer = 0;
  let empWave = null; // { x, y, r, maxR }
  let usedRevive = false;

  let pBullets = [];
  let eBullets = [];
  let enemies = [];
  let boss = null;
  let powerups = [];
  let particles = [];
  let floatTexts = [];

  const keys = { left: false, right: false, up: false, down: false };

  function activeShip() {
    const id = ctx.state.profile?.phoenixShip || 'mk88';
    return ships.find((s) => s.id === id) || ships[0];
  }

  container.innerHTML = `
    <div id="ph-root" class="screen-enter flex-1 flex flex-col gap-2">
      <!-- HUD Espacial -->
      <div class="glass-phoenix rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-200">
            <span id="ph-wave-hud">OLEADA 1</span>
            <span>·</span>
            <span id="ph-weapon-hud" class="text-cyan-300">PLASMA</span>
          </div>
          <div class="flex items-center gap-2 mt-0.5 text-xs font-bold text-white tabular-nums">
            <span id="ph-lives-hud">❤️❤️❤️</span>
            <span id="ph-shield-hud" class="hidden text-[10px] px-1.5 rounded bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">🛡️</span>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <div class="text-right">
            <p id="ph-score-hud" class="font-display text-lg font-black text-white leading-none tabular-nums">0</p>
            <p class="text-[9px] font-bold text-slate-400 mt-0.5">Récord: <span id="ph-best-hud">0</span></p>
          </div>
          <button id="ph-pause-btn" type="button" aria-label="Pausar"
            class="hidden w-8 h-8 rounded-xl glass-subtle text-white text-xs font-black flex items-center justify-center active:scale-90 transition">
            ⏸
          </button>
        </div>
      </div>

      <!-- Canvas Bullet-Heaven 60fps -->
      <div class="flex-1 flex items-center justify-center min-h-0">
      <div class="w-full relative rounded-2xl overflow-hidden border border-indigo-400/40 shadow-2xl bg-[#04040E] select-none touch-none">
        <canvas id="ph-canvas" class="w-full block aspect-[3/4]"></canvas>

        <!-- Overlay Pausa -->
        <div id="ph-overlay-pause" class="hidden absolute inset-0 bg-black/78 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center space-y-3 z-20">
          <p class="text-2xl">⏸️</p>
          <h3 class="font-display text-xl font-black text-white">MISIÓN EN PAUSA</h3>
          <div class="grid grid-cols-2 gap-2 w-full max-w-[240px]">
            <button id="ph-resume-btn" type="button"
              class="btn-hero-phoenix py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              ▶ Seguir
            </button>
            <button id="ph-restart-pause-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle text-white font-bold text-xs active:scale-95 transition">
              🔄 Reiniciar
            </button>
          </div>
        </div>

        <!-- Barra de Vida del Jefe -->
        <div id="ph-boss-bar-wrap" class="hidden absolute top-2.5 left-3 right-3 bg-slate-950/85 border border-rose-400/50 rounded-xl px-2.5 py-1.5 space-y-1">
          <div class="flex items-center justify-between text-[10px] font-black text-rose-200">
            <span id="ph-boss-name">⚠️ ACORAZADO OMEGA</span>
            <span id="ph-boss-pct" class="tabular-nums">100%</span>
          </div>
          <div class="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div id="ph-boss-hp" class="h-full rounded-full bg-gradient-to-r from-rose-500 via-fuchsia-500 to-amber-400 transition-all duration-75" style="width:100%"></div>
          </div>
        </div>

        <!-- Overlay Inicio -->
        <div id="ph-overlay-ready" class="absolute inset-0 bg-black/62 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center space-y-3">
          <span class="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full bg-indigo-500/25 text-indigo-200 border border-indigo-400/45">
            🚀 GALACTIC NEO-ARCADE · 60 FPS
          </span>
          <h2 class="font-display text-2xl font-black text-white leading-none">GALACTIC PHOENIX 88</h2>
          <p class="text-xs text-slate-200 max-w-[265px] leading-snug">
            Arrastrá la nave con <strong>1 dedo</strong> (disparo automático). Agarrá cápsulas de <strong>Triple, Láser, Drones y Bomba PEM</strong>. ¡Jefe gigante cada 5 oleadas!
          </p>
          <button id="ph-start-btn" type="button"
            class="btn-hero-phoenix px-7 py-3.5 rounded-2xl text-white font-display font-black text-sm shadow-xl active:scale-95 transition">
            🚀 DESPEGAR MISIÓN
          </button>
        </div>

        <!-- Overlay Game Over -->
        <div id="ph-overlay-over" class="hidden absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-2.5">
          <span class="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/25 text-rose-200 border border-rose-400/45">
            💥 NAVE DESTRUIDA
          </span>
          <div>
            <p id="ph-over-score" class="font-display text-3xl font-black text-white tabular-nums leading-none">0</p>
            <p id="ph-over-meta" class="text-[11px] text-indigo-200 font-bold mt-1">Oleada 1 · guardando...</p>
          </div>

          <button id="ph-revive-btn" type="button"
            class="w-full max-w-[270px] py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-400 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
            🎬 Revivir con Escudo + Bomba PEM (15s)
          </button>

          <button id="ph-double-btn" type="button"
            class="hidden w-full max-w-[270px] py-2.5 px-3 rounded-xl bg-amber-400/20 border border-amber-400/50 text-amber-200 font-display font-extrabold text-xs active:scale-95 transition">
          </button>

          <div class="grid grid-cols-2 gap-2 w-full max-w-[270px]">
            <button id="ph-retry-btn" type="button"
              class="btn-hero-phoenix py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              🔄 Jugar otra vez
            </button>
            <button id="ph-share-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle hover:bg-tg-card-hover text-white font-bold text-xs active:scale-95 transition">
              📣 Retar grupo
            </button>
          </div>
        </div>
      </div>
      </div>

      <!-- Barra Táctica Anclada Abajo: Bomba PEM + Estado de Drones -->
      <div class="game-controls-dock grid grid-cols-3 gap-2 pt-1">
        <button id="ph-emp-btn" type="button"
          class="col-span-2 py-4 px-3 rounded-2xl bg-gradient-to-r from-rose-500/25 via-fuchsia-500/25 to-indigo-500/25 border border-rose-400/45 active:scale-95 text-sm font-black text-white flex items-center justify-center gap-2 transition">
          <span>💣 BOMBA PEM</span>
          <span id="ph-bombs-badge" class="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">×1</span>
        </button>
        <div class="glass-card rounded-2xl px-2 py-2.5 flex flex-col items-center justify-center text-center">
          <span class="text-[9px] font-bold uppercase text-slate-400">Drones</span>
          <span id="ph-drones-hud" class="text-xs font-black text-purple-300">🛸 0/2</span>
        </div>
      </div>

      <div class="game-lobby-extras space-y-2.5">
      <!-- Hangar de 5 Naves -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between">
          <h3 class="font-display text-xs font-extrabold text-white">🛸 Hangar Phoenix 88</h3>
          <span class="text-[10px] text-amber-300 font-bold">Coins o F3nix PRO</span>
        </div>
        <div id="ph-hangar-grid" class="grid grid-cols-5 gap-1"></div>
      </div>

      <!-- Ranking Diario -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-xs font-extrabold text-white">🏆 Top Pilotos Hoy</h3>
            <span id="ph-day-label" class="text-[9px] text-slate-400 font-bold">${dayKey}</span>
          </div>
          <div id="ph-lb-scope"></div>
        </div>
        <div id="ph-board-list" class="space-y-1"></div>
      </div>

      ${
        !ctx.state.profile?.isPro
          ? renderProBannerHtml({
              headline: 'Solar Fénix PRO · Triple Disparo Base',
              perk: 'Desbloqueá todas las naves del hangar y jugá sin anuncios en las 21 apps.',
            })
          : ''
      }
      </div>
    </div>
  `;

  bindShopTriggers(container, ctx);

  const q = (s) => container.querySelector(s);
  const canvas = q('#ph-canvas');
  const c2d = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  c2d.scale(dpr, dpr);

  function addFloat(x, y, text, color = '#FDE047') {
    floatTexts.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  function explode(x, y, color = '#F97316', count = 14) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 195;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 1.8 + Math.random() * 2.8,
        color,
        life: 0.35 + Math.random() * 0.35,
      });
    }
  }

  function syncHud() {
    q('#ph-wave-hud').textContent = `OLEADA ${wave}`;
    q('#ph-weapon-hud').textContent =
      player.weapon === 'laser' ? 'LÁSER PLASMA' : player.weapon === 'triple' ? `TRIPLE NV.${player.weaponLevel}` : 'PLASMA';
    q('#ph-lives-hud').textContent = '❤️'.repeat(Math.max(0, player.lives)) || '💀';
    q('#ph-shield-hud').classList.toggle('hidden', !player.shield);
    q('#ph-score-hud').textContent = formatNum(Math.round(score));
    q('#ph-bombs-badge').textContent = `×${player.bombs}`;
    q('#ph-drones-hud').textContent = `🛸 ${player.drones}/2`;
  }

  function startWave(wNum) {
    wave = wNum;
    waveBannerTimer = 1.6;
    if (wave % 5 === 0) {
      waveBannerText = `⚠️ JEFE SECTOR ${wave / 5}`;
      enemiesToSpawn = 0;
      const hpScale = 1 + (wave / 5 - 1) * 0.65;
      boss = {
        x: W / 2,
        y: -70,
        targetY: 82,
        vx: 72,
        maxHp: Math.round(78 * hpScale),
        hp: Math.round(78 * hpScale),
        leftTurretHp: Math.round(24 * hpScale),
        rightTurretHp: Math.round(24 * hpScale),
        fireCd: 1.0,
        ringAngle: 0,
        flash: 0,
      };
      q('#ph-boss-bar-wrap').classList.remove('hidden');
      q('#ph-boss-name').textContent = `⚠️ ACORAZADO OMEGA · NIVEL ${wave / 5}`;
      soundEngine.play('beep');
    } else {
      waveBannerText = `OLEADA ${wave}`;
      enemiesToSpawn = 7 + wave * 2;
      spawnCd = 0.5;
      q('#ph-boss-bar-wrap').classList.add('hidden');
    }
    syncHud();
  }

  function resetMission() {
    const ship = activeShip();
    player.x = W / 2;
    player.y = H - 72;
    player.targetX = null;
    player.targetY = null;
    player.lives = 3;
    player.shield = Boolean(ship.startShield);
    player.weapon = ship.startWeapon || 'normal';
    player.weaponLevel = 1;
    player.drones = ship.startDrones || 0;
    player.bombs = ship.startBombs || 1;
    player.invuln = 1.5;
    player.fireCd = 0;
    player.droneCd = 0;

    score = 0;
    bossesDefeated = 0;
    usedRevive = false;
    shakeTimer = 0;
    empWave = null;
    pBullets = [];
    eBullets = [];
    enemies = [];
    boss = null;
    powerups = [];
    particles = [];
    floatTexts = [];
    startWave(1);
  }

  function startMission() {
    soundEngine.unlock();
    soundEngine.play('go');
    triggerHaptic('medium');
    resetMission();
    phase = 'playing';
    q('#ph-root')?.classList.add('game-shell-playing');
    q('#ph-overlay-ready').classList.add('hidden');
    q('#ph-overlay-over').classList.add('hidden');
    q('#ph-overlay-pause').classList.add('hidden');
    q('#ph-pause-btn').classList.remove('hidden');
    q('#ph-pause-btn').textContent = '⏸';
    lastTs = performance.now();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function setPaused(nextPaused) {
    if (nextPaused && phase === 'playing') {
      phase = 'paused';
      q('#ph-overlay-pause').classList.remove('hidden');
      q('#ph-pause-btn').textContent = '▶';
    } else if (!nextPaused && phase === 'paused') {
      phase = 'playing';
      q('#ph-overlay-pause').classList.add('hidden');
      q('#ph-pause-btn').textContent = '⏸';
      lastTs = performance.now();
    }
  }

  function triggerEmpBomb() {
    if (phase !== 'playing' || player.bombs <= 0) return;
    player.bombs -= 1;
    empWave = { x: player.x, y: player.y, r: 16, maxR: 460 };
    eBullets = [];
    shakeTimer = 0.35;
    soundEngine.play('emp');
    triggerHaptic('success');

    // Dañar todos los enemigos y torretas en pantalla
    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const en = enemies[i];
      en.hp -= 14;
      if (en.hp <= 0) {
        score += en.points;
        explode(en.x, en.y, en.color, 12);
        enemies.splice(i, 1);
      }
    }
    if (boss) {
      boss.hp = Math.max(1, boss.hp - 18);
      if (boss.leftTurretHp > 0) boss.leftTurretHp = Math.max(0, boss.leftTurretHp - 12);
      if (boss.rightTurretHp > 0) boss.rightTurretHp = Math.max(0, boss.rightTurretHp - 12);
      boss.flash = 0.2;
    }
    addFloat(W / 2, H * 0.45, '💣 ¡ONDA PEM ACTIVADA!', '#38BDF8');
    syncHud();
  }

  function maybeDropPowerup(x, y, force = false) {
    if (!force && Math.random() > 0.22) return;
    const pool = ['triple', 'laser', 'drone', 'shield', 'bomb'];
    const kind = pool[Math.floor(Math.random() * pool.length)];
    powerups.push({ x, y, kind, vy: 82 });
  }

  function hitPlayer() {
    if (player.invuln > 0) return;
    if (player.shield) {
      player.shield = false;
      player.invuln = 1.6;
      eBullets = eBullets.filter((b) => Math.hypot(b.x - player.x, b.y - player.y) > 95);
      soundEngine.play('slide');
      triggerHaptic('warning');
      explode(player.x, player.y, '#34D399', 16);
      addFloat(player.x, player.y - 24, '🛡️ ¡ESCUDO ABSORBIÓ!', '#34D399');
      syncHud();
      return;
    }

    player.lives -= 1;
    player.invuln = 2.0;
    shakeTimer = 0.35;
    explode(player.x, player.y, '#F43F5E', 22);
    soundEngine.play('explode');
    triggerHaptic('error');
    syncHud();

    if (player.lives <= 0) {
      endMission();
    }
  }

  function endMission() {
    phase = 'gameover';
    q('#ph-root')?.classList.remove('game-shell-playing');
    q('#ph-pause-btn').classList.add('hidden');
    q('#ph-overlay-pause').classList.add('hidden');
    const finalScore = Math.round(score);
    q('#ph-over-score').textContent = formatNum(finalScore);
    q('#ph-over-meta').textContent = `Oleada ${wave} · ${bossesDefeated} jefe(s) · guardando...`;
    q('#ph-revive-btn').classList.toggle('hidden', usedRevive);
    q('#ph-double-btn').classList.add('hidden');
    q('#ph-overlay-over').classList.remove('hidden');

    api
      .submitArcadeRun('phoenix', {
        score: finalScore,
        waveOrLevel: wave,
        detail: `Oleada ${wave}${bossesDefeated ? ` · ${bossesDefeated} Jefe(s)` : ''}`,
        skinId: activeShip().id,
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
          q('#ph-best-hud').textContent = formatNum(myBestScore);
          if (finalScore >= 2000) launchConfetti({ particleCount: 45 });
        }
        q('#ph-over-meta').textContent = `Oleada ${wave} · +${res.coinsAward || 0} ⚡ Coins`;
        attachDoubleRewardButton(q('#ph-double-btn'), ctx, {
          baseCoins: Math.max(30, res.coinsAward || 35),
        });
        renderLeaderboard();
        renderHangar();
      })
      .catch(() => {});
  }

  async function handleRevive() {
    if (usedRevive || phase !== 'gameover') return;
    soundEngine.play('click');
    const btn = q('#ph-revive-btn');
    btn.disabled = true;
    try {
      await ctx.watchRewardedAd('revive');
      usedRevive = true;
      player.lives = 2;
      player.shield = true;
      player.bombs += 1;
      player.invuln = 2.6;
      eBullets = [];
      phase = 'playing';
      q('#ph-root')?.classList.add('game-shell-playing');
      q('#ph-overlay-over').classList.add('hidden');
      q('#ph-pause-btn').classList.remove('hidden');
      q('#ph-pause-btn').textContent = '⏸';
      triggerEmpBomb();
      lastTs = performance.now();
    } catch (err) {
      ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
    } finally {
      btn.disabled = false;
    }
  }

  function spawnEnemy() {
    const roll = Math.random();
    const hpBoost = 1 + (wave - 1) * 0.22;
    if (roll < 0.5) {
      // Scout rápido en onda sinusoidal
      enemies.push({
        type: 'scout',
        x: 32 + Math.random() * (W - 64),
        baseX: 32 + Math.random() * (W - 64),
        y: -22,
        vy: 96 + wave * 5,
        hp: Math.ceil(2 * hpBoost),
        maxHp: Math.ceil(2 * hpBoost),
        r: 14,
        color: '#F472B6',
        points: 100,
        age: Math.random() * 6,
        fireCd: 1.2 + Math.random() * 1.1,
      });
    } else if (roll < 0.82) {
      // Interceptor con disparo dirigido
      enemies.push({
        type: 'interceptor',
        x: 36 + Math.random() * (W - 72),
        y: -26,
        vy: 74 + wave * 4,
        hp: Math.ceil(4 * hpBoost),
        maxHp: Math.ceil(4 * hpBoost),
        r: 17,
        color: '#38BDF8',
        points: 180,
        age: 0,
        fireCd: 0.9 + Math.random() * 0.8,
      });
    } else {
      // Crucero pesado con disparo triple abanico
      enemies.push({
        type: 'cruiser',
        x: 52 + Math.random() * (W - 104),
        y: -34,
        vy: 48 + wave * 2.5,
        hp: Math.ceil(9 * hpBoost),
        maxHp: Math.ceil(9 * hpBoost),
        r: 23,
        color: '#F59E0B',
        points: 350,
        age: 0,
        fireCd: 1.4,
      });
    }
  }

  function update(dt) {
    if (phase === 'paused') return;
    // Estrellas 3 capas siempre activas
    stars.forEach((s) => {
      s.y += s.speed * (phase === 'playing' ? 1.45 : 0.6) * dt;
      if (s.y > H + 4) {
        s.y = -4;
        s.x = Math.random() * W;
      }
    });

    if (phase !== 'playing') return;

    const ship = activeShip();
    if (player.invuln > 0) player.invuln -= dt;
    if (shakeTimer > 0) shakeTimer -= dt;
    if (waveBannerTimer > 0) waveBannerTimer -= dt;

    if (empWave) {
      empWave.r += 780 * dt;
      if (empWave.r >= empWave.maxR) empWave = null;
    }

    // Movimiento táctil fluido o teclado
    if (player.targetX !== null) {
      player.x += (player.targetX - player.x) * Math.min(1, dt * 18);
      player.y += (player.targetY - player.y) * Math.min(1, dt * 18);
    } else {
      const kSpd = 270;
      if (keys.left) player.x -= kSpd * dt;
      if (keys.right) player.x += kSpd * dt;
      if (keys.up) player.y -= kSpd * dt;
      if (keys.down) player.y += kSpd * dt;
    }
    player.x = Math.max(20, Math.min(W - 20, player.x));
    player.y = Math.max(60, Math.min(H - 28, player.y));

    // Auto-disparo principal
    player.fireCd -= dt;
    if (player.fireCd <= 0) {
      const rate = 0.16 / ship.fireRate;
      player.fireCd = player.weapon === 'laser' ? rate * 1.15 : rate;
      soundEngine.play('laser');

      if (player.weapon === 'laser') {
        pBullets.push({ x: player.x, y: player.y - 22, vx: 0, vy: -640, dmg: 3.4, color: '#22D3EE', w: 6, h: 26, pierce: true });
      } else if (player.weapon === 'triple') {
        const spread = player.weaponLevel >= 2 ? [-0.26, -0.13, 0, 0.13, 0.26] : [-0.18, 0, 0.18];
        spread.forEach((ang) => {
          pBullets.push({
            x: player.x,
            y: player.y - 18,
            vx: Math.sin(ang) * 520,
            vy: -Math.cos(ang) * 520,
            dmg: 1.5,
            color: '#FACC15',
            w: 4,
            h: 14,
            pierce: false,
          });
        });
      } else {
        pBullets.push({ x: player.x - 7, y: player.y - 16, vx: 0, vy: -540, dmg: 1.5, color: '#38BDF8', w: 4, h: 14, pierce: false });
        pBullets.push({ x: player.x + 7, y: player.y - 16, vx: 0, vy: -540, dmg: 1.5, color: '#38BDF8', w: 4, h: 14, pierce: false });
      }
    }

    // Auto-disparo de Drones Escolta
    if (player.drones > 0) {
      player.droneCd -= dt;
      if (player.droneCd <= 0) {
        player.droneCd = 0.36;
        const offsets = player.drones === 1 ? [-32] : [-32, 32];
        offsets.forEach((ox) => {
          pBullets.push({ x: player.x + ox, y: player.y - 4, vx: 0, vy: -500, dmg: 1.2, color: '#C084FC', w: 3, h: 12, pierce: false });
        });
      }
    }

    // Spawning de oleada
    if (enemiesToSpawn > 0) {
      spawnCd -= dt;
      if (spawnCd <= 0) {
        spawnEnemy();
        enemiesToSpawn -= 1;
        spawnCd = Math.max(0.28, 0.78 - wave * 0.035);
      }
    } else if (!boss && enemies.length === 0) {
      score += 250;
      startWave(wave + 1);
    }

    // Actualizar balas del jugador
    for (let i = pBullets.length - 1; i >= 0; i -= 1) {
      const b = pBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -30 || b.x < -20 || b.x > W + 20) {
        pBullets.splice(i, 1);
      }
    }

    // Actualizar enemigos + colisiones
    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const en = enemies[i];
      en.age += dt;
      en.y += en.vy * dt;
      if (en.type === 'scout') {
        en.x = Math.max(24, Math.min(W - 24, en.baseX + Math.sin(en.age * 3.4) * 44));
      }

      en.fireCd -= dt;
      if (en.fireCd <= 0 && en.y > 16 && en.y < H - 140) {
        if (en.type === 'cruiser') {
          for (let a = -0.45; a <= 0.45; a += 0.3) {
            eBullets.push({ x: en.x, y: en.y + 16, vx: Math.sin(a) * 165, vy: Math.cos(a) * 165, r: 4.5, color: '#F97316' });
          }
          en.fireCd = 1.65;
        } else {
          const ang = Math.atan2(player.y - en.y, player.x - en.x);
          const spd = 175 + wave * 6;
          eBullets.push({ x: en.x, y: en.y + 12, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 4, color: '#F43F5E' });
          en.fireCd = Math.max(0.85, 1.8 - wave * 0.05);
        }
      }

      if (en.y > H + 40) {
        enemies.splice(i, 1);
        continue;
      }

      // Impacto con nave jugador
      if (Math.hypot(en.x - player.x, en.y - player.y) < en.r + 13) {
        hitPlayer();
        explode(en.x, en.y, en.color, 12);
        enemies.splice(i, 1);
        continue;
      }

      // Impacto con balas del jugador
      for (let j = pBullets.length - 1; j >= 0; j -= 1) {
        const b = pBullets[j];
        if (Math.hypot(b.x - en.x, b.y - en.y) < en.r + 6) {
          en.hp -= b.dmg;
          if (!b.pierce) pBullets.splice(j, 1);
          explode(b.x, b.y, b.color, 3);
          if (en.hp <= 0) {
            score += en.points;
            soundEngine.play('explode');
            explode(en.x, en.y, en.color, 14);
            maybeDropPowerup(en.x, en.y);
            enemies.splice(i, 1);
            syncHud();
            break;
          }
        }
      }
    }

    // Actualizar JEFE GIGANTE (cada 5 oleadas)
    if (boss) {
      if (boss.flash > 0) boss.flash -= dt;
      if (boss.y < boss.targetY) {
        boss.y += 65 * dt;
      } else {
        boss.x += boss.vx * dt;
        if (boss.x < 78 || boss.x > W - 78) boss.vx *= -1;

        boss.fireCd -= dt;
        if (boss.fireCd <= 0) {
          boss.fireCd = 0.9;
          boss.ringAngle += 0.35;
          // Patrón geométrico radial desde núcleo
          const rays = 8;
          for (let k = 0; k < rays; k += 1) {
            const a = boss.ringAngle + (k * Math.PI * 2) / rays;
            eBullets.push({ x: boss.x, y: boss.y + 18, vx: Math.cos(a) * 145, vy: Math.sin(a) * 145, r: 4.5, color: '#F43F5E' });
          }
          // Torretas laterales disparan ráfaga dirigida si siguen vivas
          if (boss.leftTurretHp > 0) {
            const a = Math.atan2(player.y - boss.y, player.x - (boss.x - 46));
            eBullets.push({ x: boss.x - 46, y: boss.y + 14, vx: Math.cos(a) * 195, vy: Math.sin(a) * 195, r: 5, color: '#FACC15' });
          }
          if (boss.rightTurretHp > 0) {
            const a = Math.atan2(player.y - boss.y, player.x - (boss.x + 46));
            eBullets.push({ x: boss.x + 46, y: boss.y + 14, vx: Math.cos(a) * 195, vy: Math.sin(a) * 195, r: 5, color: '#FACC15' });
          }
        }
      }

      // Colisión balas jugador vs torretas y núcleo del jefe
      for (let j = pBullets.length - 1; j >= 0; j -= 1) {
        const b = pBullets[j];
        let hit = false;
        if (boss.leftTurretHp > 0 && Math.hypot(b.x - (boss.x - 46), b.y - (boss.y + 8)) < 20) {
          boss.leftTurretHp -= b.dmg;
          boss.hp -= b.dmg * 0.6;
          hit = true;
          if (boss.leftTurretHp <= 0) {
            score += 400;
            explode(boss.x - 46, boss.y + 8, '#FACC15', 18);
            addFloat(boss.x - 46, boss.y, '💥 TORRETA +400', '#FACC15');
          }
        } else if (boss.rightTurretHp > 0 && Math.hypot(b.x - (boss.x + 46), b.y - (boss.y + 8)) < 20) {
          boss.rightTurretHp -= b.dmg;
          boss.hp -= b.dmg * 0.6;
          hit = true;
          if (boss.rightTurretHp <= 0) {
            score += 400;
            explode(boss.x + 46, boss.y + 8, '#FACC15', 18);
            addFloat(boss.x + 46, boss.y, '💥 TORRETA +400', '#FACC15');
          }
        } else if (Math.hypot(b.x - boss.x, b.y - boss.y) < 34) {
          boss.hp -= b.dmg;
          hit = true;
        }

        if (hit) {
          boss.flash = 0.08;
          if (!b.pierce) pBullets.splice(j, 1);
          explode(b.x, b.y, '#38BDF8', 4);
        }
      }

      const pct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
      q('#ph-boss-hp').style.width = `${pct}%`;
      q('#ph-boss-pct').textContent = `${pct}%`;

      if (boss.hp <= 0) {
        bossesDefeated += 1;
        score += 2000;
        shakeTimer = 0.55;
        eBullets = [];
        explode(boss.x, boss.y, '#F43F5E', 32);
        explode(boss.x - 36, boss.y, '#FACC15', 22);
        explode(boss.x + 36, boss.y, '#38BDF8', 22);
        maybeDropPowerup(boss.x, boss.y, true);
        soundEngine.play('finish');
        triggerHaptic('success');
        addFloat(boss.x, boss.y, '🏆 ¡JEFE DERROTADO +2000!', '#FDE047');
        boss = null;
        q('#ph-boss-bar-wrap').classList.add('hidden');
        startWave(wave + 1);
      }
    }

    // Proyectiles enemigos vs jugador (hitbox pequeña y justa de 9px en el núcleo)
    for (let i = eBullets.length - 1; i >= 0; i -= 1) {
      const eb = eBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (eb.y > H + 20 || eb.y < -20 || eb.x < -20 || eb.x > W + 20) {
        eBullets.splice(i, 1);
        continue;
      }
      if (Math.hypot(eb.x - player.x, eb.y - player.y) < eb.r + 8) {
        eBullets.splice(i, 1);
        hitPlayer();
      }
    }

    // Cápsulas de Power-Up
    for (let i = powerups.length - 1; i >= 0; i -= 1) {
      const pu = powerups[i];
      pu.y += pu.vy * dt;
      if (pu.y > H + 30) {
        powerups.splice(i, 1);
        continue;
      }
      if (Math.hypot(pu.x - player.x, pu.y - player.y) < 26) {
        const meta = POWERUP_META[pu.kind];
        if (pu.kind === 'triple') {
          if (player.weapon === 'triple') player.weaponLevel = Math.min(2, player.weaponLevel + 1);
          player.weapon = 'triple';
        } else if (pu.kind === 'laser') {
          player.weapon = 'laser';
        } else if (pu.kind === 'drone') {
          player.drones = Math.min(2, player.drones + 1);
        } else if (pu.kind === 'bomb') {
          player.bombs = Math.min(5, player.bombs + 1);
        } else if (pu.kind === 'shield') {
          player.shield = true;
        }
        score += 150;
        soundEngine.play('powerup');
        triggerHaptic('success');
        addFloat(pu.x, pu.y - 10, `${meta.icon} ${meta.label}`, meta.color);
        powerups.splice(i, 1);
        syncHud();
      }
    }

    // Partículas y textos flotantes
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i -= 1) {
      floatTexts[i].y -= 38 * dt;
      floatTexts[i].life -= dt;
      if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
    }
  }

  function render(nowMs) {
    c2d.save();
    if (shakeTimer > 0) {
      c2d.translate((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
    }

    // Espacio profundo + nebulosa suave
    c2d.fillStyle = '#04040E';
    c2d.fillRect(0, 0, W, H);
    const neb = c2d.createRadialGradient(W * 0.25, (nowMs * 0.02) % (H + 200) - 100, 10, W * 0.25, H * 0.4, 240);
    neb.addColorStop(0, 'rgba(99, 102, 241, 0.14)');
    neb.addColorStop(1, 'rgba(0,0,0,0)');
    c2d.fillStyle = neb;
    c2d.fillRect(0, 0, W, H);

    // Estrellas parallax 3 capas
    stars.forEach((s) => {
      c2d.globalAlpha = 0.35 + s.layer * 0.28;
      c2d.fillStyle = s.color;
      c2d.fillRect(s.x, s.y, s.size, s.size + s.layer * 0.9);
    });
    c2d.globalAlpha = 1;

    // Onda PEM
    if (empWave) {
      c2d.strokeStyle = '#38BDF8';
      c2d.lineWidth = 4;
      c2d.globalAlpha = Math.max(0, 1 - empWave.r / empWave.maxR);
      c2d.beginPath();
      c2d.arc(empWave.x, empWave.y, empWave.r, 0, Math.PI * 2);
      c2d.stroke();
      c2d.globalAlpha = 1;
    }

    // Power-ups flotantes
    powerups.forEach((pu) => {
      const m = POWERUP_META[pu.kind];
      c2d.save();
      c2d.translate(pu.x, pu.y);
      c2d.fillStyle = 'rgba(15, 23, 42, 0.9)';
      c2d.strokeStyle = m.color;
      c2d.lineWidth = 2;
      c2d.beginPath();
      c2d.arc(0, 0, 13, 0, Math.PI * 2);
      c2d.fill();
      c2d.stroke();
      c2d.font = '13px sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText(m.icon, 0, 5);
      c2d.restore();
    });

    // Balas jugador
    pBullets.forEach((b) => {
      c2d.fillStyle = b.color;
      c2d.shadowColor = b.color;
      c2d.shadowBlur = 8;
      c2d.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
    });
    c2d.shadowBlur = 0;

    // Enemigos
    enemies.forEach((en) => {
      c2d.save();
      c2d.translate(en.x, en.y);
      c2d.fillStyle = en.color;
      c2d.beginPath();
      if (en.type === 'cruiser') {
        c2d.moveTo(0, 22);
        c2d.lineTo(-22, -6);
        c2d.lineTo(-14, -20);
        c2d.lineTo(14, -20);
        c2d.lineTo(22, -6);
      } else {
        c2d.moveTo(0, en.r);
        c2d.lineTo(-en.r, -en.r * 0.7);
        c2d.lineTo(0, -en.r * 0.35);
        c2d.lineTo(en.r, -en.r * 0.7);
      }
      c2d.closePath();
      c2d.fill();
      c2d.fillStyle = '#0F172A';
      c2d.beginPath();
      c2d.arc(0, -2, 4.5, 0, Math.PI * 2);
      c2d.fill();
      c2d.restore();
    });

    // Jefe gigante con torretas destructibles
    if (boss) {
      c2d.save();
      c2d.translate(boss.x, boss.y);
      c2d.fillStyle = boss.flash > 0 ? '#FFFFFF' : '#312E81';
      c2d.strokeStyle = '#F43F5E';
      c2d.lineWidth = 2.5;
      c2d.beginPath();
      c2d.moveTo(0, 36);
      c2d.lineTo(-64, 6);
      c2d.lineTo(-56, -26);
      c2d.lineTo(56, -26);
      c2d.lineTo(64, 6);
      c2d.closePath();
      c2d.fill();
      c2d.stroke();

      // Núcleo brillante
      c2d.fillStyle = '#F43F5E';
      c2d.beginPath();
      c2d.arc(0, 4, 13 + Math.sin(nowMs / 100) * 2, 0, Math.PI * 2);
      c2d.fill();
      c2d.fillStyle = '#FDE047';
      c2d.beginPath();
      c2d.arc(0, 4, 6, 0, Math.PI * 2);
      c2d.fill();

      // Torretas laterales
      if (boss.leftTurretHp > 0) {
        c2d.fillStyle = '#F59E0B';
        c2d.fillRect(-54, -2, 16, 20);
      }
      if (boss.rightTurretHp > 0) {
        c2d.fillStyle = '#F59E0B';
        c2d.fillRect(38, -2, 16, 20);
      }
      c2d.restore();
    }

    // Proyectiles enemigos brillantes
    eBullets.forEach((eb) => {
      c2d.fillStyle = eb.color;
      c2d.beginPath();
      c2d.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2);
      c2d.fill();
      c2d.fillStyle = '#FFFFFF';
      c2d.beginPath();
      c2d.arc(eb.x, eb.y, eb.r * 0.45, 0, Math.PI * 2);
      c2d.fill();
    });

    // Nave del jugador + Drones Escolta + Escudo
    const ship = activeShip();
    const blink = player.invuln > 0 && Math.floor(nowMs / 80) % 2 === 0;
    if (!blink && phase !== 'gameover') {
      c2d.save();
      c2d.translate(player.x, player.y);

      // Thruster animado
      c2d.fillStyle = ship.glow;
      c2d.beginPath();
      c2d.moveTo(-6, 16);
      c2d.lineTo(0, 26 + Math.random() * 10);
      c2d.lineTo(6, 16);
      c2d.closePath();
      c2d.fill();

      // Alas y fuselaje
      c2d.fillStyle = ship.wing;
      c2d.beginPath();
      c2d.moveTo(0, -10);
      c2d.lineTo(-22, 16);
      c2d.lineTo(-7, 12);
      c2d.lineTo(7, 12);
      c2d.lineTo(22, 16);
      c2d.closePath();
      c2d.fill();

      c2d.fillStyle = ship.hull;
      c2d.beginPath();
      c2d.moveTo(0, -24);
      c2d.lineTo(-9, 14);
      c2d.lineTo(0, 10);
      c2d.lineTo(9, 14);
      c2d.closePath();
      c2d.fill();

      c2d.fillStyle = '#0F172A';
      c2d.beginPath();
      c2d.ellipse(0, -4, 3.5, 6.5, 0, 0, Math.PI * 2);
      c2d.fill();

      if (player.shield) {
        c2d.strokeStyle = 'rgba(52, 211, 153, 0.85)';
        c2d.lineWidth = 2.5;
        c2d.beginPath();
        c2d.arc(0, 0, 27, 0, Math.PI * 2);
        c2d.stroke();
      }
      c2d.restore();

      // Drones escolta
      if (player.drones > 0) {
        const dOffsets = player.drones === 1 ? [-32] : [-32, 32];
        const bob = Math.sin(nowMs / 180) * 4;
        dOffsets.forEach((ox) => {
          c2d.fillStyle = '#C084FC';
          c2d.beginPath();
          c2d.arc(player.x + ox, player.y + 4 + bob, 6, 0, Math.PI * 2);
          c2d.fill();
          c2d.fillStyle = '#FFFFFF';
          c2d.beginPath();
          c2d.arc(player.x + ox, player.y + 4 + bob, 2.5, 0, Math.PI * 2);
          c2d.fill();
        });
      }
    }

    // Partículas y textos flotantes
    particles.forEach((pt) => {
      c2d.globalAlpha = Math.max(0, pt.life * 2);
      c2d.fillStyle = pt.color;
      c2d.fillRect(pt.x - pt.r / 2, pt.y - pt.r / 2, pt.r, pt.r);
    });
    c2d.globalAlpha = 1;

    floatTexts.forEach((ft) => {
      c2d.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      c2d.font = '900 12px "Plus Jakarta Sans", Inter, sans-serif';
      c2d.textAlign = 'center';
      c2d.fillStyle = ft.color;
      c2d.fillText(ft.text, ft.x, ft.y);
    });
    c2d.globalAlpha = 1;

    if (waveBannerTimer > 0 && phase === 'playing') {
      c2d.globalAlpha = Math.min(1, waveBannerTimer);
      c2d.font = '900 20px "Plus Jakarta Sans", Inter, sans-serif';
      c2d.textAlign = 'center';
      c2d.fillStyle = wave % 5 === 0 ? '#F43F5E' : '#38BDF8';
      c2d.fillText(waveBannerText, W / 2, H * 0.44);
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

  function renderHangar() {
    const grid = q('#ph-hangar-grid');
    if (!grid) return;
    const p = ctx.state.profile || {};
    const unlocked = new Set(p.phoenixUnlocked || ['mk88']);
    const equipped = p.phoenixShip || 'mk88';

    grid.innerHTML = ships
      .map((s) => {
        const owned = unlocked.has(s.id) || s.priceCoins === 0 || (p.isPro && s.proFree);
        const active = equipped === s.id;
        return `
          <button type="button" data-ph-ship="${s.id}" title="${escapeHTML(s.name)} · ${escapeHTML(s.tag)}"
            class="p-1.5 rounded-xl border text-center transition active:scale-95 space-y-1 ${
              active
                ? 'bg-indigo-500/25 border-indigo-400/70 shadow'
                : 'bg-tg-bg/75 border-white/8 hover:bg-tg-card-hover'
            }">
            <div class="w-6 h-3.5 mx-auto rounded-full border border-white/25" style="background:linear-gradient(90deg,${s.hull},${s.wing})"></div>
            <p class="text-[9px] font-extrabold text-white truncate">${escapeHTML(s.name.split(' ')[0])}</p>
            <p class="text-[8px] font-bold ${active ? 'text-indigo-200' : owned ? 'text-emerald-300' : 'text-amber-300'} truncate">
              ${active ? '✓' : owned ? 'Lista' : `⚡${s.priceCoins}`}
            </p>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-ph-ship]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        const shipObj = ships.find((s) => s.id === btn.dataset.phShip);
        try {
          const res = await api.selectArcadeSkin('phoenix', btn.dataset.phShip);
          if (res.profile) ctx.updateProfile(res.profile);
          ctx.showToast(res.message || 'Nave equipada', '🚀');
          renderHangar();
        } catch (err) {
          if (shipObj && shipObj.priceCoins > 0 && /necesitás/i.test(err.message || '')) {
            showQuickCoinsPrompt(ctx, {
              itemName: shipObj.name,
              priceCoins: shipObj.priceCoins,
              onCoinsAdded: () => renderHangar(),
            });
          } else {
            ctx.showToast(err.message || 'Necesitás más Coins', '⚡');
          }
        }
      });
    });
  }

  function renderLeaderboard() {
    const scopeBox = q('#ph-lb-scope');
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
    const list = q('#ph-board-list');
    if (!list) return;
    const rows = lbScope === 'group' ? groupLeaderboard : leaderboard;
    if (!rows.length) {
      list.innerHTML =
        lbScope === 'group'
          ? `<p class="text-[11px] text-slate-400 text-center py-2">${
              hasGroup
                ? 'Nadie de tu grupo despegó hoy todavía. ¡Sé el primero!'
                : 'Abrí Phoenix 88 desde un grupo de Telegram para competir contra tus amigos.'
            }</p>`
          : '<p class="text-[11px] text-slate-400 text-center py-2">Sé el primer piloto en subir al ranking galáctico hoy.</p>';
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
          <span class="font-black text-indigo-300 tabular-nums shrink-0">${formatNum(r.score)} pts · O${r.wave_or_level}</span>
        </div>
      `
      )
      .join('');
  }

  // Control 1 dedo sobre el canvas (eleva ligeramente la nave para que el pulgar no la tape)
  function updateTouchTarget(e) {
    if (phase !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    player.targetX = ((e.clientX - rect.left) / rect.width) * W;
    player.targetY = ((e.clientY - rect.top) / rect.height) * H - 36;
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    updateTouchTarget(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    updateTouchTarget(e);
  });
  canvas.addEventListener('pointerup', () => { player.targetX = null; player.targetY = null; });
  canvas.addEventListener('pointercancel', () => { player.targetX = null; player.targetY = null; });

  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = true;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = true;
    if (e.key === ' ' && phase === 'playing') {
      e.preventDefault();
      triggerEmpBomb();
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
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('visibilitychange', onVisChange);

  q('#ph-start-btn').addEventListener('click', startMission);
  q('#ph-retry-btn').addEventListener('click', startMission);
  q('#ph-pause-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(phase === 'playing'); });
  q('#ph-resume-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(false); });
  q('#ph-restart-pause-btn').addEventListener('click', startMission);
  q('#ph-emp-btn').addEventListener('click', triggerEmpBomb);
  q('#ph-revive-btn').addEventListener('click', handleRevive);
  q('#ph-share-btn').addEventListener('click', async () => {
    soundEngine.play('click');
    const shareUrl = buildAppShareUrl({
      startParam: 'phoenix',
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
      fallbackQuery: { app: 'phoenix' },
    });
    const text = `🚀 Galactic Phoenix 88: llegué a la Oleada ${wave} con ${formatNum(Math.round(score))} pts. ¿Podés derrotar al Jefe del Sector? 👇`;
    await copyToClipboard(`${text}\n${shareUrl}`);
    shareViaTelegram({ shareUrl, text });
  });

  renderHangar();
  renderLeaderboard();
  api
    .getArcadeToday('phoenix', ctx.state.tgCtx?.chatInstance)
    .then((res) => {
      if (unmounted) return;
      dayKey = res.dayKey || dayKey;
      if (Array.isArray(res.catalog) && res.catalog.length) ships = res.catalog;
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup || ctx.state.tgCtx?.chatInstance);
      myBestScore = res.myBest?.score || 0;
      q('#ph-best-hud').textContent = formatNum(myBestScore);
      q('#ph-day-label').textContent = dayKey;
      renderHangar();
      renderLeaderboard();
    })
    .catch(() => {});

  rafId = requestAnimationFrame(loop);

  return {
    onProfileUpdated() {
      renderHangar();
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
