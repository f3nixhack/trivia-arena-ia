/**
 * Módulo #4 de F3nix Hub: 🌆 Roof Runner (Carrera Infinita Synthwave 60fps con Fantasmas de Amigos).
 * Pista determinística diaria (cambia cada 24h) + grabación compacta de fantasmas (<400 bytes).
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { launchConfetti } from '../../confetti.js';
import { escapeHTML, formatNum } from '../../core/utils.js';
import { radioEngine } from '../../core/radioEngine.js';
import { attachDoubleRewardButton, showQuickCoinsPrompt } from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const SKIN_COLORS = {
  cyan: { primary: '#22D3EE', glow: '#2AABEE', body: '#67E8F9' },
  magenta: { primary: '#F472B6', glow: '#EC4899', body: '#FBCFE8' },
  matrix: { primary: '#34D399', glow: '#10B981', body: '#A7F3D0' },
  gold: { primary: '#FBBF24', glow: '#F59E0B', body: '#FDE68A' },
};

// PRNG determinístico para que TODOS corran la misma pista durante las 24h del día
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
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

function generateDailyTrack(dayKey) {
  const rng = mulberry32(hashSeed(`F3NIX_ROOF_${dayKey}`));
  const obstacles = [];
  const coins = [];
  const buildings = [];

  // Edificios parallax del horizonte
  let bx = 0;
  for (let i = 0; i < 40; i++) {
    const w = 34 + Math.floor(rng() * 44);
    const h = 44 + Math.floor(rng() * 88);
    buildings.push({ x: bx, w, h, windows: Math.floor(rng() * 4) + 2 });
    bx += w + 8 + Math.floor(rng() * 14);
  }

  // Obstáculos determinísticos hasta 15.000m (distancia en px: 10px = 1m)
  let x = 520;
  for (let i = 0; i < 240; i++) {
    const type = rng() < 0.64 ? 'low' : 'high';
    const width = type === 'low' ? 24 + Math.floor(rng() * 16) : 38 + Math.floor(rng() * 18);
    const height = type === 'low' ? 30 + Math.floor(rng() * 14) : 26;
    obstacles.push({ id: i, x, type, w: width, h: height, cleared: false });

    // Monedas F3nix en arco o rasantes
    if (rng() < 0.65) {
      const coinY = type === 'low' ? 76 : 16;
      coins.push({ x: x + width / 2, yOffset: coinY, collected: false });
    } else if (rng() < 0.5) {
      coins.push({ x: x - 95, yOffset: 22, collected: false });
    }

    const difficultyShrink = Math.min(105, i * 0.65);
    const gap = 250 - difficultyShrink + Math.floor(rng() * 135);
    x += Math.max(155, gap);
  }

  return { obstacles, coins, buildings, skylineWidth: bx };
}

export function mountRunnerApp(container, ctx) {
  const W = 380;
  const H = 340;
  const GROUND_Y = 278;
  const PLAYER_X = 76;
  const GRAVITY = 1580;
  const JUMP_VEL = -545;

  let dayKey = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  let leaderboard = [];
  let ghostsData = [];
  let skins = [];
  let myBestToday = 0;

  let track = generateDailyTrack(dayKey);
  let phase = 'ready'; // 'ready' | 'playing' | 'gameover'
  let rafId = null;
  let lastFrame = 0;
  let elapsedMs = 0;
  let worldX = 0;
  let speed = 265;
  let coinsCollected = 0;
  let usedReviveThisRun = false;
  let ghostEvents = [];
  let particles = [];
  let passedGhosts = new Set();

  const player = {
    y: 0, // altura sobre el suelo (>= 0)
    vy: 0,
    jumpsLeft: 2,
    slideTimer: 0,
    w: 22,
    h: 38,
  };

  let activeGhosts = [];

  container.innerHTML = `
    <div id="rr-root" class="screen-enter flex-1 flex flex-col gap-2">
      <!-- Barra Synthwave superior -->
      <div class="glass-synth rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div>
          <p class="font-display text-sm font-extrabold text-white leading-none flex items-center gap-1.5">
            🌆 Roof Runner <span id="rr-day-badge" class="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-pink-500/25 text-pink-300 border border-pink-400/40">${dayKey}</span>
          </p>
          <p class="text-[10px] text-slate-300 mt-1">Pista diaria única · Fantasmas reales en pista</p>
        </div>
        <div class="text-right">
          <p class="text-[9px] font-bold uppercase text-slate-400">Récord hoy</p>
          <p id="rr-best-today" class="font-display text-sm font-black text-cyan-300 tabular-nums">0m</p>
        </div>
      </div>

      <!-- Canvas Synthwave 60fps -->
      <div class="flex-1 flex items-center justify-center min-h-0">
      <div class="w-full relative rounded-2xl overflow-hidden border border-pink-500/35 shadow-2xl shadow-pink-500/15 bg-[#090614] select-none touch-none">
        <canvas id="rr-canvas" width="${W}" height="${H}" class="w-full h-auto block"></canvas>

        <!-- HUD en vivo sobre Canvas -->
        <div class="absolute top-2.5 inset-x-3 flex items-center justify-between pointer-events-none">
          <div class="px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-sm border border-cyan-400/30">
            <span id="rr-hud-dist" class="font-display text-sm font-black text-cyan-300 tabular-nums">0m</span>
          </div>
          <div class="px-2.5 py-1 rounded-lg bg-black/55 backdrop-blur-sm border border-amber-400/30">
            <span id="rr-hud-coins" class="font-display text-xs font-black text-amber-300 tabular-nums">⚡ 0</span>
          </div>
        </div>

        <!-- Overlay Inicio -->
        <div id="rr-overlay-ready" class="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center text-center p-4">
          <span class="text-[10px] font-extrabold uppercase tracking-widest text-pink-300 bg-pink-500/20 border border-pink-400/40 px-2.5 py-0.5 rounded-full mb-2">
            Synthwave Daily Track
          </span>
          <h3 class="font-display text-xl font-black text-white tracking-tight">Corré contra los fantasmas</h3>
          <p class="text-[11px] text-slate-200/90 mt-1 max-w-[260px]">
            Saltá barreras bajas (doble salto disponible) y deslizate bajo drones neón.
          </p>
          <button id="rr-play-btn" type="button"
            class="btn-hero-synth mt-4 px-7 py-3 rounded-xl text-white font-display font-extrabold text-sm active:scale-95 transition">
            ▶ EMPEZAR CARRERA
          </button>
        </div>

        <!-- Overlay Game Over -->
        <div id="rr-overlay-over" class="hidden absolute inset-0 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center text-center p-4 space-y-2.5">
          <span id="rr-over-badge" class="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-pink-500/25 text-pink-300 border border-pink-400/40">
            Fin de carrera
          </span>
          <div class="flex items-baseline gap-2">
            <span id="rr-over-dist" class="font-display text-3xl font-black text-cyan-300 tabular-nums">0m</span>
            <span id="rr-over-reward" class="text-xs font-extrabold text-amber-300">+0 ⚡</span>
          </div>
          <div class="flex items-center gap-2 pt-1">
            <button id="rr-revive-btn" type="button"
              class="px-3.5 py-2.5 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-xs font-extrabold active:scale-95 transition">
              🎬 Revivir (1×)
            </button>
            <button id="rr-retry-btn" type="button"
              class="btn-hero-synth px-5 py-2.5 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              🔄 Correr otra vez
            </button>
          </div>
          <button id="rr-double-ad-btn" type="button"
            class="hidden px-4 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/45 text-amber-200 text-[11px] font-extrabold active:scale-95 transition">
            🎬 Duplicar premio (+30 ⚡)
          </button>
          <button id="rr-share-btn" type="button" class="text-[11px] font-extrabold text-sky-300 hover:underline pt-0.5">
            📣 Retar al grupo a superar mi fantasma
          </button>
        </div>
      </div>
      </div>

      <!-- Controles Táctiles Gigantes Anclados Abajo (pulgar izq / der) -->
      <div class="game-controls-dock grid grid-cols-2 gap-2.5 pt-1">
        <button id="rr-btn-slide" type="button"
          class="py-6 rounded-2xl glass-synth hover:brightness-125 text-pink-200 font-display font-extrabold text-base active:scale-95 transition select-none flex items-center justify-center gap-2">
          <span>⬇️</span> DESLIZAR
        </button>
        <button id="rr-btn-jump" type="button"
          class="py-6 rounded-2xl bg-gradient-to-r from-cyan-500/25 to-sky-500/25 border border-cyan-400/45 hover:brightness-125 text-cyan-200 font-display font-extrabold text-base active:scale-95 transition select-none flex items-center justify-center gap-2">
          <span>⬆️</span> SALTAR
        </button>
      </div>

      <div class="game-lobby-extras space-y-2.5">
      <!-- Selector de Skins Neón (F3nix Coins) -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Skins Neón</span>
          <span class="text-[10px] text-amber-300 font-bold">Usá tus F3nix Coins ⚡</span>
        </div>
        <div id="rr-skins-row" class="grid grid-cols-4 gap-1.5"></div>
      </div>

      <!-- Podio Diario de Fantasmas -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">👻 Fantasmas de hoy</span>
          <span class="text-[10px] text-slate-500">Top diario</span>
        </div>
        <div id="rr-leaderboard" class="space-y-1.5 max-h-40 overflow-y-auto thin-scroll"></div>
      </div>
      </div>
    </div>
  `;

  const q = (s) => container.querySelector(s);
  const canvas = q('#rr-canvas');
  const g = canvas.getContext('2d');

  function getActiveSkinStyle() {
    const id = ctx.state.profile?.runnerSkin || 'cyan';
    return SKIN_COLORS[id] || SKIN_COLORS.cyan;
  }

  function resetRunState() {
    track = generateDailyTrack(dayKey);
    elapsedMs = 0;
    worldX = 0;
    speed = 265;
    coinsCollected = 0;
    usedReviveThisRun = false;
    ghostEvents = [];
    particles = [];
    passedGhosts = new Set();

    player.y = 0;
    player.vy = 0;
    player.jumpsLeft = 2;
    player.slideTimer = 0;

    activeGhosts = ghostsData.map((gh) => ({
      ...gh,
      targetX: (gh.distance || 0) * 10,
      y: 0,
      vy: 0,
      slideTimer: 0,
      evIdx: 0,
      alive: true,
    }));

    q('#rr-hud-dist').textContent = '0m';
    q('#rr-hud-coins').textContent = '⚡ 0';
  }

  function spawnParticles(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x,
        y,
        vx: -80 - Math.random() * 110,
        vy: -40 - Math.random() * 120,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  function doJump() {
    if (phase === 'ready') {
      startGame();
      return;
    }
    if (phase !== 'playing') return;
    if (player.jumpsLeft > 0) {
      player.vy = JUMP_VEL;
      player.jumpsLeft -= 1;
      player.slideTimer = 0;
      soundEngine.play('jump');
      triggerHaptic('light');
      spawnParticles(PLAYER_X, GROUND_Y - player.y, getActiveSkinStyle().primary, 7);
      if (ghostEvents.length < 160) ghostEvents.push([Math.round(elapsedMs), 'J']);
    }
  }

  function doSlide() {
    if (phase !== 'playing') return;
    player.slideTimer = 0.56;
    if (player.y > 0) player.vy = Math.max(player.vy, 380); // caída rápida al suelo
    soundEngine.play('slide');
    triggerHaptic('light');
    spawnParticles(PLAYER_X, GROUND_Y - 4, '#EC4899', 5);
    if (ghostEvents.length < 160) ghostEvents.push([Math.round(elapsedMs), 'S']);
  }

  function startGame() {
    soundEngine.unlock();
    soundEngine.play('click');
    if (!radioEngine.getState().isPlaying) {
      soundEngine.startSynthwaveLoop();
    }
    resetRunState();
    phase = 'playing';
    q('#rr-root')?.classList.add('game-shell-playing');
    q('#rr-overlay-ready').classList.add('hidden');
    q('#rr-overlay-over').classList.add('hidden');
    lastFrame = performance.now();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  async function triggerGameOver() {
    phase = 'gameover';
    q('#rr-root')?.classList.remove('game-shell-playing');
    soundEngine.stopSynthwaveLoop();
    soundEngine.play('crash');
    triggerHaptic('error');
    spawnParticles(PLAYER_X + 10, GROUND_Y - player.y - 16, '#F43F5E', 18);

    const dist = Math.max(1, Math.floor(worldX / 10));
    q('#rr-over-dist').textContent = `${formatNum(dist)}m`;
    q('#rr-revive-btn').classList.toggle('hidden', usedReviveThisRun);
    q('#rr-over-badge').textContent = dist > myBestToday ? '🔥 ¡Nuevo Récord Hoy!' : 'Fin de carrera';
    q('#rr-over-reward').textContent = 'Guardando...';
    q('#rr-overlay-over').classList.remove('hidden');

    try {
      const res = await api.submitRunnerRun({
        distance: dist,
        coinsCollected,
        ghostEvents,
        playerName: ctx.getPlayerName(),
        chatInstance: ctx.state.tgCtx?.chatInstance,
      });
      if (res.profile) ctx.updateProfile(res.profile);
      leaderboard = res.leaderboard || leaderboard;
      ghostsData = res.ghosts || ghostsData;
      if (dist > myBestToday) {
        myBestToday = dist;
        q('#rr-best-today').textContent = `${formatNum(myBestToday)}m`;
        if (dist >= 100) launchConfetti({ particleCount: 40 });
      }
      q('#rr-over-reward').textContent = `+${res.coinsAward || 0} ⚡`;
      attachDoubleRewardButton(q('#rr-double-ad-btn'), ctx, {
        baseCoins: Math.max(25, res.coinsAward || 30),
      });
      renderLeaderboard();
      renderSkins();
    } catch {
      q('#rr-over-reward').textContent = '';
    }
  }

  async function handleRevive() {
    if (usedReviveThisRun || phase !== 'gameover') return;
    soundEngine.play('click');
    try {
      await ctx.watchRewardedAd(null);
      usedReviveThisRun = true;
      // Limpiar obstáculos cercanos para reanudar seguro
      for (const obs of track.obstacles) {
        if (obs.x > worldX - 60 && obs.x < worldX + 340) {
          obs.cleared = true;
        }
      }
      player.y = 0;
      player.vy = 0;
      player.jumpsLeft = 2;
      player.slideTimer = 0;
      phase = 'playing';
      q('#rr-root')?.classList.add('game-shell-playing');
      q('#rr-overlay-over').classList.add('hidden');
      soundEngine.play('powerup');
      if (!radioEngine.getState().isPlaying) {
        soundEngine.startSynthwaveLoop();
      }
      lastFrame = performance.now();
      ctx.showToast('¡Revivido! Seguí rompiendo récords', '⚡');
    } catch (err) {
      ctx.showToast(err?.message || err?.description || 'Anuncio cancelado', '⚠️');
    }
  }

  function updatePhysics(dt) {
    if (phase !== 'playing') {
      // Animación suave de fondo en espera
      worldX += 48 * dt;
      return;
    }

    elapsedMs += dt * 1000;
    speed = Math.min(470, 265 + elapsedMs * 0.0042);
    worldX += speed * dt;

    // Física jugador
    if (player.slideTimer > 0) player.slideTimer = Math.max(0, player.slideTimer - dt);
    if (player.y > 0 || player.vy < 0) {
      player.vy += GRAVITY * dt;
      player.y -= player.vy * dt;
      if (player.y <= 0) {
        player.y = 0;
        player.vy = 0;
        player.jumpsLeft = 2;
      }
    }

    // Actualizar fantasmas reales de amigos
    for (const gh of activeGhosts) {
      if (worldX >= gh.targetX) {
        gh.alive = false;
        if (!passedGhosts.has(gh.userId) && gh.distance >= 25) {
          passedGhosts.add(gh.userId);
          soundEngine.play('powerup');
          ctx.showToast(`¡Superaste el fantasma de ${gh.playerName} (${gh.distance}m)!`, '👻');
        }
        continue;
      }
      while (gh.evIdx < gh.events.length && gh.events[gh.evIdx][0] <= elapsedMs) {
        const act = gh.events[gh.evIdx][1];
        if (act === 'J') {
          gh.vy = JUMP_VEL;
          gh.slideTimer = 0;
        } else if (act === 'S') {
          gh.slideTimer = 0.56;
        }
        gh.evIdx += 1;
      }
      if (gh.slideTimer > 0) gh.slideTimer = Math.max(0, gh.slideTimer - dt);
      if (gh.y > 0 || gh.vy < 0) {
        gh.vy += GRAVITY * dt;
        gh.y -= gh.vy * dt;
        if (gh.y <= 0) {
          gh.y = 0;
          gh.vy = 0;
        }
      }
    }

    // Hitbox del jugador (con margen justo)
    const pHeight = player.slideTimer > 0 ? 18 : player.h;
    const pLeft = PLAYER_X + 4;
    const pRight = PLAYER_X + player.w - 4;
    const pBottom = GROUND_Y - player.y;
    const pTop = pBottom - pHeight + 3;

    // Monedas
    for (const c of track.coins) {
      if (c.collected) continue;
      const sx = c.x - worldX + PLAYER_X;
      if (sx < -20) continue;
      if (sx > W + 20) break;
      const cy = GROUND_Y - c.yOffset;
      if (sx > pLeft - 10 && sx < pRight + 10 && cy > pTop - 10 && cy < pBottom + 10) {
        c.collected = true;
        coinsCollected += 1;
        soundEngine.play('coin');
        spawnParticles(sx, cy, '#FBBF24', 6);
      }
    }

    // Obstáculos
    for (const obs of track.obstacles) {
      if (obs.cleared) continue;
      const sx = obs.x - worldX + PLAYER_X;
      if (sx + obs.w < -20) continue;
      if (sx > W + 30) break;

      const oTop = obs.type === 'low' ? GROUND_Y - obs.h : GROUND_Y - 24 - obs.h;
      const oBottom = obs.type === 'low' ? GROUND_Y : GROUND_Y - 24;
      const oLeft = sx + 3;
      const oRight = sx + obs.w - 3;

      if (pRight > oLeft && pLeft < oRight && pBottom > oTop + 2 && pTop < oBottom - 2) {
        triggerGameOver();
        return;
      }
    }

    // Partículas
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 400 * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    q('#rr-hud-dist').textContent = `${formatNum(Math.floor(worldX / 10))}m`;
    q('#rr-hud-coins').textContent = `⚡ ${coinsCollected}`;
  }

  function drawScene() {
    // 1. Cielo Synthwave
    const sky = g.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#090616');
    sky.addColorStop(0.55, '#1B0E35');
    sky.addColorStop(1, '#4C1D57');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    // 2. Sol Retro 80s con líneas horizontales
    const sunGrad = g.createLinearGradient(0, 56, 0, 148);
    sunGrad.addColorStop(0, '#FDE047');
    sunGrad.addColorStop(0.5, '#F472B6');
    sunGrad.addColorStop(1, '#EC4899');
    g.fillStyle = sunGrad;
    g.beginPath();
    g.arc(W * 0.72, 118, 44, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#24103B';
    for (let sy = 104; sy < 160; sy += 9) {
      g.fillRect(W * 0.72 - 48, sy, 96, 3);
    }

    // 3. Skyline Parallax
    const bScroll = (worldX * 0.18) % track.skylineWidth;
    g.fillStyle = '#0D0A20';
    for (const b of track.buildings) {
      let x = b.x - bScroll;
      if (x + b.w < 0) x += track.skylineWidth;
      if (x > W) continue;
      g.fillRect(x, GROUND_Y - b.h, b.w, b.h);
      g.fillStyle = 'rgba(34,211,238,0.22)';
      for (let wy = GROUND_Y - b.h + 8; wy < GROUND_Y - 12; wy += 12) {
        g.fillRect(x + 5, wy, b.w - 10, 3);
      }
      g.fillStyle = '#0D0A20';
    }

    // 4. Suelo azotea + cuadrícula perspectiva neón
    g.fillStyle = '#09071A';
    g.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    g.strokeStyle = '#EC4899';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, GROUND_Y);
    g.lineTo(W, GROUND_Y);
    g.stroke();

    g.strokeStyle = 'rgba(236, 72, 153, 0.25)';
    g.lineWidth = 1;
    const gridOffset = worldX % 36;
    for (let gx = -gridOffset; gx < W + 40; gx += 36) {
      g.beginPath();
      g.moveTo(gx, GROUND_Y);
      g.lineTo(gx - 28, H);
      g.stroke();
    }
    for (let gy = GROUND_Y + 14; gy < H; gy += 15) {
      g.beginPath();
      g.moveTo(0, gy);
      g.lineTo(W, gy);
      g.stroke();
    }

    // 5. Monedas F3nix
    for (const c of track.coins) {
      if (c.collected) continue;
      const sx = c.x - worldX + PLAYER_X;
      if (sx < -12) continue;
      if (sx > W + 12) break;
      const cy = GROUND_Y - c.yOffset;
      g.fillStyle = '#FBBF24';
      g.shadowColor = '#F59E0B';
      g.shadowBlur = 10;
      g.beginPath();
      g.arc(sx, cy, 6, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
    }

    // 6. Obstáculos Neón (bajos = saltar, altos = drones para deslizar)
    for (const obs of track.obstacles) {
      if (obs.cleared) continue;
      const sx = obs.x - worldX + PLAYER_X;
      if (sx + obs.w < -10) continue;
      if (sx > W + 20) break;

      if (obs.type === 'low') {
        g.fillStyle = '#F43F5E';
        g.shadowColor = '#EC4899';
        g.shadowBlur = 12;
        g.fillRect(sx, GROUND_Y - obs.h, obs.w, obs.h);
        g.fillStyle = '#FDA4AF';
        g.fillRect(sx + 3, GROUND_Y - obs.h + 3, obs.w - 6, 4);
      } else {
        const y = GROUND_Y - 24 - obs.h;
        g.fillStyle = '#A855F7';
        g.shadowColor = '#C084FC';
        g.shadowBlur = 12;
        g.fillRect(sx, y, obs.w, obs.h);
        g.fillStyle = '#22D3EE';
        g.fillRect(sx + 5, y + obs.h - 6, obs.w - 10, 4);
      }
      g.shadowBlur = 0;
    }

    // 7. Fantasmas reales de amigos + Banderitas donde cayeron
    for (const gh of activeGhosts) {
      const ghStyle = SKIN_COLORS[gh.skin] || SKIN_COLORS.magenta;
      if (gh.alive && phase === 'playing') {
        const ghH = gh.slideTimer > 0 ? 18 : 38;
        const ghY = GROUND_Y - gh.y - ghH;
        g.save();
        g.globalAlpha = 0.42;
        g.fillStyle = ghStyle.primary;
        g.fillRect(PLAYER_X + 6, ghY, 20, ghH);
        g.globalAlpha = 0.85;
        g.font = 'bold 9px Inter, sans-serif';
        g.fillStyle = '#E2E8F0';
        g.textAlign = 'center';
        g.fillText(`👻 ${gh.playerName}`, PLAYER_X + 16, ghY - 5);
        g.restore();
      } else if (gh.targetX > 0) {
        const mx = gh.targetX - worldX + PLAYER_X;
        if (mx > -30 && mx < W + 30) {
          g.save();
          g.strokeStyle = 'rgba(244, 114, 182, 0.7)';
          g.setLineDash([3, 3]);
          g.beginPath();
          g.moveTo(mx, GROUND_Y);
          g.lineTo(mx, GROUND_Y - 64);
          g.stroke();
          g.setLineDash([]);
          g.fillStyle = 'rgba(15, 23, 42, 0.85)';
          g.fillRect(mx - 32, GROUND_Y - 82, 64, 17);
          g.font = 'bold 9px Inter, sans-serif';
          g.fillStyle = '#F9A8D4';
          g.textAlign = 'center';
          g.fillText(`💀 ${gh.playerName}`, mx, GROUND_Y - 70);
          g.restore();
        }
      }
    }

    // 8. Jugador Runner Neón
    const skinStyle = getActiveSkinStyle();
    const pH = player.slideTimer > 0 ? 18 : player.h;
    const pY = GROUND_Y - player.y - pH;
    g.save();
    g.shadowColor = skinStyle.glow;
    g.shadowBlur = 14;
    g.fillStyle = skinStyle.primary;
    g.fillRect(PLAYER_X, pY, player.w, pH);
    // Visor cibernético
    g.fillStyle = '#090614';
    g.fillRect(PLAYER_X + 11, pY + 5, 9, 5);
    g.fillStyle = '#FFFFFF';
    g.fillRect(PLAYER_X + 13, pY + 6, 5, 3);
    g.restore();

    // 9. Partículas
    for (const pt of particles) {
      g.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      g.fillStyle = pt.color;
      g.fillRect(pt.x, pt.y, pt.size, pt.size);
    }
    g.globalAlpha = 1;
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now;
    updatePhysics(dt);
    drawScene();
    rafId = requestAnimationFrame(loop);
  }

  function renderSkins() {
    const p = ctx.state.profile || {};
    const cur = p.runnerSkin || 'cyan';
    const unlocked = new Set([...(p.runnerUnlocked || ['cyan']), cur, 'cyan']);
    const isPro = Boolean(p.isPro);
    q('#rr-skins-row').innerHTML = skins
      .map((sk) => {
        const active = sk.id === cur;
        const owned = unlocked.has(sk.id) || sk.priceCoins === 0 || isPro;
        return `
        <button type="button" data-skin="${sk.id}"
          class="rr-skin-btn p-2 rounded-xl border text-center transition active:scale-95 ${
            active ? 'border-white bg-white/15' : 'border-white/10 bg-tg-bg/70 hover:bg-tg-card-hover'
          }">
          <div class="w-5 h-5 mx-auto rounded-full mb-1" style="background:${sk.primary};box-shadow:0 0 10px ${sk.glow}"></div>
          <p class="text-[9px] font-extrabold text-white truncate">${escapeHTML(sk.name.split(' ')[0])}</p>
          <p class="text-[9px] font-bold ${active ? 'text-emerald-300' : owned ? 'text-cyan-300' : 'text-amber-300'}">
            ${active ? '✓ Activa' : owned ? 'Lista' : `${sk.priceCoins} ⚡`}
          </p>
        </button>
      `;
      })
      .join('');

    container.querySelectorAll('.rr-skin-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        const skinObj = skins.find((s) => s.id === btn.dataset.skin);
        try {
          const res = await api.selectRunnerSkin(btn.dataset.skin);
          ctx.updateProfile(res.profile);
          if (res.message) ctx.showToast(res.message, '✨');
          renderSkins();
        } catch (err) {
          if (skinObj && skinObj.priceCoins > 0 && /necesitás/i.test(err.message || '')) {
            showQuickCoinsPrompt(ctx, {
              itemName: skinObj.name,
              priceCoins: skinObj.priceCoins,
              onCoinsAdded: () => renderSkins(),
            });
          } else {
            ctx.showToast(err.message, '⚡');
          }
        }
      });
    });
  }

  function renderLeaderboard() {
    const myId = ctx.state.profile?.id;
    const box = q('#rr-leaderboard');
    if (!leaderboard.length) {
      box.innerHTML = '<p class="text-xs text-slate-400 text-center py-3">Corré hoy para dejar tu primer fantasma en la pista.</p>';
      return;
    }
    box.innerHTML = leaderboard
      .map((r, i) => {
        const isMe = r.userId === myId;
        const medal = i === 0 ? '👑' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
        return `
          <div class="flex items-center justify-between px-3 py-2 rounded-xl ${isMe ? 'bg-pink-500/15 border border-pink-400/40' : 'bg-tg-bg/65'}">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-xs font-black w-5 text-center">${medal}</span>
              <span class="text-xs font-bold truncate ${isMe ? 'text-pink-300' : 'text-slate-100'}">${escapeHTML(r.playerName)} ${r.isPro ? '⭐' : ''}</span>
            </div>
            <span class="text-xs font-black text-cyan-300 tabular-nums shrink-0">${formatNum(r.distance)}m</span>
          </div>
        `;
      })
      .join('');
  }

  // Controles táctiles, teclado y swipe
  q('#rr-play-btn').addEventListener('click', startGame);
  q('#rr-retry-btn').addEventListener('click', startGame);
  q('#rr-revive-btn').addEventListener('click', handleRevive);
  q('#rr-btn-jump').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    doJump();
  });
  q('#rr-btn-slide').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    doSlide();
  });

  let touchStartY = null;
  canvas.addEventListener('pointerdown', (e) => {
    touchStartY = e.clientY;
    if (phase === 'playing') doJump();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (touchStartY !== null && e.clientY - touchStartY > 32) {
      doSlide();
      touchStartY = null;
    }
  });
  canvas.addEventListener('pointerup', () => {
    touchStartY = null;
  });

  function onKeyDown(e) {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      doJump();
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      doSlide();
    }
  }
  window.addEventListener('keydown', onKeyDown);

  q('#rr-share-btn').addEventListener('click', async () => {
    soundEngine.play('click');
    const dist = Math.max(myBestToday, Math.floor(worldX / 10));
    const shareUrl = buildAppShareUrl({
      startParam: 'runner',
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
      fallbackQuery: { app: 'runner' },
    });
    const text = `🌆 ROOF RUNNER (F3nix Hub)\n🏃 Corrí ${formatNum(dist)}m en la pista diaria de hoy!\n¿Podés superar mi fantasma en vivo? 👇`;
    await copyToClipboard(`${text}\n${shareUrl}`);
    shareViaTelegram({ shareUrl, text });
    ctx.showToast('Reto de Roof Runner listo para el grupo', '🌆');
  });

  // Cargar datos del día
  api
    .getRunnerToday()
    .then((res) => {
      dayKey = res.dayKey || dayKey;
      q('#rr-day-badge').textContent = dayKey;
      leaderboard = res.leaderboard || [];
      ghostsData = res.ghosts || [];
      skins = res.skins || [];
      myBestToday = res.myBestToday || 0;
      q('#rr-best-today').textContent = `${formatNum(myBestToday)}m`;
      if (phase === 'ready') resetRunState();
      renderSkins();
      renderLeaderboard();
    })
    .catch(() => {
      skins = Object.keys(SKIN_COLORS).map((id) => ({ id, name: id, priceCoins: 0, ...SKIN_COLORS[id] }));
      renderSkins();
    });

  lastFrame = performance.now();
  rafId = requestAnimationFrame(loop);

  return {
    onProfileUpdated() {
      renderSkins();
    },
    unmount() {
      if (rafId) cancelAnimationFrame(rafId);
      soundEngine.stopSynthwaveLoop();
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}
