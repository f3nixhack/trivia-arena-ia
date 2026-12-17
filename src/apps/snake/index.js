/**
 * App #17 de F3nix Hub: 🐍 VIPER NEO 2.5D (La Viborita Clásica Moderna).
 * - Perspectiva 2.5D trapezoidal con sombras reales, muros extruidos 3D e interpolación 60fps.
 * - 3 Modos completos: Clásico Nokia (paredes letales), Infinito (portales) y Campaña (5 Laberintos 3D).
 * - Turn-buffering de 2 giros + Swipe en tablero + Cruceta D-Pad clásica + Botón TURBO.
 * - Monetización: 5 Skins 3D (Coins/PRO), 🎬 Escudo 💎 en vivo, 🎬 Revivir tras choque, 🎬 x2 Coins y Ranking Global | Grupo.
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
  GRID_COLS,
  GRID_ROWS,
  SNAKE_MODES,
  SNAKE_SKINS_LIST,
  CAMPAIGN_MAZES,
  getSnakeSkin,
} from './data.js';
import { ARENA_W, ARENA_H, projectPoint, renderSnakeScene } from './renderer.js';

export function mountSnakeApp(container, ctx) {
  let mode = 'menu'; // menu | play | pause | crash_offer | gameover
  let selectedGameMode = 'classic'; // classic | infinite | campaign
  let lbScope = 'global';
  let leaderboard = [];
  let groupLeaderboard = [];
  let hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
  let rafId = null;
  let lastTs = 0;
  let globalTime = 0;
  let unmounted = false;
  let lastRunResult = null;
  let revivesUsed = 0;

  let s = null;

  function selectedSkinId() {
    return ctx.state.profile?.snakeSkin || 'emerald_cyber';
  }

  function isSkinUnlocked(skin) {
    const p = ctx.state.profile || {};
    if (skin.priceCoins === 0) return true;
    if (p.isPro && skin.proFree) return true;
    return Array.isArray(p.snakeUnlocked) && p.snakeUnlocked.includes(skin.id);
  }

  function createSnakeSegments() {
    return [
      { x: 6, y: 8, px: 5, py: 8 },
      { x: 5, y: 8, px: 4, py: 8 },
      { x: 4, y: 8, px: 3, py: 8 },
      { x: 3, y: 8, px: 2, py: 8 },
    ];
  }

  function findFreeCell(walls, snake, foods) {
    const blocked = new Set();
    walls.forEach(([x, y]) => blocked.add(`${x},${y}`));
    snake.forEach((seg) => blocked.add(`${seg.x},${seg.y}`));
    foods.forEach((f) => blocked.add(`${f.x},${f.y}`));

    const free = [];
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        if (!blocked.has(`${x},${y}`)) free.push([x, y]);
      }
    }
    if (free.length === 0) return null;
    return free[Math.floor(Math.random() * free.length)];
  }

  function spawnFood(kind = 'apple') {
    if (!s) return;
    const cell = findFreeCell(s.walls, s.snake, s.foods);
    if (!cell) return;
    const item = { kind, x: cell[0], y: cell[1] };
    if (kind === 'bonus') {
      item.ttl = 8.0;
      item.maxTtl = 8.0;
    } else if (kind === 'shield' || kind === 'slow' || kind === 'magnet') {
      item.ttl = 11.0;
      item.maxTtl = 11.0;
    }
    s.foods.push(item);
  }

  function spawnPopupGrid(gx, gy, text, color = '#FACC15', size = 12) {
    if (!s) return;
    const p = projectPoint(gx + 0.5, gy + 0.5, 10);
    s.particles.push({ x: p.x, y: p.y, vx: 0, vy: -32, text, color, size, life: 0.9, maxLife: 0.9 });
  }

  function spawnBurstGrid(gx, gy, color = '#34D399', count = 10) {
    if (!s) return;
    const p = projectPoint(gx + 0.5, gy + 0.5, 6);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 85;
      s.particles.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        color,
        r: 2 + Math.random() * 2.5,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  function loadMazeLevel(levelIdx) {
    if (!s) return;
    const maze = CAMPAIGN_MAZES[Math.min(CAMPAIGN_MAZES.length - 1, levelIdx)];
    s.campaignIdx = levelIdx;
    s.walls = maze.walls.map(([x, y]) => [x, y]);
    s.mazeWallColor = maze.wallColor;
    s.mazeTopColor = maze.topColor;
    s.snake = createSnakeSegments();
    s.dir = { x: 1, y: 0 };
    s.turnQueue = [];
    s.foods = [];
    s.invulnTimer = 1.4;
    spawnFood('apple');
    spawnPopupGrid(8, 5, `NIVEL ${maze.level}: ${maze.name.toUpperCase()}`, maze.topColor, 11);
  }

  function startRun(gameModeId = selectedGameMode) {
    selectedGameMode = gameModeId;
    soundEngine.unlock();
    soundEngine.play('go');
    triggerHaptic('medium');

    const skin = getSnakeSkin(selectedSkinId());
    if (!isSkinUnlocked(skin)) {
      ctx.showToast(`Equipá Cobra Esmeralda o desbloqueá ${skin.shortName}`, '🔒');
      return;
    }

    const modeMeta = SNAKE_MODES.find((m) => m.id === gameModeId) || SNAKE_MODES[0];
    const startMaze = gameModeId === 'campaign' ? CAMPAIGN_MAZES[0] : null;

    s = {
      skin,
      gameModeId,
      modeName: modeMeta.name,
      wallsKill: modeMeta.wallsKill,
      campaignIdx: 0,
      walls: startMaze ? startMaze.walls.map(([x, y]) => [x, y]) : [],
      mazeWallColor: startMaze ? startMaze.wallColor : '#10B981',
      mazeTopColor: startMaze ? startMaze.topColor : '#34D399',
      snake: createSnakeSegments(),
      dir: { x: 1, y: 0 },
      turnQueue: [],
      pendingGrow: 0,
      applesEaten: 0,
      maxLen: 4,
      score: 0,
      baseStepMs: 148,
      stepAccumMs: 0,
      turboActive: false,
      shieldCount: 0,
      slowTimer: 0,
      magnetTimer: 0,
      invulnTimer: 0.6,
      nearFood: false,
      foods: [],
      particles: [],
      victory: false,
      reason: '',
    };

    revivesUsed = 0;
    lastRunResult = null;
    spawnFood('apple');
    mode = 'play';
    render();
    startLoop();
  }

  function enqueueTurn(nx, ny) {
    if (!s || mode !== 'play') return;
    const last = s.turnQueue.length > 0 ? s.turnQueue[s.turnQueue.length - 1] : s.dir;
    if (nx === last.x && ny === last.y) return;
    if (nx === -last.x && ny === -last.y) return; // Evita choque inmediato 180°
    if (s.turnQueue.length < 2) {
      s.turnQueue.push({ x: nx, y: ny });
      triggerHaptic('selection');
    }
  }

  function getCurrentStepMs() {
    if (!s) return 148;
    const speedDrop = Math.min(76, s.applesEaten * 2.1);
    let ms = Math.max(70, s.baseStepMs - speedDrop);
    if (s.slowTimer > 0) ms *= 1.42;
    if (s.turboActive) ms *= 0.54;
    return ms;
  }

  function eatItemAt(hx, hy, idx) {
    const f = s.foods[idx];
    s.foods.splice(idx, 1);

    if (f.kind === 'apple') {
      s.applesEaten += 1;
      s.pendingGrow += 1;
      const pts = Math.round((15 + Math.min(35, s.applesEaten)) * (s.turboActive ? 1.5 : 1));
      s.score += pts;
      soundEngine.play(s.skin.retroBlock ? 'waka' : 'coin');
      triggerHaptic('light');
      spawnBurstGrid(hx, hy, '#EF4444', 9);
      spawnPopupGrid(hx, hy, `+${pts}${s.turboActive ? ' 🔥' : ''}`, '#FDE047', 11);

      // ¿Completó el tablero entero?!
      const totalWalkable = GRID_COLS * GRID_ROWS - s.walls.length;
      if (s.snake.length + s.pendingGrow >= totalWalkable) {
        s.score += 2000;
        finishGame(true, '¡Tablero completo al 100%!');
        return;
      }

      // Avance de Campaña cada 10 manzanas
      if (s.gameModeId === 'campaign' && s.applesEaten % 10 === 0) {
        if (s.campaignIdx < CAMPAIGN_MAZES.length - 1) {
          s.score += 300;
          soundEngine.play('powerup');
          triggerHaptic('heavy');
          loadMazeLevel(s.campaignIdx + 1);
          return;
        } else if (s.applesEaten >= 50) {
          s.score += 1200;
          finishGame(true, '¡5 Laberintos Completados!');
          return;
        }
      }

      spawnFood('apple');

      // Cada 5 manzanas aparece la mítica Fruta Bonus Nokia!
      if (s.applesEaten % 5 === 0 && !s.foods.some((it) => it.kind === 'bonus')) {
        spawnFood('bonus');
        soundEngine.play('beep');
      } else if (s.applesEaten % 4 === 2 && s.foods.length < 3) {
        const pPool = ['shield', 'slow', 'magnet'];
        spawnFood(pPool[(s.applesEaten + s.score) % pPool.length]);
      }
    } else if (f.kind === 'bonus') {
      const pts = Math.round(140 + f.ttl * 22);
      s.score += pts;
      s.pendingGrow += 1;
      soundEngine.play('powerup');
      triggerHaptic('heavy');
      spawnBurstGrid(hx, hy, '#FACC15', 14);
      spawnPopupGrid(hx, hy, `+${pts} 👑`, '#FACC15', 13);
    } else if (f.kind === 'shield') {
      s.shieldCount += 1;
      s.score += 60;
      soundEngine.play('powerup');
      spawnBurstGrid(hx, hy, '#38BDF8', 12);
      spawnPopupGrid(hx, hy, '+1 ESCUDO 💎', '#38BDF8', 11);
    } else if (f.kind === 'slow') {
      s.slowTimer = 6.5;
      s.score += 50;
      soundEngine.play('powerup');
      spawnBurstGrid(hx, hy, '#A855F7', 12);
      spawnPopupGrid(hx, hy, 'FRENO 6s ❄️', '#E879F9', 11);
    } else if (f.kind === 'magnet') {
      s.magnetTimer = 7.5;
      s.score += 50;
      soundEngine.play('powerup');
      spawnBurstGrid(hx, hy, '#F59E0B', 12);
      spawnPopupGrid(hx, hy, 'IMÁN 7s ⚡', '#FBBF24', 11);
    }
  }

  function stepGridTick() {
    if (!s || mode !== 'play') return;

    if (s.turnQueue.length > 0) {
      s.dir = s.turnQueue.shift();
    }

    const head = s.snake[0];
    let nx = head.x + s.dir.x;
    let ny = head.y + s.dir.y;

    // Bordes: paredes letales o portales infinitos
    const hitBorder = nx < 0 || nx >= GRID_COLS || ny < 0 || ny >= GRID_ROWS;
    if (hitBorder) {
      if (s.wallsKill) {
        handleCrash('Chocaste contra el muro 3D');
        return;
      }
      const ox = nx;
      const oy = ny;
      nx = (nx + GRID_COLS) % GRID_COLS;
      ny = (ny + GRID_ROWS) % GRID_ROWS;
      spawnBurstGrid(Math.max(0, Math.min(GRID_COLS - 1, ox)), Math.max(0, Math.min(GRID_ROWS - 1, oy)), '#22D3EE', 6);
      spawnBurstGrid(nx, ny, '#22D3EE', 6);
    }

    // Muros de Laberinto 3D
    const hitMazeWall = s.walls.some(([wx, wy]) => wx === nx && wy === ny);
    if (hitMazeWall && s.invulnTimer <= 0) {
      if (s.shieldCount > 0) {
        s.shieldCount -= 1;
        s.invulnTimer = 1.4;
        soundEngine.play('emp');
        triggerHaptic('medium');
        spawnBurstGrid(nx, ny, '#38BDF8', 12);
        spawnPopupGrid(nx, ny, '¡ESCUDO SALVÓ!', '#38BDF8', 11);
      } else {
        handleCrash('Chocaste contra un bloque del laberinto');
        return;
      }
    }

    // Auto-choque con tu cuerpo (permitiendo mover la punta de la cola si no crece este tick)
    const bodyCheckEnd = s.pendingGrow > 0 ? s.snake.length : s.snake.length - 1;
    let hitSelf = false;
    for (let i = 0; i < bodyCheckEnd; i++) {
      if (s.snake[i].x === nx && s.snake[i].y === ny) {
        hitSelf = true;
        break;
      }
    }
    if (hitSelf && s.invulnTimer <= 0) {
      if (s.shieldCount > 0) {
        s.shieldCount -= 1;
        s.invulnTimer = 1.4;
        soundEngine.play('emp');
        triggerHaptic('medium');
        spawnPopupGrid(nx, ny, '¡ESCUDO SALVÓ!', '#38BDF8', 11);
      } else {
        handleCrash('Te mordiste la propia cola');
        return;
      }
    }

    // Mover segmentos (guardando posición previa px, py para interpolación 60fps!)
    const prevTail = s.snake[s.snake.length - 1];
    const oldPositions = s.snake.map((seg) => ({ x: seg.x, y: seg.y }));

    s.snake[0].px = s.snake[0].x;
    s.snake[0].py = s.snake[0].y;
    s.snake[0].x = nx;
    s.snake[0].y = ny;

    for (let i = 1; i < s.snake.length; i++) {
      s.snake[i].px = s.snake[i].x;
      s.snake[i].py = s.snake[i].y;
      s.snake[i].x = oldPositions[i - 1].x;
      s.snake[i].y = oldPositions[i - 1].y;
    }

    if (s.pendingGrow > 0) {
      s.pendingGrow -= 1;
      s.snake.push({
        x: prevTail.x,
        y: prevTail.y,
        px: prevTail.x,
        py: prevTail.y,
      });
      s.maxLen = Math.max(s.maxLen, s.snake.length);
    }

    // Lengua alerta cerca de comida + Imán automático
    s.nearFood = s.foods.some((f) => Math.abs(f.x - nx) + Math.abs(f.y - ny) <= 2);
    for (let fi = s.foods.length - 1; fi >= 0; fi--) {
      const f = s.foods[fi];
      const dist = Math.abs(f.x - nx) + Math.abs(f.y - ny);
      if (dist === 0 || (s.magnetTimer > 0 && dist <= 2 && f.kind === 'apple')) {
        eatItemAt(nx, ny, fi);
        if (mode !== 'play') return;
      }
    }

    updateHudDom();
  }

  function handleCrash(reasonText) {
    stopLoop();
    soundEngine.play('crash');
    triggerHaptic('heavy');
    s.reason = reasonText;

    if (revivesUsed < 2 && s.applesEaten >= 1) {
      mode = 'crash_offer';
      render();
    } else {
      finishGame(false, reasonText);
    }
  }

  function stepFrame(dt) {
    if (!s || mode !== 'play') return;
    globalTime += dt;

    if (s.slowTimer > 0) s.slowTimer = Math.max(0, s.slowTimer - dt);
    if (s.magnetTimer > 0) s.magnetTimer = Math.max(0, s.magnetTimer - dt);
    if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);

    // Expiración de bonus y power-ups
    for (let fi = s.foods.length - 1; fi >= 0; fi--) {
      const f = s.foods[fi];
      if (f.ttl !== undefined) {
        f.ttl -= dt;
        if (f.ttl <= 0) s.foods.splice(fi, 1);
      }
    }

    // Partículas
    for (let pi = s.particles.length - 1; pi >= 0; pi--) {
      const pt = s.particles[pi];
      pt.x += (pt.vx || 0) * dt;
      pt.y += (pt.vy || 0) * dt;
      pt.life -= dt;
      if (pt.life <= 0) s.particles.splice(pi, 1);
    }

    const stepMs = getCurrentStepMs();
    s.stepAccumMs += dt * 1000;
    while (s.stepAccumMs >= stepMs && mode === 'play') {
      s.stepAccumMs -= stepMs;
      stepGridTick();
    }
  }

  function drawFrame() {
    const canvas = container.querySelector('#snake-canvas');
    if (!canvas || !s) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const tw = ARENA_W * dpr;
    const th = ARENA_H * dpr;
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
    const c = canvas.getContext('2d');
    c.save();
    c.scale(dpr, dpr);
    const stepMs = getCurrentStepMs();
    const interp = Math.max(0, Math.min(1, s.stepAccumMs / stepMs));
    renderSnakeScene(c, s, s.skin, interp, globalTime);
    c.restore();
  }

  function updateHudDom() {
    if (!s) return;
    const lenEl = container.querySelector('#sn-hud-len');
    const scoreEl = container.querySelector('#sn-hud-score');
    const statusEl = container.querySelector('#sn-hud-status');
    const shieldBtn = container.querySelector('#sn-buy-shield-btn');
    if (lenEl) lenEl.textContent = `Largo ${s.snake.length}`;
    if (scoreEl) scoreEl.textContent = formatNum(s.score);
    if (statusEl) {
      const tags = [];
      if (s.shieldCount > 0) tags.push(`💎×${s.shieldCount}`);
      if (s.slowTimer > 0) tags.push(`❄️${Math.ceil(s.slowTimer)}s`);
      if (s.magnetTimer > 0) tags.push(`⚡${Math.ceil(s.magnetTimer)}s`);
      if (s.gameModeId === 'campaign') tags.push(`Lab ${s.campaignIdx + 1}/5`);
      statusEl.textContent = tags.length > 0 ? tags.join(' ') : s.modeName;
    }
    if (shieldBtn && ctx.state.profile?.isPro) {
      shieldBtn.textContent = '⭐ +Escudo PRO Gratis';
    }
  }

  function startLoop() {
    stopLoop();
    lastTs = performance.now();
    const tick = (now) => {
      if (unmounted || mode !== 'play') return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      stepFrame(dt);
      if (mode === 'play') drawFrame();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  async function finishGame(victory, reasonText = '') {
    stopLoop();
    s.victory = Boolean(victory);
    s.reason = reasonText || s.reason;
    mode = 'gameover';

    if (victory) {
      soundEngine.play('finish');
      launchConfetti({ count: 70 });
    }
    render();

    const pName = ctx.getPlayerName ? ctx.getPlayerName() : 'Jugador';
    try {
      const res = await api.submitArcadeRun('snake', {
        score: s.score,
        waveOrLevel: s.maxLen,
        detail: `${s.modeName} · Largo ${s.maxLen}`,
        skinId: s.skin.id,
        playerName: pName,
        chatInstance: ctx.state.tgCtx?.chatInstance,
      });
      lastRunResult = res;
      leaderboard = res.leaderboard || leaderboard;
      groupLeaderboard = res.groupLeaderboard || groupLeaderboard;
      hasGroup = Boolean(res.hasGroup);
      ctx.updateProfile(res.profile);
      render();
    } catch {}
  }

  async function refreshLeaderboard() {
    try {
      const res = await api.getArcadeToday('snake', ctx.state.tgCtx?.chatInstance);
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup);
      if (res.profile) ctx.updateProfile(res.profile);
      if (mode === 'menu' || mode === 'gameover') render();
    } catch {}
  }

  async function pickOrUnlockSkin(skin) {
    soundEngine.play('click');
    triggerHaptic('selection');
    if (!isSkinUnlocked(skin)) {
      const coins = ctx.state.profile?.coins ?? 0;
      if (coins < skin.priceCoins) {
        showQuickCoinsPrompt(ctx, {
          itemName: skin.name,
          priceCoins: skin.priceCoins,
          onCoinsAdded: () => render(),
        });
        return;
      }
    }
    try {
      const res = await api.selectArcadeSkin('snake', skin.id);
      ctx.updateProfile(res.profile);
      ctx.showToast(res.message || `${skin.shortName} equipada`, '🐍');
      render();
    } catch (err) {
      ctx.showToast(err?.message || 'No se pudo equipar', '⚠️');
    }
  }

  function renderLeaderboardSection() {
    const rows = lbScope === 'group' ? groupLeaderboard : leaderboard;
    return `
      <div class="glass-card rounded-2xl p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-display text-xs font-extrabold text-white">🏆 Top Viboritas Hoy</h3>
          ${renderLeaderboardScopeToggleHtml(lbScope)}
        </div>
        ${
          lbScope === 'group' && !hasGroup
            ? `<p class="text-[11px] text-slate-400 py-1.5">Abrí Viper Neo 2.5D desde un grupo para ver su ranking privado.</p>`
            : rows.length === 0
              ? `<p class="text-[11px] text-slate-400 py-1.5">Sin marcas cargadas hoy. ¡Marcá el primer récord!</p>`
              : `<div class="space-y-1.5">
                  ${rows
                    .slice(0, 6)
                    .map(
                      (r, idx) => `
                    <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/8 text-[11px]">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-4 text-center font-black ${idx === 0 ? 'text-emerald-300' : 'text-slate-400'}">#${idx + 1}</span>
                        <span class="font-bold text-white truncate">${escapeHTML(r.player_name)}</span>
                        <span class="text-[9px] text-slate-400 truncate hidden xs:inline">${escapeHTML(r.detail || '')}</span>
                      </div>
                      <span class="font-black text-emerald-300 shrink-0">${formatNum(r.score)}</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
        }
      </div>
    `;
  }

  function renderMenu() {
    const p = ctx.state.profile || {};
    const eq = getSnakeSkin(selectedSkinId());

    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        <div class="glass-snake rounded-2xl p-4 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-[10px] font-black uppercase tracking-wider">
                🐍 Clásico Celular · 2.5D PRO
              </span>
              <h2 class="font-display text-xl font-black text-white mt-1 leading-tight">
                Viper Neo 2.5D
              </h2>
              <p class="text-[11px] text-slate-300 mt-0.5 leading-snug">
                La viborita clásica completa: paredes, sin bordes, 5 laberintos 3D y fruta bonus.
              </p>
            </div>
            <div class="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-right shrink-0">
              <p class="text-[9px] font-bold text-slate-400 uppercase">Skin</p>
              <p class="text-[11px] font-extrabold text-emerald-300">${escapeHTML(eq.shortName)}</p>
            </div>
          </div>

          <!-- Selector de 3 Modos Clásicos -->
          <div class="grid grid-cols-3 gap-1.5">
            ${SNAKE_MODES.map((m) => {
              const active = selectedGameMode === m.id;
              return `
                <button type="button" data-pick-mode="${m.id}"
                  class="p-2 rounded-xl border text-center transition active:scale-95 ${
                    active
                      ? 'bg-emerald-500/25 border-emerald-400 text-white shadow'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }">
                  <div class="text-base leading-none">${m.icon}</div>
                  <div class="text-[10px] font-black mt-1">${escapeHTML(m.shortName)}</div>
                </button>
              `;
            }).join('')}
          </div>
          <p class="text-[10px] text-emerald-200/90 text-center leading-snug px-1">
            ${escapeHTML((SNAKE_MODES.find((m) => m.id === selectedGameMode) || SNAKE_MODES[0]).desc)}
          </p>

          <button id="sn-start-btn" type="button"
            class="btn-hero-snake w-full py-3 px-4 rounded-xl text-slate-950 font-display font-black text-sm tracking-wide shadow-lg active:scale-[0.98] transition">
            ▶ JUGAR AHORA
          </button>
        </div>

        <!-- 5 Skins 3D -->
        <div class="glass-card rounded-2xl p-3.5 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-display text-xs font-extrabold text-white">🎨 Skins 3D & Estilo Nokia</h3>
            <span class="text-[10px] font-bold text-amber-300">${formatNum(p.coins ?? 0)} ⚡</span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            ${SNAKE_SKINS_LIST.map((sk) => {
              const unlocked = isSkinUnlocked(sk);
              const isEq = sk.id === eq.id;
              const label = isEq ? '✓ Equipada' : unlocked ? 'Elegir' : `🔒 ${sk.priceCoins} ⚡`;
              return `
                <button type="button" data-pick-skin="${sk.id}"
                  class="text-left p-2.5 rounded-xl border transition active:scale-[0.97] ${
                    isEq
                      ? 'bg-emerald-500/15 border-emerald-400/70'
                      : 'bg-white/5 border-white/10 hover:bg-white/10'
                  }">
                  <div class="flex items-center justify-between gap-1">
                    <span class="text-xs font-extrabold text-white">${escapeHTML(sk.shortName)}</span>
                    <span class="w-3 h-3 rounded-full shrink-0 border border-white/30" style="background:${sk.bodyA}"></span>
                  </div>
                  <p class="text-[10px] text-slate-400 mt-0.5">${escapeHTML(sk.tag)}</p>
                  <span class="mt-1.5 inline-block px-2 py-0.5 rounded-md text-[10px] font-black ${
                    isEq
                      ? 'bg-emerald-400 text-slate-950'
                      : unlocked
                        ? 'bg-white/10 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-200'
                  }">${label}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${
          !p.isPro
            ? renderProBannerHtml({
                headline: 'Nokia 3310 Gold + Dragón Prisma · PRO',
                perk: 'Todas las víboras 3D, revivir gratis y cero anuncios en las 17 apps.',
              })
            : ''
        }

        ${renderLeaderboardSection()}
      </div>
    `;

    bindShopTriggers(container, ctx);
    container.querySelector('#sn-start-btn').addEventListener('click', () => startRun(selectedGameMode));
    container.querySelectorAll('[data-pick-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        selectedGameMode = btn.dataset.pickMode;
        render();
      });
    });
    container.querySelectorAll('[data-pick-skin]').forEach((btn) => {
      btn.addEventListener('click', () => pickOrUnlockSkin(getSnakeSkin(btn.dataset.pickSkin)));
    });
    container.querySelectorAll('[data-lb-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbScope = btn.dataset.lbScope;
        render();
      });
    });
  }

  function renderPlayScreen() {
    if (!s) return;
    container.innerHTML = `
      <div class="game-shell-playing flex-1 flex flex-col justify-between gap-2 select-none">
        <!-- HUD Superior -->
        <div class="glass-card rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px] shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <span id="sn-hud-len" class="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-black">Largo ${s.snake.length}</span>
            <span id="sn-hud-status" class="text-[10px] font-bold text-slate-300 truncate">${escapeHTML(s.modeName)}</span>
          </div>
          <span id="sn-hud-score" class="font-display text-sm font-black text-white shrink-0">${formatNum(s.score)}</span>
        </div>

        <!-- Tablero 2.5D Ampliado -->
        <div class="flex-1 flex items-center justify-center min-h-0">
          <div class="w-full relative rounded-2xl overflow-hidden border border-emerald-400/25 bg-[#04120F] shadow-2xl">
            <canvas id="snake-canvas" class="w-full aspect-[36/43] block touch-none"></canvas>
          </div>
        </div>

        <!-- Zona Pulgar Anclada Abajo (Cruceta + Turbo + Barra) -->
        <div class="game-controls-dock space-y-2.5 pt-1">
          <div class="flex items-center justify-between gap-3 px-0.5">
            <div class="grid grid-cols-3 gap-1.5 w-[188px] shrink-0">
              <div></div>
              <button data-dir="0,-1" type="button" class="h-[52px] rounded-xl bg-white/10 border border-white/15 text-white font-black text-lg active:bg-emerald-500/40 touch-none">▲</button>
              <div></div>
              <button data-dir="-1,0" type="button" class="h-[52px] rounded-xl bg-white/10 border border-white/15 text-white font-black text-lg active:bg-emerald-500/40 touch-none">◀</button>
              <button data-dir="0,1" type="button" class="h-[52px] rounded-xl bg-white/10 border border-white/15 text-white font-black text-lg active:bg-emerald-500/40 touch-none">▼</button>
              <button data-dir="1,0" type="button" class="h-[52px] rounded-xl bg-white/10 border border-white/15 text-white font-black text-lg active:bg-emerald-500/40 touch-none">▶</button>
            </div>

            <div class="flex-1 flex flex-col gap-1.5">
              <button id="sn-turbo-btn" type="button"
                class="h-[66px] rounded-2xl bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition touch-none">
                🚀 TURBO (×1.5 PTS)
              </button>
              <p class="text-[9px] text-center text-slate-400 font-semibold">Deslizá en el tablero o usá la cruceta</p>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2">
            <button id="sn-pause-btn" type="button"
              class="px-3.5 py-2 rounded-xl glass-subtle text-[11px] font-extrabold text-slate-200">
              ⏸ Pausa
            </button>
            <button id="sn-buy-shield-btn" type="button"
              class="flex-1 py-2 px-2.5 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-200 text-[10px] font-black truncate active:scale-95 transition">
              🎬 +1 Escudo 💎 Gratis
            </button>
            <button id="sn-exit-btn" type="button"
              class="px-3.5 py-2 rounded-xl glass-subtle text-[11px] font-extrabold text-slate-400">
              Salir
            </button>
          </div>
        </div>
      </div>
    `;

    bindControls();
    drawFrame();
  }

  function bindControls() {
    container.querySelectorAll('[data-dir]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const [x, y] = btn.dataset.dir.split(',').map(Number);
        enqueueTurn(x, y);
      });
    });

    const turboBtn = container.querySelector('#sn-turbo-btn');
    turboBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (s) s.turboActive = true;
    });
    const stopTurbo = () => {
      if (s) s.turboActive = false;
    };
    turboBtn.addEventListener('pointerup', stopTurbo);
    turboBtn.addEventListener('pointercancel', stopTurbo);
    turboBtn.addEventListener('pointerleave', stopTurbo);

    // Swipe directo sobre el tablero 2.5D
    const canvas = container.querySelector('#snake-canvas');
    let swX = 0;
    let swY = 0;
    let swActive = false;
    canvas.addEventListener('pointerdown', (e) => {
      swActive = true;
      swX = e.clientX;
      swY = e.clientY;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!swActive) return;
      const dx = e.clientX - swX;
      const dy = e.clientY - swY;
      if (Math.hypot(dx, dy) >= 22) {
        if (Math.abs(dx) > Math.abs(dy)) enqueueTurn(dx > 0 ? 1 : -1, 0);
        else enqueueTurn(0, dy > 0 ? 1 : -1);
        swX = e.clientX;
        swY = e.clientY;
      }
    });
    const endSwipe = () => {
      swActive = false;
    };
    canvas.addEventListener('pointerup', endSwipe);
    canvas.addEventListener('pointercancel', endSwipe);

    container.querySelector('#sn-pause-btn').addEventListener('click', () => {
      soundEngine.play('click');
      stopLoop();
      mode = 'pause';
      render();
    });
    container.querySelector('#sn-exit-btn').addEventListener('click', () => {
      soundEngine.play('click');
      stopLoop();
      mode = 'menu';
      render();
    });
    container.querySelector('#sn-buy-shield-btn').addEventListener('click', async () => {
      if (!s) return;
      soundEngine.play('click');
      stopLoop();
      try {
        if (!ctx.state.profile?.isPro) {
          await ctx.watchRewardedAd('revive');
        }
        s.shieldCount += 1;
        updateHudDom();
        spawnPopupGrid(s.snake[0].x, s.snake[0].y, '+1 ESCUDO 💎', '#38BDF8', 11);
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
      if (!unmounted && s) {
        mode = 'play';
        startLoop();
      }
    });
  }

  function renderPause() {
    container.innerHTML = `
      <div class="screen-enter flex-1 flex flex-col justify-center py-6">
        <div class="glass-snake rounded-3xl p-5 text-center space-y-4">
          <div class="text-3xl">⏸️</div>
          <div>
            <h3 class="font-display text-lg font-black text-white">Viborita en Pausa</h3>
            <p class="text-xs text-slate-300 mt-1">
              Largo: <strong class="text-emerald-300">${s?.snake.length || 4}</strong> · Puntos: <strong class="text-amber-300">${formatNum(s?.score || 0)}</strong>
            </p>
          </div>
          <div class="space-y-2">
            <button id="sn-resume-btn" type="button"
              class="btn-hero-snake w-full py-3 rounded-xl text-slate-950 font-display font-black text-xs">
              ▶ CONTINUAR PARTIDA
            </button>
            <button id="sn-quit-btn" type="button"
              class="w-full py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-300">
              Volver al Menú
            </button>
          </div>
        </div>
      </div>
    `;
    container.querySelector('#sn-resume-btn').addEventListener('click', () => {
      soundEngine.play('click');
      mode = 'play';
      render();
      startLoop();
    });
    container.querySelector('#sn-quit-btn').addEventListener('click', () => {
      soundEngine.play('click');
      mode = 'menu';
      render();
    });
  }

  function renderCrashOffer() {
    container.innerHTML = `
      <div class="screen-enter flex-1 flex flex-col justify-center py-4">
        <div class="glass-snake rounded-3xl p-5 text-center space-y-4 border border-emerald-400/50">
          <div class="text-4xl">💥🐍</div>
          <div>
            <p class="text-[10px] font-black uppercase tracking-wider text-rose-300">${escapeHTML(s?.reason || 'Choque fatal')}</p>
            <h3 class="font-display text-lg font-black text-white mt-0.5">¡Salvemos tu Récord!</h3>
            <p class="text-xs text-slate-300 mt-1">
              Ya tenés largo <strong>${s?.snake.length || 4}</strong> y <strong>${formatNum(s?.score || 0)} pts</strong>. Reviví limpio con <strong>Escudo 💎 + Freno</strong>.
            </p>
          </div>
          <div class="space-y-2">
            <button id="sn-revive-btn" type="button"
              class="btn-hero-snake w-full py-3.5 px-4 rounded-xl text-slate-950 font-display font-black text-xs shadow-xl active:scale-95 transition">
              ${ctx.state.profile?.isPro ? '⭐ REVIVIR PRO (GRATIS)' : '🎬 REVIVIR CON ESCUDO (15s)'}
            </button>
            <button id="sn-end-btn" type="button"
              class="w-full py-2.5 rounded-xl glass-subtle text-[11px] font-bold text-slate-300">
              Terminar Partida
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#sn-revive-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) {
          await ctx.watchRewardedAd('revive');
        }
        revivesUsed += 1;
        // Recoloca suavemente manteniendo el largo alcanzado o recorta exceso en caso extremo
        s.invulnTimer = 2.6;
        s.shieldCount = Math.max(1, s.shieldCount);
        s.slowTimer = Math.max(4, s.slowTimer);
        if (s.wallsKill) {
          const keepLen = Math.min(s.snake.length, 6);
          const headX = Math.max(3, Math.min(GRID_COLS - 4, 6));
          s.snake = Array.from({ length: keepLen }, (_, idx) => ({
            x: Math.max(1, headX - idx),
            y: 8,
            px: Math.max(1, headX - idx),
            py: 8,
          }));
          s.dir = { x: 1, y: 0 };
          s.turnQueue = [];
        }
        mode = 'play';
        render();
        startLoop();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });
    container.querySelector('#sn-end-btn').addEventListener('click', () => finishGame(false, s?.reason));
  }

  function renderGameOver() {
    const coinsAward = lastRunResult?.coinsAward || (s?.score > 0 ? Math.max(15, Math.min(95, Math.round(s.score / 140))) : 0);
    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        <div class="glass-snake rounded-2xl p-4 text-center space-y-2">
          <div class="text-3xl">${s?.victory ? '🏆🐍' : '🐍💫'}</div>
          <p class="text-[10px] font-black uppercase tracking-wider text-emerald-300">${escapeHTML(s?.modeName || 'Clásico')}</p>
          <h2 class="font-display text-xl font-black text-white">
            ${s?.victory ? '¡Victoria Total!' : 'Fin de Partida'}
          </h2>
          <p class="text-[11px] text-slate-300">${escapeHTML(s?.reason || '')}</p>

          <div class="grid grid-cols-3 gap-2 pt-2">
            <div class="p-2 rounded-xl bg-black/35 border border-white/10">
              <p class="text-[9px] font-bold text-slate-400 uppercase">Puntaje</p>
              <p class="font-display text-sm font-black text-amber-300">${formatNum(s?.score || 0)}</p>
            </div>
            <div class="p-2 rounded-xl bg-black/35 border border-white/10">
              <p class="text-[9px] font-bold text-slate-400 uppercase">Largo Máx</p>
              <p class="font-display text-sm font-black text-emerald-300">${s?.maxLen || 4}</p>
            </div>
            <div class="p-2 rounded-xl bg-black/35 border border-white/10">
              <p class="text-[9px] font-bold text-slate-400 uppercase">Manzanas</p>
              <p class="font-display text-sm font-black text-rose-300">${s?.applesEaten || 0}</p>
            </div>
          </div>
        </div>

        ${
          coinsAward > 0
            ? `<div class="glass-card rounded-2xl p-3 flex items-center justify-between">
                <span class="text-xs font-bold text-slate-200">Recompensa acreditada</span>
                <span class="font-display text-sm font-black text-amber-300">+${coinsAward} ⚡ F3nix Coins</span>
              </div>`
            : ''
        }

        <button id="sn-double-btn" type="button"
          class="hidden w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
        </button>

        <div class="grid grid-cols-2 gap-2">
          <button id="sn-retry-btn" type="button"
            class="btn-hero-snake py-3 px-3 rounded-xl text-slate-950 font-display font-black text-xs active:scale-95 transition">
            ↻ JUGAR OTRA VEZ
          </button>
          <button id="sn-share-btn" type="button"
            class="py-3 px-3 rounded-xl bg-sky-500/20 border border-sky-400/50 text-sky-200 font-display font-black text-xs active:scale-95 transition">
            📣 RETAR AL GRUPO
          </button>
        </div>

        <button id="sn-menu-btn" type="button"
          class="w-full py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-300">
          🎨 Cambiar Modo / Skin
        </button>

        ${renderLeaderboardSection()}
      </div>
    `;

    if (coinsAward > 0) {
      attachDoubleRewardButton(container.querySelector('#sn-double-btn'), ctx, {
        baseCoins: coinsAward,
      });
    }
    container.querySelector('#sn-retry-btn').addEventListener('click', () => startRun(selectedGameMode));
    container.querySelector('#sn-menu-btn').addEventListener('click', () => {
      mode = 'menu';
      render();
    });
    container.querySelector('#sn-share-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      const shareUrl = buildAppShareUrl({
        startParam: 'snake',
        botUsername: ctx.state.config?.botUsername,
        appShortName: ctx.state.config?.appShortName,
        fallbackQuery: { app: 'snake' },
      });
      const text = `🐍 Metí ${formatNum(s?.score || 0)} pts (Largo ${s?.maxLen || 4}) en Viper Neo 2.5D (${s?.modeName}). ¿Quién supera mi viborita en el grupo? 👇`;
      await copyToClipboard(`${text}\n${shareUrl}`);
      shareViaTelegram({ shareUrl, text });
      ctx.showToast('¡Reto copiado para Telegram!', '📣');
    });
    container.querySelectorAll('[data-lb-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbScope = btn.dataset.lbScope;
        render();
      });
    });
  }

  function render() {
    if (unmounted) return;
    if (mode === 'play') renderPlayScreen();
    else if (mode === 'pause') renderPause();
    else if (mode === 'crash_offer') renderCrashOffer();
    else if (mode === 'gameover') renderGameOver();
    else renderMenu();
  }

  function onKeyDown(e) {
    if (mode !== 'play') return;
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') {
      e.preventDefault();
      enqueueTurn(0, -1);
    } else if (k === 'arrowdown' || k === 's') {
      e.preventDefault();
      enqueueTurn(0, 1);
    } else if (k === 'arrowleft' || k === 'a') {
      e.preventDefault();
      enqueueTurn(-1, 0);
    } else if (k === 'arrowright' || k === 'd') {
      e.preventDefault();
      enqueueTurn(1, 0);
    } else if (k === ' ' || k === 'shift') {
      e.preventDefault();
      if (s) s.turboActive = true;
    } else if (k === 'p') {
      stopLoop();
      mode = 'pause';
      render();
    }
  }

  function onKeyUp(e) {
    const k = e.key.toLowerCase();
    if ((k === ' ' || k === 'shift') && s) s.turboActive = false;
  }

  function onVisibilityChange() {
    if (document.hidden && mode === 'play') {
      stopLoop();
      mode = 'pause';
      render();
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('visibilitychange', onVisibilityChange);

  render();
  refreshLeaderboard();

  return {
    onProfileUpdated() {
      if (mode === 'menu' || mode === 'gameover') render();
    },
    unmount() {
      unmounted = true;
      stopLoop();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    },
  };
}
