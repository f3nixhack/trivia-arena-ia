/**
 * App #18 de F3nix Hub: 💎 F3NIX BLAST 2.5D — Forja de Cristales (Estilo Block Blast! 2.5D).
 * - Tablero 8×8 biselado 2.5D con sombra fantasma, previsualización de líneas a explotar y drag con offset anti-pulgar.
 * - 2 Modos: ♾️ Clásico Infinito y ❄️ Aventura (liberar gemas atrapadas por niveles).
 * - Monetización: 4 Temas 3D (Coins/PRO), 🎬 Cambiar 3 Piezas, 🎬 Bomba 3×3 / Revivir, 🎬 x2 Coins y Ranking Global | Grupo.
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
const H = 492;
const GRID_N = 8;
const CELL = 41;
const BOARD_PX = GRID_N * CELL; // 328
const BOARD_X = (W - BOARD_PX) / 2; // 16
const BOARD_Y = 14;
const TRAY_Y = BOARD_Y + BOARD_PX + 20; // 362

const THEMES = [
  { id: 'crystal', name: 'Cristal Neón', short: 'Cristal', tag: 'Gratis', priceCoins: 0, proFree: true, bg: '#081022', cellBg: '#0F1B33', border: '#38BDF8' },
  { id: 'obsidian', name: 'Obsidiana Oro', short: 'Obsidiana', tag: '200 ⚡', priceCoins: 200, proFree: true, bg: '#151008', cellBg: '#231A0D', border: '#FACC15' },
  { id: 'jade', name: 'Jade Imperial', short: 'Jade 3D', tag: '350 ⚡', priceCoins: 350, proFree: true, bg: '#061914', cellBg: '#0D2921', border: '#34D399' },
  { id: 'solar_pro', name: 'Forja Fénix', short: 'Fénix PRO', tag: '600 ⚡ · PRO', priceCoins: 600, proFree: true, bg: '#1A0A14', cellBg: '#2A1221', border: '#F97316' },
];

const BLOCK_COLORS = [
  { main: '#38BDF8', hi: '#BAE6FD', side: '#0284C7' },
  { main: '#FACC15', hi: '#FEF08A', side: '#B45309' },
  { main: '#EC4899', hi: '#FBCFE8', side: '#BE185D' },
  { main: '#34D399', hi: '#A7F3D0', side: '#047857' },
  { main: '#A855F7', hi: '#E9D5FF', side: '#7E22CE' },
  { main: '#FB923C', hi: '#FED7AA', side: '#C2410C' },
];

const SHAPES = [
  [[1]],
  [[1, 1]],
  [[1], [1]],
  [[1, 1, 1]],
  [[1], [1], [1]],
  [[1, 1, 1, 1]],
  [[1], [1], [1], [1]],
  [[1, 1], [1, 1]],
  [[1, 1, 1], [1, 1, 1], [1, 1, 1]],
  [[1, 1, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 1, 1]],
  [[1, 0], [1, 1]],
  [[0, 1], [1, 1]],
  [[1, 1], [1, 0]],
  [[1, 1], [0, 1]],
  [[1, 0, 0], [1, 1, 1]],
  [[0, 0, 1], [1, 1, 1]],
  [[1, 1, 0], [0, 1, 1]],
  [[0, 1, 1], [1, 1, 0]],
  [[1, 1, 1], [1, 1, 1]],
  [[1, 1], [1, 1], [1, 1]],
];

export function mountBlastApp(container, ctx) {
  let mode = 'menu'; // menu | play | gameover
  let gameVariant = 'classic'; // classic | adventure
  let lbScope = 'global';
  let leaderboard = [];
  let groupLeaderboard = [];
  let hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
  let unmounted = false;
  let rafId = null;
  let lastTs = 0;
  let lastRunResult = null;
  let revivesUsed = 0;

  let b = null;

  function activeTheme() {
    const id = ctx.state.profile?.blastSkin || 'crystal';
    return THEMES.find((t) => t.id === id) || THEMES[0];
  }

  function isThemeUnlocked(t) {
    const p = ctx.state.profile || {};
    if (t.priceCoins === 0 || (p.isPro && t.proFree)) return true;
    return Array.isArray(p.blastUnlocked) && p.blastUnlocked.includes(t.id);
  }

  function makePiece(friendly = false) {
    const pool = friendly ? SHAPES.slice(0, 14) : SHAPES;
    const mat = pool[Math.floor(Math.random() * pool.length)];
    const pal = BLOCK_COLORS[Math.floor(Math.random() * BLOCK_COLORS.length)];
    return { mat, pal, used: false, rows: mat.length, cols: mat[0].length };
  }

  function dealTray(friendly = false) {
    b.tray = [makePiece(friendly), makePiece(friendly), makePiece(false)];
  }

  function seedAdventureLevel(lvl) {
    b.board = Array.from({ length: GRID_N }, () => Array(GRID_N).fill(null));
    const gemsCount = Math.min(12, 4 + lvl * 2);
    let placed = 0;
    let guard = 0;
    while (placed < gemsCount && guard < 120) {
      guard += 1;
      const r = 1 + Math.floor(Math.random() * (GRID_N - 2));
      const c = 1 + Math.floor(Math.random() * (GRID_N - 2));
      if (!b.board[r][c]) {
        const pal = BLOCK_COLORS[(r + c + lvl) % BLOCK_COLORS.length];
        b.board[r][c] = { pal, gem: true };
        placed += 1;
      }
    }
    b.gemsLeft = placed;
  }

  function startRun(variant = gameVariant) {
    gameVariant = variant;
    soundEngine.unlock();
    soundEngine.play('go');
    triggerHaptic('medium');

    b = {
      variant,
      level: 1,
      score: 0,
      combo: 0,
      bestCombo: 0,
      linesCleared: 0,
      gemsLeft: 0,
      board: Array.from({ length: GRID_N }, () => Array(GRID_N).fill(null)),
      tray: [],
      drag: null, // { idx, x, y, hoverR, hoverC, valid }
      particles: [],
      floats: [],
      shake: 0,
    };
    revivesUsed = 0;
    lastRunResult = null;
    if (variant === 'adventure') seedAdventureLevel(1);
    dealTray(true);
    mode = 'play';
    render();
    startLoop();
  }

  function canPlace(mat, row, col) {
    for (let r = 0; r < mat.length; r += 1) {
      for (let c = 0; c < mat[r].length; c += 1) {
        if (!mat[r][c]) continue;
        const nr = row + r;
        const nc = col + c;
        if (nr < 0 || nr >= GRID_N || nc < 0 || nc >= GRID_N) return false;
        if (b.board[nr][nc]) return false;
      }
    }
    return true;
  }

  function hasAnyMove() {
    for (const p of b.tray) {
      if (p.used) continue;
      for (let r = 0; r < GRID_N; r += 1) {
        for (let c = 0; c < GRID_N; c += 1) {
          if (canPlace(p.mat, r, c)) return true;
        }
      }
    }
    return false;
  }

  function getPreviewClears(mat, row, col) {
    const rows = new Set();
    const cols = new Set();
    for (let r = 0; r < GRID_N; r += 1) {
      let full = true;
      for (let c = 0; c < GRID_N; c += 1) {
        const covered =
          b.board[r][c] ||
          (r >= row && r < row + mat.length && c >= col && c < col + mat[0].length && mat[r - row][c - col]);
        if (!covered) {
          full = false;
          break;
        }
      }
      if (full) rows.add(r);
    }
    for (let c = 0; c < GRID_N; c += 1) {
      let full = true;
      for (let r = 0; r < GRID_N; r += 1) {
        const covered =
          b.board[r][c] ||
          (r >= row && r < row + mat.length && c >= col && c < col + mat[0].length && mat[r - row][c - col]);
        if (!covered) {
          full = false;
          break;
        }
      }
      if (full) cols.add(c);
    }
    return { rows, cols };
  }

  function spawnBurst(px, py, color, count = 8) {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 130;
      b.particles.push({
        x: px,
        y: py,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 25,
        color,
        r: 2.5 + Math.random() * 3,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  }

  function spawnFloat(px, py, text, color = '#FACC15', size = 15) {
    b.floats.push({ x: px, y: py, text, color, size, life: 1.0, maxLife: 1.0 });
  }

  function placePiece(pieceIdx, row, col) {
    const p = b.tray[pieceIdx];
    if (!p || p.used || !canPlace(p.mat, row, col)) return false;

    let cellsAdded = 0;
    for (let r = 0; r < p.rows; r += 1) {
      for (let c = 0; c < p.cols; c += 1) {
        if (!p.mat[r][c]) continue;
        b.board[row + r][col + c] = { pal: p.pal, gem: false };
        cellsAdded += 1;
      }
    }
    p.used = true;
    b.score += cellsAdded * 10;
    soundEngine.play('card');
    triggerHaptic('light');

    // Revisar filas y columnas completas
    const fullRows = [];
    const fullCols = [];
    for (let r = 0; r < GRID_N; r += 1) {
      if (b.board[r].every(Boolean)) fullRows.push(r);
    }
    for (let c = 0; c < GRID_N; c += 1) {
      let ok = true;
      for (let r = 0; r < GRID_N; r += 1) if (!b.board[r][c]) ok = false;
      if (ok) fullCols.push(c);
    }

    const totalLines = fullRows.length + fullCols.length;
    if (totalLines > 0) {
      b.combo += 1;
      b.bestCombo = Math.max(b.bestCombo, b.combo);
      b.linesCleared += totalLines;
      b.shake = Math.min(0.45, 0.16 + totalLines * 0.08);
      soundEngine.play(totalLines >= 2 || b.combo >= 3 ? 'powerup' : 'coin');
      triggerHaptic(totalLines >= 2 ? 'heavy' : 'medium');

      const clearedKeys = new Set();
      fullRows.forEach((r) => {
        for (let c = 0; c < GRID_N; c += 1) clearedKeys.add(`${r},${c}`);
      });
      fullCols.forEach((c) => {
        for (let r = 0; r < GRID_N; r += 1) clearedKeys.add(`${r},${c}`);
      });

      clearedKeys.forEach((key) => {
        const [r, c] = key.split(',').map(Number);
        const cell = b.board[r][c];
        if (cell?.gem) b.gemsLeft = Math.max(0, b.gemsLeft - 1);
        spawnBurst(BOARD_X + c * CELL + CELL / 2, BOARD_Y + r * CELL + CELL / 2, cell?.pal?.main || '#38BDF8', 5);
        b.board[r][c] = null;
      });

      const lineBonus = totalLines * 120 * b.combo + (totalLines >= 2 ? 150 : 0);
      b.score += lineBonus;
      const label =
        b.combo >= 3
          ? `🔥 FÉNIX ×${b.combo}! +${lineBonus}`
          : totalLines >= 2
            ? `💎 ¡MULTILÍNEA ×${totalLines}! +${lineBonus}`
            : `+${lineBonus}`;
      spawnFloat(W / 2, BOARD_Y + BOARD_PX * 0.45, label, b.combo >= 3 ? '#FACC15' : '#38BDF8', 16);

      if (b.variant === 'adventure' && b.gemsLeft === 0) {
        b.level += 1;
        b.score += 500;
        soundEngine.play('finish');
        launchConfetti({ particleCount: 45 });
        spawnFloat(W / 2, BOARD_Y + BOARD_PX * 0.32, `🏆 ¡NIVEL ${b.level}! +500`, '#34D399', 18);
        seedAdventureLevel(b.level);
      }
    } else {
      b.combo = 0;
    }

    if (b.tray.every((tp) => tp.used)) {
      dealTray(false);
    }

    syncHud();
    if (!hasAnyMove()) {
      setTimeout(() => {
        if (!unmounted && mode === 'play' && !hasAnyMove()) {
          finishGame();
        }
      }, 360);
    }
    return true;
  }

  function clearCenterBomb3x3() {
    if (!b) return;
    soundEngine.play('explode');
    triggerHaptic('heavy');
    b.shake = 0.4;
    for (let r = 2; r <= 5; r += 1) {
      for (let c = 2; c <= 5; c += 1) {
        const cell = b.board[r][c];
        if (cell) {
          if (cell.gem) b.gemsLeft = Math.max(0, b.gemsLeft - 1);
          spawnBurst(BOARD_X + c * CELL + CELL / 2, BOARD_Y + r * CELL + CELL / 2, cell.pal.main, 6);
          b.board[r][c] = null;
        }
      }
    }
    dealTray(true);
    spawnFloat(W / 2, BOARD_Y + BOARD_PX * 0.45, '💣 ¡BOMBA 4×4!', '#F97316', 17);
    syncHud();
  }

  function drawBlock25D(c2d, x, y, size, pal, isGem = false, alpha = 1) {
    const pad = 2;
    const s = size - pad * 2;
    const bx = x + pad;
    const by = y + pad;
    c2d.save();
    c2d.globalAlpha = alpha;
    // Cara inferior 3D (extrusión)
    c2d.fillStyle = pal.side;
    c2d.beginPath();
    c2d.roundRect(bx, by + 3, s, s - 1, 6);
    c2d.fill();
    // Cara principal
    c2d.fillStyle = pal.main;
    c2d.beginPath();
    c2d.roundRect(bx, by, s, s - 3, 6);
    c2d.fill();
    // Brillo superior biselado cristal 2.5D
    c2d.fillStyle = pal.hi;
    c2d.globalAlpha = alpha * 0.55;
    c2d.beginPath();
    c2d.roundRect(bx + 3, by + 2.5, s - 6, Math.max(4, s * 0.28), 4);
    c2d.fill();
    c2d.globalAlpha = alpha;
    if (isGem) {
      c2d.font = `${Math.round(size * 0.52)}px sans-serif`;
      c2d.textAlign = 'center';
      c2d.textBaseline = 'middle';
      c2d.fillText('💎', x + size / 2, y + size / 2 - 1);
    }
    c2d.restore();
  }

  function renderCanvas(dt) {
    const canvas = container.querySelector('#bl-canvas');
    if (!canvas || !b) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    const c2d = canvas.getContext('2d');
    const th = activeTheme();

    c2d.save();
    c2d.scale(dpr, dpr);
    if (b.shake > 0) {
      b.shake = Math.max(0, b.shake - dt);
      c2d.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
    }

    // Fondo del lienzo
    c2d.fillStyle = th.bg;
    c2d.fillRect(0, 0, W, H);

    // Marco 2.5D del tablero 8×8
    c2d.fillStyle = '#040814';
    c2d.beginPath();
    c2d.roundRect(BOARD_X - 6, BOARD_Y - 4, BOARD_PX + 12, BOARD_PX + 14, 14);
    c2d.fill();
    c2d.strokeStyle = th.border + '66';
    c2d.lineWidth = 2;
    c2d.stroke();

    // Preview de líneas a completar mientras arrastra
    let previewClears = { rows: new Set(), cols: new Set() };
    if (b.drag?.valid) {
      const p = b.tray[b.drag.idx];
      previewClears = getPreviewClears(p.mat, b.drag.hoverR, b.drag.hoverC);
    }

    // Celdas 8×8
    for (let r = 0; r < GRID_N; r += 1) {
      for (let c = 0; c < GRID_N; c += 1) {
        const cx = BOARD_X + c * CELL;
        const cy = BOARD_Y + r * CELL;
        const willClear = previewClears.rows.has(r) || previewClears.cols.has(c);

        c2d.fillStyle = willClear ? 'rgba(250, 204, 21, 0.22)' : th.cellBg;
        c2d.beginPath();
        c2d.roundRect(cx + 2, cy + 2, CELL - 4, CELL - 4, 5);
        c2d.fill();

        const cell = b.board[r][c];
        if (cell) {
          drawBlock25D(c2d, cx, cy, CELL, willClear ? BLOCK_COLORS[1] : cell.pal, cell.gem, 1);
        }
      }
    }

    // Sombra fantasma en tablero cuando el drop es válido
    if (b.drag?.valid) {
      const p = b.tray[b.drag.idx];
      for (let r = 0; r < p.rows; r += 1) {
        for (let c = 0; c < p.cols; c += 1) {
          if (!p.mat[r][c]) continue;
          drawBlock25D(
            c2d,
            BOARD_X + (b.drag.hoverC + c) * CELL,
            BOARD_Y + (b.drag.hoverR + r) * CELL,
            CELL,
            p.pal,
            false,
            0.48
          );
        }
      }
    }

    // Bandeja inferior con las 3 piezas
    const slotW = W / 3;
    for (let i = 0; i < 3; i += 1) {
      const p = b.tray[i];
      const slotCx = slotW * i + slotW / 2;
      const slotCy = TRAY_Y + 58;

      c2d.fillStyle = 'rgba(255,255,255,0.035)';
      c2d.beginPath();
      c2d.roundRect(slotW * i + 7, TRAY_Y + 4, slotW - 14, 112, 14);
      c2d.fill();

      if (!p || p.used || b.drag?.idx === i) continue;
      const miniCell = Math.min(24, Math.floor(88 / Math.max(p.rows, p.cols)));
      const ox = slotCx - (p.cols * miniCell) / 2;
      const oy = slotCy - (p.rows * miniCell) / 2;
      for (let r = 0; r < p.rows; r += 1) {
        for (let c = 0; c < p.cols; c += 1) {
          if (!p.mat[r][c]) continue;
          drawBlock25D(c2d, ox + c * miniCell, oy + r * miniCell, miniCell, p.pal, false, 1);
        }
      }
    }

    // Pieza siendo arrastrada (elevada por encima del dedo!)
    if (b.drag) {
      const p = b.tray[b.drag.idx];
      const drawSize = CELL * 0.94;
      const ox = b.drag.x - (p.cols * drawSize) / 2;
      const oy = b.drag.y - (p.rows * drawSize) / 2;
      for (let r = 0; r < p.rows; r += 1) {
        for (let c = 0; c < p.cols; c += 1) {
          if (!p.mat[r][c]) continue;
          drawBlock25D(c2d, ox + c * drawSize, oy + r * drawSize, drawSize, p.pal, false, 0.95);
        }
      }
    }

    // Partículas y textos flotantes
    for (let i = b.particles.length - 1; i >= 0; i -= 1) {
      const pt = b.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 240 * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        b.particles.splice(i, 1);
        continue;
      }
      c2d.save();
      c2d.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      c2d.fillStyle = pt.color;
      c2d.beginPath();
      c2d.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      c2d.fill();
      c2d.restore();
    }

    for (let i = b.floats.length - 1; i >= 0; i -= 1) {
      const ft = b.floats[i];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        b.floats.splice(i, 1);
        continue;
      }
      c2d.save();
      c2d.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      c2d.font = `900 ${ft.size}px "Plus Jakarta Sans", Inter, sans-serif`;
      c2d.textAlign = 'center';
      c2d.strokeStyle = 'rgba(0,0,0,0.92)';
      c2d.lineWidth = 3.5;
      c2d.strokeText(ft.text, ft.x, ft.y);
      c2d.fillStyle = ft.color;
      c2d.fillText(ft.text, ft.x, ft.y);
      c2d.restore();
    }

    c2d.restore();
  }

  function startLoop() {
    stopLoop();
    lastTs = performance.now();
    const tick = (now) => {
      if (unmounted || mode !== 'play') return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      renderCanvas(dt);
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

  function syncHud() {
    if (!b) return;
    const sc = container.querySelector('#bl-hud-score');
    const st = container.querySelector('#bl-hud-sub');
    if (sc) sc.textContent = formatNum(b.score);
    if (st) {
      st.textContent =
        b.variant === 'adventure'
          ? `Nv.${b.level} · 💎 ${b.gemsLeft} restantes`
          : b.combo >= 2
            ? `🔥 Combo ×${b.combo} · ${b.linesCleared} líneas`
            : `${b.linesCleared} líneas rotas`;
    }
  }

  async function finishGame() {
    stopLoop();
    soundEngine.play('crash');
    triggerHaptic('error');
    mode = 'gameover';
    render();

    const pName = ctx.getPlayerName ? ctx.getPlayerName() : 'Jugador';
    try {
      const res = await api.submitArcadeRun('blast', {
        score: b.score,
        waveOrLevel: b.variant === 'adventure' ? b.level : Math.max(1, b.linesCleared),
        detail: b.variant === 'adventure' ? `Aventura Nv.${b.level}` : `${b.linesCleared} líneas · ×${Math.max(1, b.bestCombo)}`,
        skinId: activeTheme().id,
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
      const res = await api.getArcadeToday('blast', ctx.state.tgCtx?.chatInstance);
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup);
      if (res.profile) ctx.updateProfile(res.profile);
      if (mode === 'menu' || mode === 'gameover') render();
    } catch {}
  }

  async function pickTheme(th) {
    soundEngine.play('click');
    if (!isThemeUnlocked(th)) {
      if ((ctx.state.profile?.coins ?? 0) < th.priceCoins) {
        showQuickCoinsPrompt(ctx, {
          itemName: th.name,
          priceCoins: th.priceCoins,
          onCoinsAdded: () => render(),
        });
        return;
      }
    }
    try {
      const res = await api.selectArcadeSkin('blast', th.id);
      ctx.updateProfile(res.profile);
      ctx.showToast(res.message || `${th.short} equipado`, '💎');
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
          <h3 class="font-display text-xs font-extrabold text-white">🏆 Top F3nix Blast Hoy</h3>
          ${renderLeaderboardScopeToggleHtml(lbScope)}
        </div>
        ${
          lbScope === 'group' && !hasGroup
            ? `<p class="text-[11px] text-slate-400 py-1">Abrí F3nix Blast desde un grupo para competir con tus amigos.</p>`
            : rows.length === 0
              ? `<p class="text-[11px] text-slate-400 py-1">Todavía sin récords hoy. ¡Forjá el primer puntaje!</p>`
              : `<div class="space-y-1.5">
                  ${rows
                    .slice(0, 6)
                    .map(
                      (r, i) => `
                    <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/8 text-[11px]">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-4 text-center font-black ${i === 0 ? 'text-sky-300' : 'text-slate-400'}">#${i + 1}</span>
                        <span class="font-bold text-white truncate">${escapeHTML(r.player_name)}</span>
                      </div>
                      <span class="font-black text-sky-300 shrink-0">${formatNum(r.score)}</span>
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
    const eq = activeTheme();
    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        <div class="glass-blast rounded-2xl p-4 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-400/20 border border-sky-300/40 text-sky-200 text-[10px] font-black uppercase">
                💎 TOP #1 PUZZLE · 2.5D
              </span>
              <h2 class="font-display text-xl font-black text-white mt-1 leading-tight">F3nix Blast 2.5D</h2>
              <p class="text-[11px] text-slate-300 mt-0.5">Arrastrá cristales 2.5D, rompé filas en combo ×8 y limpiá la bóveda.</p>
            </div>
            <div class="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-right shrink-0">
              <p class="text-[9px] font-bold text-slate-400 uppercase">Tema</p>
              <p class="text-[11px] font-extrabold text-sky-300">${escapeHTML(eq.short)}</p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button type="button" data-bl-mode="classic"
              class="p-2.5 rounded-xl border text-left transition ${gameVariant === 'classic' ? 'bg-sky-500/25 border-sky-400 text-white' : 'bg-white/5 border-white/10 text-slate-300'}">
              <div class="text-xs font-black">♾️ Clásico Infinito</div>
              <div class="text-[10px] text-slate-300 mt-0.5">Récord libre + Combos</div>
            </button>
            <button type="button" data-bl-mode="adventure"
              class="p-2.5 rounded-xl border text-left transition ${gameVariant === 'adventure' ? 'bg-sky-500/25 border-sky-400 text-white' : 'bg-white/5 border-white/10 text-slate-300'}">
              <div class="text-xs font-black">❄️ Aventura Gemas</div>
              <div class="text-[10px] text-slate-300 mt-0.5">Rescatá 💎 por nivel</div>
            </button>
          </div>

          <button id="bl-start-btn" type="button"
            class="btn-hero-blast w-full py-3.5 px-4 rounded-xl text-slate-950 font-display font-black text-sm shadow-lg active:scale-[0.98] transition">
            ▶ JUGAR F3NIX BLAST
          </button>
        </div>

        <div class="glass-card rounded-2xl p-3.5 space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="font-display text-xs font-extrabold text-white">🎨 Temas de Bóveda 2.5D</h3>
            <span class="text-[10px] font-bold text-amber-300">${formatNum(p.coins ?? 0)} ⚡</span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            ${THEMES.map((th) => {
              const unl = isThemeUnlocked(th);
              const isEq = th.id === eq.id;
              return `
                <button type="button" data-bl-theme="${th.id}"
                  class="text-left p-2.5 rounded-xl border transition active:scale-95 ${isEq ? 'bg-sky-500/15 border-sky-400/70' : 'bg-white/5 border-white/10'}">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-extrabold text-white">${escapeHTML(th.short)}</span>
                    <span class="w-3 h-3 rounded-full" style="background:${th.border}"></span>
                  </div>
                  <span class="mt-1.5 inline-block px-2 py-0.5 rounded-md text-[10px] font-black ${
                    isEq ? 'bg-sky-400 text-slate-950' : unl ? 'bg-white/10 text-emerald-300' : 'bg-amber-500/15 text-amber-200'
                  }">${isEq ? '✓ Activo' : unl ? 'Elegir' : `🔒 ${th.priceCoins} ⚡`}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${
          !p.isPro
            ? renderProBannerHtml({
                headline: 'Forja Fénix PRO · Bombas Sin Anuncios',
                perk: 'Cambiá piezas y detoná Bombas 4×4 gratis sin anuncios en las 21 apps.',
              })
            : ''
        }

        ${renderLeaderboardSection()}
      </div>
    `;

    bindShopTriggers(container, ctx);
    container.querySelector('#bl-start-btn').addEventListener('click', () => startRun(gameVariant));
    container.querySelectorAll('[data-bl-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        gameVariant = btn.dataset.blMode;
        render();
      });
    });
    container.querySelectorAll('[data-bl-theme]').forEach((btn) => {
      btn.addEventListener('click', () => pickTheme(THEMES.find((t) => t.id === btn.dataset.blTheme) || THEMES[0]));
    });
    container.querySelectorAll('[data-lb-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbScope = btn.dataset.lbScope;
        render();
      });
    });
  }

  function renderPlay() {
    const isPro = Boolean(ctx.state.profile?.isPro);
    container.innerHTML = `
      <div class="game-shell-playing flex-1 flex flex-col justify-between gap-2 select-none">
        <div class="glass-card rounded-xl px-3 py-2 flex items-center justify-between gap-2 shrink-0">
          <div>
            <p class="text-[10px] font-black uppercase text-sky-300">${b.variant === 'adventure' ? '❄️ Aventura' : '♾️ Clásico 8×8'}</p>
            <p id="bl-hud-sub" class="text-[11px] font-bold text-slate-300">${b.variant === 'adventure' ? `Nv.${b.level} · 💎 ${b.gemsLeft}` : '0 líneas rotas'}</p>
          </div>
          <span id="bl-hud-score" class="font-display text-xl font-black text-white tabular-nums">${formatNum(b.score)}</span>
        </div>

        <div class="flex-1 flex items-center justify-center min-h-0">
          <div class="w-full relative rounded-2xl overflow-hidden border border-sky-400/30 bg-[#081022] shadow-2xl">
            <canvas id="bl-canvas" class="w-full aspect-[36/49] block touch-none"></canvas>
          </div>
        </div>

        <div class="game-controls-dock grid grid-cols-3 gap-2 pt-1">
          <button id="bl-reroll-btn" type="button"
            class="py-3 px-2 rounded-xl bg-sky-500/20 border border-sky-400/45 text-sky-200 font-display font-black text-[11px] active:scale-95 transition">
            ${isPro ? '⭐ Nuevas 3' : '🎬 Nuevas 3'}
          </button>
          <button id="bl-bomb-btn" type="button"
            class="py-3 px-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 font-display font-black text-[11px] active:scale-95 transition">
            ${isPro ? '⭐ Bomba 4×4' : '🎬 Bomba 4×4'}
          </button>
          <button id="bl-exit-btn" type="button"
            class="py-3 px-2 rounded-xl glass-subtle text-slate-300 font-extrabold text-[11px] active:scale-95 transition">
            Salir
          </button>
        </div>
      </div>
    `;

    bindBoardPointer();
    renderCanvas(0.016);
  }

  function bindBoardPointer() {
    const canvas = container.querySelector('#bl-canvas');
    const toLocal = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * W,
        y: ((e.clientY - rect.top) / rect.height) * H,
      };
    };

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const pt = toLocal(e);
      if (pt.y < TRAY_Y - 12) return;
      const idx = Math.max(0, Math.min(2, Math.floor(pt.x / (W / 3))));
      if (!b.tray[idx] || b.tray[idx].used) return;
      canvas.setPointerCapture(e.pointerId);
      soundEngine.play('click');
      b.drag = { idx, x: pt.x, y: pt.y - 62, hoverR: -1, hoverC: -1, valid: false };
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!b.drag) return;
      const pt = toLocal(e);
      const p = b.tray[b.drag.idx];
      b.drag.x = pt.x;
      b.drag.y = pt.y - 62;
      const gx = b.drag.x - (p.cols * CELL) / 2 - BOARD_X;
      const gy = b.drag.y - (p.rows * CELL) / 2 - BOARD_Y;
      const col = Math.round(gx / CELL);
      const row = Math.round(gy / CELL);
      b.drag.hoverR = row;
      b.drag.hoverC = col;
      b.drag.valid = canPlace(p.mat, row, col);
    });

    const release = () => {
      if (!b.drag) return;
      const d = b.drag;
      b.drag = null;
      if (d.valid) placePiece(d.idx, d.hoverR, d.hoverC);
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);

    container.querySelector('#bl-reroll-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        dealTray(true);
        spawnFloat(W / 2, TRAY_Y - 12, '✨ ¡3 PIEZAS NUEVAS!', '#38BDF8', 14);
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });

    container.querySelector('#bl-bomb-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        clearCenterBomb3x3();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });

    container.querySelector('#bl-exit-btn').addEventListener('click', () => {
      stopLoop();
      mode = 'menu';
      render();
    });
  }

  function renderGameOver() {
    const coinsAward = lastRunResult?.coinsAward || (b?.score > 0 ? Math.max(15, Math.min(95, Math.round(b.score / 140))) : 0);
    const canRevive = revivesUsed < 2;
    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        <div class="glass-blast rounded-2xl p-4 text-center space-y-2">
          <div class="text-3xl">💎💥</div>
          <p class="text-[10px] font-black uppercase text-sky-300">Sin Espacio Disponible</p>
          <h2 class="font-display text-2xl font-black text-white">${formatNum(b?.score || 0)} pts</h2>
          <p class="text-[11px] text-slate-300">${b?.linesCleared || 0} líneas · Mejor Combo ×${Math.max(1, b?.bestCombo || 1)}</p>
        </div>

        ${
          canRevive
            ? `<button id="bl-revive-btn" type="button"
                class="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
                ${ctx.state.profile?.isPro ? '⭐ REVIVIR PRO (BOMBA 4×4 GRATIS)' : '🎬 REVIVIR CON BOMBA 4×4 (15s)'}
              </button>`
            : ''
        }

        <button id="bl-double-btn" type="button"
          class="hidden w-full py-3 px-4 rounded-xl bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 font-display font-black text-xs active:scale-95 transition">
        </button>

        <div class="grid grid-cols-2 gap-2">
          <button id="bl-retry-btn" type="button"
            class="btn-hero-blast py-3 px-3 rounded-xl text-slate-950 font-display font-black text-xs active:scale-95 transition">
            ↻ JUGAR DE NUEVO
          </button>
          <button id="bl-share-btn" type="button"
            class="py-3 px-3 rounded-xl bg-sky-500/20 border border-sky-400/50 text-sky-200 font-display font-black text-xs active:scale-95 transition">
            📣 RETAR GRUPO
          </button>
        </div>

        <button id="bl-menu-btn" type="button" class="w-full py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-300">
          🎨 Cambiar Modo / Tema
        </button>

        ${renderLeaderboardSection()}
      </div>
    `;

    if (coinsAward > 0) {
      attachDoubleRewardButton(container.querySelector('#bl-double-btn'), ctx, { baseCoins: coinsAward });
    }
    container.querySelector('#bl-revive-btn')?.addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        revivesUsed += 1;
        mode = 'play';
        render();
        clearCenterBomb3x3();
        startLoop();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });
    container.querySelector('#bl-retry-btn').addEventListener('click', () => startRun(gameVariant));
    container.querySelector('#bl-menu-btn').addEventListener('click', () => {
      mode = 'menu';
      render();
    });
    container.querySelector('#bl-share-btn').addEventListener('click', async () => {
      const shareUrl = buildAppShareUrl({
        startParam: 'blast',
        botUsername: ctx.state.config?.botUsername,
        appShortName: ctx.state.config?.appShortName,
        fallbackQuery: { app: 'blast' },
      });
      const text = `💎 Hice ${formatNum(b?.score || 0)} pts (${b?.linesCleared || 0} líneas) en F3nix Blast 2.5D. ¿Me superás en el tablero 8×8? 👇`;
      await copyToClipboard(`${text}\n${shareUrl}`);
      shareViaTelegram({ shareUrl, text });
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
    if (mode === 'play') renderPlay();
    else if (mode === 'gameover') renderGameOver();
    else renderMenu();
  }

  render();
  refreshLeaderboard();

  return {
    onProfileUpdated() {
      if (mode === 'menu' || mode === 'gameover') render();
    },
    unmount() {
      unmounted = true;
      stopLoop();
    },
  };
}
