/**
 * Módulo #12 de F3nix Hub: 👻 CYBER MAZE 82 · EDICIÓN PAC-MAN 256 (Infinito + Clásico 1–256).
 * - Modo 256 Infinito: laberinto vertical sin fin por Sectores (1..256+), Glitch 256 avanzando
 *   desde abajo, cadena 256 pastillas, 6 Power-Ups (Láser, Bomba, Tornado, Congelar, Imán, Gigante),
 *   frutas multiplicadoras (×2..×6) y 6 fantasmas (Blinky, Pinky, Inky, Clyde, Funky y Spunky).
 * - Modo Clásico 1–256: 6 laberintos rotativos progresivos, 8 frutas arcade y Nivel 256 Glitch.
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
import {
  COLS,
  ROWS,
  TILE,
  W,
  H,
  MAZES,
  CLASSIC_FRUITS,
  DEFAULT_SKINS,
  DIRS,
  DIR_LIST,
  oppositeDir,
} from './data.js';
import { createInfinite256Engine } from './infinite256.js';

function hashDay(dayKey, len) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dayKey.length; i += 1) {
    h ^= dayKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % len;
}

export function mountMazeApp(container, ctx) {
  let dayKey = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  let mazeTemplate = MAZES[hashDay(dayKey, MAZES.length)];
  let skins = DEFAULT_SKINS;
  let leaderboard = [];
  let groupLeaderboard = [];
  let hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
  let lbScope = 'global';
  let myBestScore = 0;

  let phase = 'ready'; // ready | playing | paused | gameover
  let playMode = 'infinite256'; // infinite256 | classic
  let rafId = null;
  let lastTs = 0;
  let unmounted = false;

  // Estado de juego
  let grid = [];
  let pelletsLeft = 0;
  let score = 0;
  let level = 1;
  let lives = 3;
  let wakaToggle = 0;
  let frightTimer = 0;
  let ghostCombo = 0;
  let waveClock = 0;
  let isScatterWave = false;
  let usedRevive = false;
  let bonusFruit = null; // { x, y, timer, points }
  let floatTexts = [];
  let dashTrail = [];

  const runner = {
    x: 9,
    y: 15,
    dir: DIRS.left,
    nextDir: DIRS.left,
    dashTimer: 0,
    dashCd: 0,
    invuln: 0,
  };

  let ghosts = [];

  function activeSkin() {
    const id = ctx.state.profile?.mazeSkin || 'cyber';
    return skins.find((s) => s.id === id) || skins[0];
  }

  function isWall(cx, cy, allowGate = false) {
    if (cy === 9 && (cx < 0 || cx >= COLS)) return false; // Túnel warp lateral
    if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) return true;
    const ch = grid[cy][cx];
    if (ch === '#') return true;
    if (ch === 'G' && !allowGate) return true;
    return false;
  }

  function loadLevelMap() {
    mazeTemplate = MAZES[(hashDay(dayKey, MAZES.length) + Math.max(0, level - 1)) % MAZES.length];
    grid = mazeTemplate.grid.map((row) => row.split(''));
    pelletsLeft = 0;
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (grid[r][c] === '.' || grid[r][c] === 'o') pelletsLeft += 1;
      }
    }
    bonusFruit = null;
    resetPositions();
  }

  function resetPositions() {
    runner.x = 9;
    runner.y = 15;
    runner.dir = DIRS.left;
    runner.nextDir = DIRS.left;
    runner.dashTimer = 0;
    runner.invuln = 1.2;
    waveClock = 0;
    isScatterWave = false;
    dashTrail = [];

    ghosts = [
      {
        id: 'blinky',
        name: 'Perseguidor',
        color: '#EF4444',
        x: 9,
        y: 7,
        dir: DIRS.left,
        homeDelay: 0,
        inHouse: false,
        enteringHouse: false,
        eaten: false,
        scatterX: COLS - 2,
        scatterY: 1,
      },
      {
        id: 'pinky',
        name: 'Emboscador',
        color: '#F472B6',
        x: 9,
        y: 9,
        dir: DIRS.up,
        homeDelay: 1.5,
        inHouse: true,
        enteringHouse: false,
        eaten: false,
        scatterX: 1,
        scatterY: 1,
      },
      {
        id: 'inky',
        name: 'Flanqueador',
        color: '#22D3EE',
        x: 8,
        y: 9,
        dir: DIRS.up,
        homeDelay: 3.5,
        inHouse: true,
        enteringHouse: false,
        eaten: false,
        scatterX: COLS - 2,
        scatterY: ROWS - 2,
      },
      {
        id: 'clyde',
        name: 'Impredecible',
        color: '#FB923C',
        x: 10,
        y: 9,
        dir: DIRS.up,
        homeDelay: 5.5,
        inHouse: true,
        enteringHouse: false,
        eaten: false,
        scatterX: 1,
        scatterY: ROWS - 2,
      },
    ];
  }

  container.innerHTML = `
    <div id="mz-root" class="screen-enter flex-1 flex flex-col gap-2">
      <!-- HUD Cyberpunk -->
      <div class="glass-maze rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <p id="mz-name-hud" class="text-[10px] font-black uppercase tracking-wider text-cyan-200 truncate">
            ${escapeHTML(mazeTemplate.name)} · NV.1
          </p>
          <div class="flex items-center gap-2 mt-0.5 text-xs font-bold text-white">
            <span id="mz-lives-hud">💛💛💛</span>
            <span id="mz-power-hud" class="hidden text-[10px] px-1.5 py-0.2 rounded bg-sky-400 text-slate-950 font-black">⚡ SOBRECARGA</span>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <div class="text-right">
            <p id="mz-score-hud" class="font-display text-lg font-black text-white leading-none tabular-nums">0</p>
            <p class="text-[9px] font-bold text-slate-400 mt-0.5">Récord: <span id="mz-best-hud">0</span></p>
          </div>
          <button id="mz-pause-btn" type="button" aria-label="Pausar"
            class="hidden w-8 h-8 rounded-xl glass-subtle text-white text-xs font-black flex items-center justify-center active:scale-90 transition">
            ⏸
          </button>
        </div>
      </div>

      <!-- Canvas Laberinto Neón -->
      <div class="flex-1 flex items-center justify-center min-h-0">
      <div class="w-full relative rounded-2xl overflow-hidden border border-cyan-400/40 shadow-2xl bg-[#03050C] select-none touch-none">
        <canvas id="mz-canvas" class="w-full block aspect-[361/399]"></canvas>

        <!-- Overlay Pausa -->
        <div id="mz-overlay-pause" class="hidden absolute inset-0 bg-black/78 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center space-y-3 z-10">
          <p class="text-2xl">⏸️</p>
          <h3 class="font-display text-xl font-black text-white">PARTIDA EN PAUSA</h3>
          <div class="grid grid-cols-2 gap-2 w-full max-w-[240px]">
            <button id="mz-resume-btn" type="button"
              class="btn-hero-maze py-2.5 px-3 rounded-xl text-slate-950 font-display font-black text-xs active:scale-95 transition">
              ▶ Seguir
            </button>
            <button id="mz-restart-pause-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle text-white font-bold text-xs active:scale-95 transition">
              🔄 Reiniciar
            </button>
          </div>
        </div>

        <!-- Overlay Inicio -->
        <div id="mz-overlay-ready" class="absolute inset-0 bg-black/76 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center space-y-2.5">
          <span class="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cyan-500/25 text-cyan-200 border border-cyan-400/45">
            👻 PAC-MAN 256 · NIVEL INFINITO
          </span>
          <h2 class="font-display text-2xl font-black text-white leading-none">CYBER MAZE 82</h2>
          <div class="grid grid-cols-2 gap-1.5 w-full max-w-[280px]">
            <button type="button" data-mz-mode="infinite256"
              class="p-2 rounded-xl border text-left transition bg-cyan-500/25 border-cyan-400 text-white shadow">
              <div class="text-[11px] font-black">♾️ 256 INFINITO</div>
              <div class="text-[9px] text-cyan-100/85 leading-tight mt-0.5">Glitch 256 + Cadena 256 + Láser/Tornado</div>
            </button>
            <button type="button" data-mz-mode="classic"
              class="p-2 rounded-xl border text-left transition bg-white/5 border-white/15 text-slate-300">
              <div class="text-[11px] font-black">🏰 CLÁSICO 1–256</div>
              <div class="text-[9px] text-slate-400 leading-tight mt-0.5">6 Laberintos rotativos y Nivel 256</div>
            </button>
          </div>
          <p id="mz-mode-desc" class="text-[11px] text-slate-200 max-w-[270px] leading-snug">
            Subí infinitamente huyendo del <strong>Glitch 256</strong>, juntá <strong>256 pastillas seguidas</strong> y activá Láser, Bomba, Tornado e Imán.
          </p>
          <button id="mz-start-btn" type="button"
            class="btn-hero-maze px-7 py-3 rounded-2xl text-slate-950 font-display font-black text-sm shadow-xl active:scale-95 transition">
            ▶ JUGAR PAC-MAN 256
          </button>
        </div>

        <!-- Overlay Game Over -->
        <div id="mz-overlay-over" class="hidden absolute inset-0 bg-black/82 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center space-y-2.5">
          <span class="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/25 text-rose-200 border border-rose-400/45">
            👻 ¡ATRAPADO!
          </span>
          <div>
            <p id="mz-over-score" class="font-display text-3xl font-black text-white tabular-nums leading-none">0</p>
            <p id="mz-over-meta" class="text-[11px] text-cyan-200 font-bold mt-1">Nivel 1 · guardando...</p>
          </div>

          <button id="mz-revive-btn" type="button"
            class="w-full max-w-[270px] py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-400 to-yellow-300 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
            🎬 Revivir con Super-Pastilla Activa (15s)
          </button>

          <button id="mz-double-btn" type="button"
            class="hidden w-full max-w-[270px] py-2.5 px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-display font-extrabold text-xs active:scale-95 transition">
          </button>

          <div class="grid grid-cols-2 gap-2 w-full max-w-[270px]">
            <button id="mz-retry-btn" type="button"
              class="btn-hero-maze py-2.5 px-3 rounded-xl text-slate-950 font-display font-black text-xs active:scale-95 transition">
              🔄 Jugar otra vez
            </button>
            <button id="mz-share-btn" type="button"
              class="py-2.5 px-3 rounded-xl glass-subtle hover:bg-tg-card-hover text-white font-bold text-xs active:scale-95 transition">
              📣 Retar grupo
            </button>
          </div>
        </div>
      </div>
      </div>

      <!-- Cruceta Ergonómica Anclada Abajo + Botón ⚡ DASH -->
      <div class="game-controls-dock flex items-center justify-between gap-2.5 select-none touch-none pt-1">
        <div class="grid grid-cols-3 gap-1.5 w-[186px] shrink-0">
          <div></div>
          <button type="button" data-mzd="up" class="h-12 rounded-xl glass-card active:bg-cyan-500/30 text-lg font-black text-white">▲</button>
          <div></div>
          <button type="button" data-mzd="left" class="h-12 rounded-xl glass-card active:bg-cyan-500/30 text-lg font-black text-white">◀</button>
          <button type="button" data-mzd="down" class="h-12 rounded-xl glass-card active:bg-cyan-500/30 text-lg font-black text-white">▼</button>
          <button type="button" data-mzd="right" class="h-12 rounded-xl glass-card active:bg-cyan-500/30 text-lg font-black text-white">▶</button>
        </div>
        <button id="mz-dash-btn" type="button"
          class="flex-1 h-[64px] rounded-2xl bg-gradient-to-tr from-cyan-500/30 to-yellow-400/30 border border-cyan-400/50 active:scale-95 text-sm font-black text-yellow-200 transition">
          ⚡ DASH
        </button>
      </div>

      <div class="game-lobby-extras space-y-2.5">
      <!-- Skins Neón -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between">
          <h3 class="font-display text-xs font-extrabold text-white">✨ Skins Neón Cyber Maze</h3>
          <span class="text-[10px] text-amber-300 font-bold">Coins o F3nix PRO</span>
        </div>
        <div id="mz-skins-grid" class="grid grid-cols-5 gap-1"></div>
      </div>

      <!-- Ranking Diario -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-xs font-extrabold text-white">🏆 Top Laberinto Hoy</h3>
            <span id="mz-day-label" class="text-[9px] text-slate-400 font-bold">${dayKey}</span>
          </div>
          <div id="mz-lb-scope"></div>
        </div>
        <div id="mz-board-list" class="space-y-1"></div>
      </div>

      ${
        !ctx.state.profile?.isPro
          ? renderProBannerHtml({
              headline: 'Fénix Solar PRO · Sin anuncios',
              perk: 'Todas las skins neón desbloqueadas y cero anuncios en las 17 apps.',
            })
          : ''
      }
      </div>
    </div>
  `;

  bindShopTriggers(container, ctx);

  const q = (s) => container.querySelector(s);
  const canvas = q('#mz-canvas');
  const c2d = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  c2d.scale(dpr, dpr);

  const inf256 = createInfinite256Engine({
    addFloat,
    getSkin: activeSkin,
    onStatsChange(st) {
      if (playMode !== 'infinite256' || unmounted) return;
      score = st.score;
      level = st.level;
      lives = st.lives;
      const nameEl = q('#mz-name-hud');
      const livesEl = q('#mz-lives-hud');
      const pwEl = q('#mz-power-hud');
      const scoreEl = q('#mz-score-hud');
      if (nameEl) nameEl.textContent = st.title;
      if (livesEl) livesEl.textContent = '💛'.repeat(Math.max(0, lives)) || '💀';
      if (pwEl) {
        if (st.powerLabel) {
          pwEl.textContent = st.powerLabel;
          pwEl.classList.remove('hidden');
        } else {
          pwEl.classList.add('hidden');
        }
      }
      if (scoreEl) scoreEl.textContent = formatNum(score);
    },
    onFinish(res) {
      score = res.score;
      level = res.level;
      endGame(res.detail);
    },
  });
  inf256.attachCanvasContext(c2d);

  function addFloat(tileX, tileY, text, color = '#67E8F9') {
    floatTexts.push({ x: (tileX + 0.5) * TILE, y: (tileY + 0.5) * TILE, text, color, life: 0.9, maxLife: 0.9 });
  }

  function syncHud() {
    if (playMode === 'infinite256') return;
    q('#mz-name-hud').textContent = `${mazeTemplate.name} · NV.${level}`;
    q('#mz-lives-hud').textContent = '💛'.repeat(Math.max(0, lives)) || '💀';
    const pwEl = q('#mz-power-hud');
    pwEl.textContent = '⚡ SOBRECARGA';
    pwEl.classList.toggle('hidden', frightTimer <= 0);
    q('#mz-score-hud').textContent = formatNum(score);
    const dashBtn = q('#mz-dash-btn');
    if (dashBtn) {
      dashBtn.textContent = runner.dashCd > 0 ? `⏳ ${Math.ceil(runner.dashCd)}s` : '⚡ DASH';
      dashBtn.classList.toggle('opacity-55', runner.dashCd > 0);
    }
  }

  function queueDir(dirKey) {
    if (playMode === 'infinite256') {
      inf256.queueDir(dirKey);
      return;
    }
    const d = DIRS[dirKey];
    if (!d) return;
    runner.nextDir = d;
    // Reversa 180° instantánea
    if (d.x === -runner.dir.x && d.y === -runner.dir.y) {
      runner.dir = d;
    }
  }

  function triggerDash() {
    if (phase !== 'playing') return;
    if (playMode === 'infinite256') {
      inf256.triggerDash();
      return;
    }
    if (runner.dashCd > 0) return;
    runner.dashTimer = 0.65;
    runner.dashCd = 7.5;
    soundEngine.play('nitro');
    triggerHaptic('medium');
    addFloat(runner.x, runner.y - 0.6, '⚡ DASH!', '#22D3EE');
    syncHud();
  }

  function startGame() {
    soundEngine.unlock();
    soundEngine.play('go');
    triggerHaptic('medium');
    score = 0;
    level = 1;
    lives = 3;
    frightTimer = 0;
    ghostCombo = 0;
    usedRevive = false;
    runner.dashCd = 0;
    floatTexts = [];
    if (playMode === 'infinite256') {
      inf256.reset();
    } else {
      loadLevelMap();
    }
    phase = 'playing';
    q('#mz-root')?.classList.add('game-shell-playing');
    q('#mz-overlay-ready').classList.add('hidden');
    q('#mz-overlay-over').classList.add('hidden');
    q('#mz-overlay-pause').classList.add('hidden');
    q('#mz-pause-btn').classList.remove('hidden');
    q('#mz-pause-btn').textContent = '⏸';
    syncHud();
    lastTs = performance.now();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setPaused(nextPaused) {
    if (nextPaused && phase === 'playing') {
      phase = 'paused';
      q('#mz-overlay-pause').classList.remove('hidden');
      q('#mz-pause-btn').textContent = '▶';
    } else if (!nextPaused && phase === 'paused') {
      phase = 'playing';
      q('#mz-overlay-pause').classList.add('hidden');
      q('#mz-pause-btn').textContent = '⏸';
      lastTs = performance.now();
    }
  }

  function endGame(customDetail = null) {
    phase = 'gameover';
    q('#mz-root')?.classList.remove('game-shell-playing');
    q('#mz-pause-btn').classList.add('hidden');
    q('#mz-overlay-pause').classList.add('hidden');
    soundEngine.play('crash');
    triggerHaptic('error');
    const detailText =
      customDetail ||
      (playMode === 'infinite256'
        ? `Sector ${level} · Modo 256`
        : `Nivel ${level} · ${mazeTemplate.name}`);
    q('#mz-over-score').textContent = formatNum(score);
    q('#mz-over-meta').textContent = `${playMode === 'infinite256' ? 'Sector' : 'Nivel'} ${level} · guardando...`;
    q('#mz-revive-btn').classList.toggle('hidden', usedRevive);
    q('#mz-revive-btn').textContent = ctx.state.profile?.isPro
      ? '⭐ Revivir PRO con Super-Pastilla'
      : '🎬 Revivir con Super-Pastilla Activa (15s)';
    q('#mz-double-btn').classList.add('hidden');
    q('#mz-overlay-over').classList.remove('hidden');

    api
      .submitArcadeRun('maze', {
        score,
        waveOrLevel: level,
        detail: detailText,
        skinId: activeSkin().id,
        playerName: ctx.getPlayerName(),
        chatInstance: ctx.state.tgCtx?.chatInstance,
      })
      .then((res) => {
        if (unmounted) return;
        if (res.profile) ctx.updateProfile(res.profile);
        if (res.leaderboard) leaderboard = res.leaderboard;
        if (res.groupLeaderboard) groupLeaderboard = res.groupLeaderboard;
        if (typeof res.hasGroup === 'boolean') hasGroup = res.hasGroup;
        if (score > myBestScore) {
          myBestScore = score;
          q('#mz-best-hud').textContent = formatNum(myBestScore);
          if (score >= 1500) launchConfetti({ particleCount: 45 });
        }
        q('#mz-over-meta').textContent = `${playMode === 'infinite256' ? 'Sector' : 'Nivel'} ${level} · +${res.coinsAward || 0} ⚡ Coins`;
        if (score > 0 && (res.coinsAward || 0) > 0) {
          attachDoubleRewardButton(q('#mz-double-btn'), ctx, {
            baseCoins: res.coinsAward,
          });
        }
        renderLeaderboard();
        renderSkins();
      })
      .catch(() => {});
  }

  async function handleRevive() {
    if (usedRevive || phase !== 'gameover') return;
    soundEngine.play('click');
    const btn = q('#mz-revive-btn');
    btn.disabled = true;
    try {
      if (!ctx.state.profile?.isPro) {
        await ctx.watchRewardedAd('revive');
      }
      usedRevive = true;
      if (playMode === 'infinite256') {
        inf256.revive();
      } else {
        lives = 2;
        frightTimer = 7.5;
        ghostCombo = 0;
        runner.invuln = 2.0;
        runner.dashCd = 0;
        ghosts.forEach((g) => {
          if (!g.inHouse) g.eaten = false;
        });
        soundEngine.play('powerup');
        addFloat(runner.x, runner.y - 0.6, '⚡ SUPER-PASTILLA!', '#FACC15');
        syncHud();
      }
      phase = 'playing';
      q('#mz-root')?.classList.add('game-shell-playing');
      q('#mz-overlay-over').classList.add('hidden');
      q('#mz-pause-btn').classList.remove('hidden');
      q('#mz-pause-btn').textContent = '⏸';
      lastTs = performance.now();
    } catch (err) {
      ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
    } finally {
      btn.disabled = false;
    }
  }

  function chooseGhostDirection(g, allowReverse = false) {
    const cx = Math.round(g.x);
    const cy = Math.round(g.y);
    const revX = -g.dir.x;
    const revY = -g.dir.y;

    const candidates = DIR_LIST.filter((d) => {
      if (!allowReverse && d.x === revX && d.y === revY) return false;
      return !isWall(cx + d.x, cy + d.y, false);
    });
    if (!candidates.length) {
      // Sin salida: permitir reversa
      const fallback = DIR_LIST.find((d) => !isWall(cx + d.x, cy + d.y, false));
      return fallback || g.dir;
    }

    // Modo asustado: huir activamente del jugador (con ligera imprevisibilidad)
    if (frightTimer > 0 && !g.eaten) {
      let best = candidates[0];
      let maxD = -Infinity;
      for (const d of candidates) {
        let nx = cx + d.x;
        const ny = cy + d.y;
        if (ny === 9 && (nx < 0 || nx >= COLS)) nx = (nx + COLS) % COLS;
        const dist = Math.hypot(nx - runner.x, ny - runner.y) + Math.random() * 1.4;
        if (dist > maxD) {
          maxD = dist;
          best = d;
        }
      }
      return best;
    }

    // Objetivo según personalidad clásica de cada fantasma (Chase vs Scatter)
    let tx = runner.x;
    let ty = runner.y;
    if (g.eaten) {
      tx = 9;
      ty = 7;
    } else if (isScatterWave) {
      tx = g.scatterX;
      ty = g.scatterY;
    } else if (g.id === 'pinky') {
      // Emboscador: apunta 4 casillas delante del corredor
      tx = runner.x + runner.dir.x * 4;
      ty = runner.y + runner.dir.y * 4;
    } else if (g.id === 'inky') {
      // Flanqueador: vector combinado con Blinky para encerrar
      const blinky = ghosts[0] || g;
      const aheadX = runner.x + runner.dir.x * 2;
      const aheadY = runner.y + runner.dir.y * 2;
      tx = aheadX + (aheadX - blinky.x);
      ty = aheadY + (aheadY - blinky.y);
    } else if (g.id === 'clyde') {
      // Impredecible: persigue de lejos, se desvía a su esquina si está muy cerca
      if (Math.hypot(g.x - runner.x, g.y - runner.y) < 5.5) {
        tx = g.scatterX;
        ty = g.scatterY;
      }
    }

    let best = candidates[0];
    let bestD = Infinity;
    for (const d of candidates) {
      let nx = cx + d.x;
      const ny = cy + d.y;
      if (ny === 9 && (nx < 0 || nx >= COLS)) nx = (nx + COLS) % COLS;
      const dist = Math.hypot(nx - tx, ny - ty);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  function reverseActiveGhosts() {
    for (const g of ghosts) {
      if (!g.inHouse && !g.enteringHouse && !g.eaten) {
        g.dir = oppositeDir(g.dir);
      }
    }
  }

  function update(dt) {
    if (phase !== 'playing') return;

    if (runner.invuln > 0) runner.invuln -= dt;
    if (runner.dashTimer > 0) runner.dashTimer -= dt;
    if (runner.dashCd > 0) {
      const prevSec = Math.ceil(runner.dashCd);
      runner.dashCd = Math.max(0, runner.dashCd - dt);
      if (Math.ceil(runner.dashCd) !== prevSec) syncHud();
    }
    if (frightTimer > 0) {
      frightTimer = Math.max(0, frightTimer - dt);
      if (frightTimer <= 0) {
        ghostCombo = 0;
        syncHud();
      }
    }

    // Movimiento del corredor con Turn Buffering exacto
    const rSpeed = runner.dashTimer > 0 ? 11.2 : 6.1 + Math.min(1.6, (level - 1) * 0.28);
    const step = rSpeed * dt;

    const nearCx = Math.round(runner.x);
    const nearCy = Math.round(runner.y);
    const distToCenter = Math.hypot(runner.x - nearCx, runner.y - nearCy);

    if (distToCenter <= Math.max(0.16, step * 1.15)) {
      // Probar giro en cola (nextDir)
      if (!isWall(nearCx + runner.nextDir.x, nearCy + runner.nextDir.y)) {
        if (runner.nextDir !== runner.dir) {
          runner.x = nearCx;
          runner.y = nearCy;
          runner.dir = runner.nextDir;
        }
      }
    }

    const nextX = runner.x + runner.dir.x * step;
    const nextY = runner.y + runner.dir.y * step;
    const checkCol = Math.round(nextX + runner.dir.x * 0.42);
    const checkRow = Math.round(nextY + runner.dir.y * 0.42);

    if (!isWall(checkCol, checkRow)) {
      runner.x = nextX;
      runner.y = nextY;
      // Mantener alineado en el eje perpendicular
      if (runner.dir.x !== 0) runner.y += (nearCy - runner.y) * Math.min(1, dt * 16);
      if (runner.dir.y !== 0) runner.x += (nearCx - runner.x) * Math.min(1, dt * 16);
    } else {
      runner.x = nearCx;
      runner.y = nearCy;
    }

    // Túnel Warp lateral (fila 9)
    if (runner.x < -0.5) runner.x = COLS - 0.5;
    if (runner.x > COLS - 0.5) runner.x = -0.5;

    if (runner.dashTimer > 0) {
      dashTrail.push({ x: runner.x, y: runner.y, life: 0.25 });
    }
    for (let i = dashTrail.length - 1; i >= 0; i -= 1) {
      dashTrail[i].life -= dt;
      if (dashTrail[i].life <= 0) dashTrail.splice(i, 1);
    }

    // Comer pastillas y orbes de sobrecarga
    const rc = Math.max(0, Math.min(COLS - 1, Math.round(runner.x)));
    const rr = Math.max(0, Math.min(ROWS - 1, Math.round(runner.y)));
    const tile = grid[rr][rc];
    if (tile === '.') {
      grid[rr][rc] = ' ';
      pelletsLeft -= 1;
      score += 10;
      wakaToggle += 1;
      soundEngine.play('waka', wakaToggle);
      if (pelletsLeft === 85 && !bonusFruit) {
        const fruitSpec = CLASSIC_FRUITS[Math.min(CLASSIC_FRUITS.length - 1, Math.floor((level - 1) / 2))];
        bonusFruit = { x: 9, y: 11, timer: 10, icon: fruitSpec.icon, points: fruitSpec.points + level * 50 };
      }
      syncHud();
    } else if (tile === 'o') {
      grid[rr][rc] = ' ';
      pelletsLeft -= 1;
      score += 50;
      frightTimer = Math.max(4.5, 7.8 - (level - 1) * 0.4);
      ghostCombo = 0;
      reverseActiveGhosts();
      soundEngine.play('powerup');
      triggerHaptic('medium');
      addFloat(rc, rr - 0.5, '⚡ ¡SOBRECARGA!', '#38BDF8');
      syncHud();
    }

    // Fruta neón bonus
    if (bonusFruit) {
      bonusFruit.timer -= dt;
      if (Math.hypot(runner.x - bonusFruit.x, runner.y - bonusFruit.y) < 0.75) {
        score += bonusFruit.points;
        soundEngine.play('coin');
        triggerHaptic('success');
        addFloat(bonusFruit.x, bonusFruit.y - 0.5, `${bonusFruit.icon || '🍒'} +${bonusFruit.points}`, '#F472B6');
        bonusFruit = null;
        syncHud();
      } else if (bonusFruit.timer <= 0) {
        bonusFruit = null;
      }
    }

    // Nivel completado!
    if (pelletsLeft <= 0) {
      level += 1;
      score += 500;
      frightTimer = 0;
      soundEngine.play('finish');
      triggerHaptic('success');
      addFloat(9, 10, `🔥 ¡NIVEL ${level}! +500`, '#34D399');
      loadLevelMap();
      syncHud();
      return;
    }

    // Ciclo clásico Chase / Scatter (arranca persiguiendo de inmediato!)
    if (frightTimer <= 0) {
      waveClock += dt;
      const nextScatter =
        (waveClock >= 16 && waveClock < 20) || (waveClock >= 40 && waveClock < 44);
      if (nextScatter !== isScatterWave) {
        isScatterWave = nextScatter;
        reverseActiveGhosts();
      }
    }

    // Actualizar 4 fantasmas con avance exacto celda-a-celda e IA clásica
    const baseGhostSpd = 4.8 + Math.min(2.1, (level - 1) * 0.34);
    for (let gi = 0; gi < ghosts.length; gi += 1) {
      const g = ghosts[gi];

      // Ojos entrando por la puerta rosa para regenerarse
      if (g.enteringHouse) {
        g.x = 9;
        g.y += 5.4 * dt;
        g.dir = DIRS.down;
        if (g.y >= 9) {
          g.y = 9;
          g.enteringHouse = false;
          g.eaten = false;
          g.inHouse = true;
          g.homeDelay = 0.8;
          g.dir = DIRS.up;
        }
        continue;
      }

      if (g.homeDelay > 0) {
        g.homeDelay -= dt;
        // Rebote clásico dentro de la casita mientras esperan turno
        g.y = 9 + Math.sin(waveClock * 7 + gi * 1.4) * 0.14;
        continue;
      }

      if (g.inHouse) {
        // Primero alinearse al centro (x = 9), luego subir limpio por la puerta G (9,8) hasta (9,7)
        const exitSpd = 4.2 * dt;
        if (Math.abs(9 - g.x) > 0.04) {
          const stepX = Math.sign(9 - g.x) * Math.min(Math.abs(9 - g.x), exitSpd);
          g.x += stepX;
          g.y += (9 - g.y) * Math.min(1, dt * 14);
          g.dir = stepX >= 0 ? DIRS.right : DIRS.left;
        } else {
          g.x = 9;
          g.dir = DIRS.up;
          g.y -= exitSpd;
          if (g.y <= 7) {
            g.y = 7;
            g.inHouse = false;
            g.dir = chooseGhostDirection(g, true);
          }
        }
        continue;
      }

      const gSpd = g.eaten
        ? 9.2
        : frightTimer > 0
          ? baseGhostSpd * 0.62
          : g.id === 'blinky' && pelletsLeft <= 35
            ? baseGhostSpd * 1.08
            : baseGhostSpd;
      let rem = gSpd * dt;
      let guard = 0;

      while (rem > 1e-6 && guard < 4) {
        guard += 1;
        const atTileX = Math.abs(g.x - Math.round(g.x)) < 1e-4;
        const atTileY = Math.abs(g.y - Math.round(g.y)) < 1e-4;
        if (atTileX && atTileY) {
          const cx = Math.round(g.x);
          const cy = Math.round(g.y);
          g.x = cx;
          g.y = cy;
          if (isWall(cx + g.dir.x, cy + g.dir.y, false)) {
            g.dir = chooseGhostDirection(g, true);
            if (isWall(cx + g.dir.x, cy + g.dir.y, false)) break;
          }
        }

        let nextX = g.x;
        let nextY = g.y;
        let distToNext = 0;
        if (g.dir.x > 0) {
          nextX = Math.floor(g.x + 1e-5) + 1;
          distToNext = nextX - g.x;
        } else if (g.dir.x < 0) {
          nextX = Math.ceil(g.x - 1e-5) - 1;
          distToNext = g.x - nextX;
        } else if (g.dir.y > 0) {
          nextY = Math.floor(g.y + 1e-5) + 1;
          distToNext = nextY - g.y;
        } else {
          nextY = Math.ceil(g.y - 1e-5) - 1;
          distToNext = g.y - nextY;
        }

        if (rem < distToNext) {
          g.x += g.dir.x * rem;
          g.y += g.dir.y * rem;
          rem = 0;
        } else {
          g.x = nextX;
          g.y = nextY;
          rem -= distToNext;

          // Túnel Warp lateral en fila 9
          if (Math.round(g.y) === 9) {
            if (g.x < 0) g.x = COLS - 1;
            else if (g.x >= COLS) g.x = 0;
          }

          // Ojos llegan a la puerta de su casita para regenerarse
          if (g.eaten && Math.round(g.x) === 9 && Math.round(g.y) === 7) {
            g.enteringHouse = true;
            g.dir = DIRS.down;
            rem = 0;
            break;
          }

          g.dir = chooseGhostDirection(g, false);
        }
      }

      // Colisión fantasma vs corredor
      if (!g.eaten && !g.enteringHouse && Math.hypot(g.x - runner.x, g.y - runner.y) < 0.62) {
        if (frightTimer > 0) {
          g.eaten = true;
          ghostCombo = Math.min(4, ghostCombo + 1);
          const pts = 200 * Math.pow(2, ghostCombo - 1);
          score += pts;
          soundEngine.play('ghost_eat');
          triggerHaptic('success');
          addFloat(g.x, g.y - 0.5, `+${pts}!`, '#FDE047');
          syncHud();
        } else if (runner.dashTimer <= 0 && runner.invuln <= 0) {
          lives -= 1;
          soundEngine.play('wrong');
          triggerHaptic('error');
          syncHud();
          if (lives <= 0) {
            endGame();
            return;
          }
          resetPositions();
          return;
        }
      }
    }

    for (let i = floatTexts.length - 1; i >= 0; i -= 1) {
      floatTexts[i].y -= 28 * dt;
      floatTexts[i].life -= dt;
      if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
    }
  }

  function render(nowMs) {
    c2d.fillStyle = '#03050C';
    c2d.fillRect(0, 0, W, H);

    // Paredes neón + pastillas + orbes
    const pulse = 0.72 + Math.sin(nowMs / 150) * 0.28;
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const ch = grid[r]?.[c];
        const px = c * TILE;
        const py = r * TILE;

        if (ch === '#') {
          c2d.fillStyle = mazeTemplate.wallFill;
          c2d.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
          c2d.strokeStyle = mazeTemplate.wallColor;
          c2d.lineWidth = 1.4;
          c2d.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
        } else if (ch === 'G') {
          c2d.fillStyle = '#F472B6';
          c2d.fillRect(px, py + TILE / 2 - 2, TILE, 4);
        } else if (ch === '.') {
          c2d.fillStyle = '#FDE68A';
          c2d.beginPath();
          c2d.arc(px + TILE / 2, py + TILE / 2, 2.2, 0, Math.PI * 2);
          c2d.fill();
        } else if (ch === 'o') {
          c2d.fillStyle = '#38BDF8';
          c2d.globalAlpha = pulse;
          c2d.beginPath();
          c2d.arc(px + TILE / 2, py + TILE / 2, 5.5, 0, Math.PI * 2);
          c2d.fill();
          c2d.globalAlpha = 1;
        }
      }
    }

    // Fruta neón bonus
    if (bonusFruit) {
      c2d.font = '14px sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText(bonusFruit.icon || '🍒', (bonusFruit.x + 0.5) * TILE, (bonusFruit.y + 0.78) * TILE);
    }

    // Homenaje Glitch 256 al alcanzar Nivel 256+ en Modo Clásico
    if (level >= 256) {
      const glChars = ['2', '5', '6', '#', '@', '▒'];
      for (let gr = 0; gr < ROWS; gr += 1) {
        for (let gc = 12; gc < COLS; gc += 1) {
          const seed = (gr * 19 + gc * 7 + Math.floor(nowMs / 130)) % glChars.length;
          c2d.fillStyle = seed % 2 === 0 ? 'rgba(239, 68, 68, 0.28)' : 'rgba(56, 189, 248, 0.25)';
          c2d.fillRect(gc * TILE + 2, gr * TILE + 2, TILE - 4, TILE - 4);
          c2d.fillStyle = '#FEF08A';
          c2d.font = '8px monospace';
          c2d.fillText(glChars[seed], (gc + 0.5) * TILE, (gr + 0.65) * TILE);
        }
      }
    }

    // Estela Dash
    const skin = activeSkin();
    dashTrail.forEach((tr) => {
      c2d.globalAlpha = Math.max(0, tr.life * 2);
      c2d.fillStyle = '#22D3EE';
      c2d.beginPath();
      c2d.arc((tr.x + 0.5) * TILE, (tr.y + 0.5) * TILE, 7.5, 0, Math.PI * 2);
      c2d.fill();
    });
    c2d.globalAlpha = 1;

    // Corredor estilo Pac-Man Neón (boca animada!)
    const invBlink = runner.invuln > 0 && Math.floor(nowMs / 90) % 2 === 0;
    if (!invBlink) {
      const rx = (runner.x + 0.5) * TILE;
      const ry = (runner.y + 0.5) * TILE;
      const mouth = 0.25 + Math.abs(Math.sin(nowMs / 75)) * 0.45;
      c2d.save();
      c2d.translate(rx, ry);
      c2d.rotate(runner.dir.angle);
      c2d.fillStyle = runner.dashTimer > 0 ? '#67E8F9' : skin.color;
      c2d.shadowColor = skin.glow;
      c2d.shadowBlur = 10;
      c2d.beginPath();
      c2d.moveTo(0, 0);
      c2d.arc(0, 0, 8.2, mouth, Math.PI * 2 - mouth);
      c2d.closePath();
      c2d.fill();
      c2d.restore();
      c2d.shadowBlur = 0;
    }

    // 4 Fantasmas cyberpunk
    ghosts.forEach((g) => {
      const gx = (g.x + 0.5) * TILE;
      const gy = (g.y + 0.5) * TILE;
      const frightened = frightTimer > 0 && !g.eaten;
      const flashWhite = frightened && frightTimer < 2.0 && Math.floor(nowMs / 130) % 2 === 0;

      c2d.save();
      c2d.translate(gx, gy);
      if (!g.eaten) {
        c2d.fillStyle = frightened ? (flashWhite ? '#F8FAFC' : '#2563EB') : g.color;
        c2d.beginPath();
        c2d.arc(0, -1, 7.5, Math.PI, 0);
        c2d.lineTo(7.5, 7);
        c2d.lineTo(3.5, 4.5);
        c2d.lineTo(0, 7);
        c2d.lineTo(-3.5, 4.5);
        c2d.lineTo(-7.5, 7);
        c2d.closePath();
        c2d.fill();
      }
      // Ojos brillantes mirando hacia su dirección
      c2d.fillStyle = '#FFFFFF';
      c2d.beginPath();
      c2d.arc(-2.6, -1.8, 2.2, 0, Math.PI * 2);
      c2d.arc(2.6, -1.8, 2.2, 0, Math.PI * 2);
      c2d.fill();
      c2d.fillStyle = frightened ? '#FACC15' : '#0F172A';
      c2d.beginPath();
      c2d.arc(-2.6 + g.dir.x * 1, -1.8 + g.dir.y * 1, 1.1, 0, Math.PI * 2);
      c2d.arc(2.6 + g.dir.x * 1, -1.8 + g.dir.y * 1, 1.1, 0, Math.PI * 2);
      c2d.fill();
      c2d.restore();
    });

    // Textos flotantes (200 -> 400 -> 800 -> 1600!)
    floatTexts.forEach((ft) => {
      c2d.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      c2d.font = '900 13px "Plus Jakarta Sans", Inter, sans-serif';
      c2d.textAlign = 'center';
      c2d.fillStyle = ft.color;
      c2d.fillText(ft.text, ft.x, ft.y);
    });
    c2d.globalAlpha = 1;
  }

  function loop(ts) {
    if (unmounted) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - (lastTs || ts)) / 1000));
    lastTs = ts;
    if (playMode === 'infinite256') {
      if (phase === 'playing') inf256.update(dt);
      inf256.render(ts);
    } else {
      update(dt);
      render(ts);
    }
    rafId = requestAnimationFrame(loop);
  }

  function renderSkins() {
    const gridEl = q('#mz-skins-grid');
    if (!gridEl) return;
    const p = ctx.state.profile || {};
    const unlocked = new Set(p.mazeUnlocked || ['cyber']);
    const equipped = p.mazeSkin || 'cyber';

    gridEl.innerHTML = skins
      .map((s) => {
        const owned = unlocked.has(s.id) || s.priceCoins === 0 || (p.isPro && s.proFree);
        const active = equipped === s.id;
        return `
          <button type="button" data-mz-skin="${s.id}"
            class="p-1.5 rounded-xl border text-center transition active:scale-95 space-y-1 ${
              active ? 'bg-cyan-500/20 border-cyan-400/70 shadow' : 'bg-tg-bg/75 border-white/8 hover:bg-tg-card-hover'
            }">
            <div class="w-4 h-4 mx-auto rounded-full border border-white/30" style="background:${s.color};box-shadow:0 0 8px ${s.glow}"></div>
            <p class="text-[9px] font-extrabold text-white truncate">${escapeHTML(s.name.split(' ')[0])}</p>
            <p class="text-[8px] font-bold ${active ? 'text-cyan-200' : owned ? 'text-emerald-300' : 'text-amber-300'} truncate">
              ${active ? '✓' : owned ? 'Lista' : `⚡${s.priceCoins}`}
            </p>
          </button>
        `;
      })
      .join('');

    gridEl.querySelectorAll('[data-mz-skin]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        const skinObj = skins.find((s) => s.id === btn.dataset.mzSkin);
        try {
          const res = await api.selectArcadeSkin('maze', btn.dataset.mzSkin);
          if (res.profile) ctx.updateProfile(res.profile);
          ctx.showToast(res.message || 'Skin equipada', '👻');
          renderSkins();
        } catch (err) {
          if (skinObj && skinObj.priceCoins > 0 && /necesitás/i.test(err.message || '')) {
            showQuickCoinsPrompt(ctx, {
              itemName: skinObj.name,
              priceCoins: skinObj.priceCoins,
              onCoinsAdded: () => renderSkins(),
            });
          } else {
            ctx.showToast(err.message || 'Necesitás más Coins', '⚡');
          }
        }
      });
    });
  }

  function renderLeaderboard() {
    const scopeBox = q('#mz-lb-scope');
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
    const list = q('#mz-board-list');
    if (!list) return;
    const rows = lbScope === 'group' ? groupLeaderboard : leaderboard;
    if (!rows.length) {
      list.innerHTML =
        lbScope === 'group'
          ? `<p class="text-[11px] text-slate-400 text-center py-2">${
              hasGroup
                ? 'Todavía nadie de tu grupo jugó hoy. ¡Marcá el primer puntaje!'
                : 'Abrí Cyber Maze desde un grupo de Telegram para ver el ranking de tus amigos.'
            }</p>`
          : '<p class="text-[11px] text-slate-400 text-center py-2">Sé el primero en conquistar el laberinto diario.</p>';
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
          <span class="font-black text-cyan-300 tabular-nums shrink-0">${formatNum(r.score)} pts · Nv.${r.wave_or_level}</span>
        </div>
      `
      )
      .join('');
  }

  // Swipes táctiles con Turn Buffering sobre el Canvas
  let touchStart = null;
  canvas.addEventListener('pointerdown', (e) => {
    touchStart = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!touchStart || phase !== 'playing') return;
    const dx = e.clientX - touchStart.x;
    const dy = e.clientY - touchStart.y;
    if (Math.hypot(dx, dy) >= 18) {
      if (Math.abs(dx) > Math.abs(dy)) queueDir(dx > 0 ? 'right' : 'left');
      else queueDir(dy > 0 ? 'down' : 'up');
      touchStart = { x: e.clientX, y: e.clientY };
    }
  });
  canvas.addEventListener('pointerup', () => { touchStart = null; });
  canvas.addEventListener('pointercancel', () => { touchStart = null; });

  container.querySelectorAll('[data-mzd]').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      queueDir(btn.dataset.mzd);
    });
  });

  const onKeyDown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { if (phase === 'playing') e.preventDefault(); queueDir('left'); }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { if (phase === 'playing') e.preventDefault(); queueDir('right'); }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { if (phase === 'playing') e.preventDefault(); queueDir('up'); }
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { if (phase === 'playing') e.preventDefault(); queueDir('down'); }
    if (e.key === ' ' && phase === 'playing') { e.preventDefault(); triggerDash(); }
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (phase === 'playing' || phase === 'paused')) {
      e.preventDefault();
      setPaused(phase === 'playing');
    }
  };
  const onVisChange = () => {
    if (document.hidden && phase === 'playing') setPaused(true);
  };
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisChange);

  container.querySelectorAll('[data-mz-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      playMode = btn.dataset.mzMode;
      container.querySelectorAll('[data-mz-mode]').forEach((b) => {
        const active = b.dataset.mzMode === playMode;
        b.className = active
          ? 'p-2 rounded-xl border text-left transition bg-cyan-500/25 border-cyan-400 text-white shadow'
          : 'p-2 rounded-xl border text-left transition bg-white/5 border-white/15 text-slate-300';
      });
      const desc = q('#mz-mode-desc');
      if (desc) {
        desc.innerHTML =
          playMode === 'infinite256'
            ? 'Subí infinitamente huyendo del <strong>Glitch 256</strong>, juntá <strong>256 pastillas seguidas</strong> y activá Láser, Bomba, Tornado e Imán.'
            : '6 laberintos rotativos progresivos, 8 frutas clásicas (🍒→🔑) y homenaje <strong>Nivel 256 Glitch</strong>.';
      }
      if (playMode === 'infinite256') inf256.reset();
      else loadLevelMap();
    });
  });

  q('#mz-start-btn').addEventListener('click', startGame);
  q('#mz-retry-btn').addEventListener('click', startGame);
  q('#mz-pause-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(phase === 'playing'); });
  q('#mz-resume-btn').addEventListener('click', () => { soundEngine.play('click'); setPaused(false); });
  q('#mz-restart-pause-btn').addEventListener('click', startGame);
  q('#mz-dash-btn').addEventListener('click', triggerDash);
  q('#mz-revive-btn').addEventListener('click', handleRevive);
  q('#mz-share-btn').addEventListener('click', async () => {
    soundEngine.play('click');
    const shareUrl = buildAppShareUrl({
      startParam: 'maze',
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
      fallbackQuery: { app: 'maze' },
    });
    const text = `👻 Cyber Maze 82 (${mazeTemplate.name}): hice ${formatNum(score)} pts (Nivel ${level}). ¿Superás mi puntaje en el laberinto de hoy? 👇`;
    await copyToClipboard(`${text}\n${shareUrl}`);
    shareViaTelegram({ shareUrl, text });
  });

  inf256.reset();
  loadLevelMap();
  renderSkins();
  renderLeaderboard();
  api
    .getArcadeToday('maze', ctx.state.tgCtx?.chatInstance)
    .then((res) => {
      if (unmounted) return;
      if (res.dayKey && res.dayKey !== dayKey) {
        dayKey = res.dayKey;
        mazeTemplate = MAZES[hashDay(dayKey, MAZES.length)];
        loadLevelMap();
      }
      if (Array.isArray(res.catalog) && res.catalog.length) skins = res.catalog;
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup || ctx.state.tgCtx?.chatInstance);
      myBestScore = res.myBest?.score || 0;
      q('#mz-best-hud').textContent = formatNum(myBestScore);
      q('#mz-day-label').textContent = dayKey;
      syncHud();
      renderSkins();
      renderLeaderboard();
    })
    .catch(() => {});

  rafId = requestAnimationFrame(loop);

  return {
    onProfileUpdated() {
      renderSkins();
    },
    unmount() {
      unmounted = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisChange);
    },
  };
}
