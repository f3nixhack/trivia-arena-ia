/**
 * Motor completo de PAC-MAN 256 – Nivel Infinito para Cyber Maze 82.
 * - Mapa vertical procedural infinito hacia arriba por sectores de 28 filas (1 -> 2 -> ... -> 256+).
 * - El Glitch 256 avanzando desde abajo con dígitos ASCII corruptos y bloques de estática neón.
 * - Cadena 256 Pac-Dots sin pisar vacíos (💥 ¡ONDA 256! al llegar a 256/256).
 * - 6 Power-Ups clásicos (Láser, Congelar, Bomba, Tornado, Imán, Gigante) + Pastilla Azul.
 * - 6 Fantasmas (Blinky, Pinky, Inky, Clyde, Funky verde patrulla y Spunky dormilón).
 * - Frutas multiplicadoras (×2..×6) y túneles laterales warp.
 */
import { soundEngine } from '../../audio.js';
import { triggerHaptic } from '../../telegram.js';
import {
  COLS,
  ROWS,
  TILE,
  W,
  H,
  DIRS,
  DIR_LIST,
  CHUNK_PATTERNS_256,
  POWER_UPS_256,
  MULTI_FRUITS_256,
  getSectorTheme,
  oppositeDir,
} from './data.js';

const GLITCH_CHARS = ['2', '5', '6', '#', '@', '%', '?', '▒', '▓', 'X', '0', 'F'];

export function createInfinite256Engine({ addFloat, getSkin, onStatsChange, onFinish }) {
  let rowMap = new Map(); // rowIndex -> { wall: boolean[], item: string[] }
  let minGeneratedRow = 2;
  let camY = -12 * TILE; // top Y in world pixels
  let glitchRow = 11.5;

  let score = 0;
  let lives = 3;
  let chain = 0;
  let bestChain = 0;
  let maxRowReached = 0;
  let sector = 1;
  let wakaToggle = 0;

  // Estados de Power-Ups activos
  let frightTimer = 0;
  let ghostCombo = 0;
  let laserTimer = 0;
  let freezeTimer = 0;
  let magnetTimer = 0;
  let giantTimer = 0;
  let fruitMult = 1;
  let fruitMultTimer = 0;

  let bombs = []; // { x, y, timer }
  let tornado = null; // { x, y, dir, timer }
  let bursts = []; // { x, y, r, maxR, life, color }
  let floatTexts = [];
  let dashTrail = [];
  let ghosts = [];

  const runner = {
    x: 9,
    y: 0,
    dir: DIRS.up,
    nextDir: DIRS.up,
    dashTimer: 0,
    dashCd: 0,
    invuln: 1.5,
  };

  function ensureRowsUpTo(targetTopRow) {
    while (minGeneratedRow > targetTopRow) {
      // Genera una bandeja completa de 6 filas por arriba de minGeneratedRow
      const bandTop = minGeneratedRow - 6;
      const chunkIdx = Math.abs(Math.floor(bandTop / 6) * 7 + 3) % CHUNK_PATTERNS_256.length;
      const pattern = CHUNK_PATTERNS_256[chunkIdx];

      for (let localR = 0; localR < 6; localR += 1) {
        const wy = bandTop + localR;
        const line = pattern[localR];
        const walls = new Array(COLS).fill(false);
        const items = new Array(COLS).fill(null);

        for (let c = 0; c < COLS; c += 1) {
          if (wy >= -1 && wy <= 2 && c >= 1 && c <= COLS - 2) {
            // Zona segura inicial alrededor del arranque (9,0)
            walls[c] = wy === 2 && line[c] === '#';
          } else {
            walls[c] = line[c] === '#';
          }

          if (!walls[c] && c > 0 && c < COLS - 1) {
            items[c] = 'dot';
          }
        }

        // Aparición de Power-Ups, Pastilla Azul y Frutas multiplicadoras
        if (wy < -2 && localR === 2) {
          const openCols = [];
          for (let c = 2; c < COLS - 2; c += 1) {
            if (!walls[c]) openCols.push(c);
          }
          if (openCols.length > 0) {
            const pickCol = openCols[Math.abs(wy * 13) % openCols.length];
            const bandNum = Math.abs(Math.floor(wy / 6));
            if (bandNum % 4 === 1) {
              const pw = POWER_UPS_256[(bandNum + pickCol) % POWER_UPS_256.length];
              items[pickCol] = `pw:${pw.id}`;
            } else if (bandNum % 2 === 0) {
              items[pickCol] = 'pellet';
            } else if (bandNum % 3 === 0) {
              const mf = MULTI_FRUITS_256[bandNum % MULTI_FRUITS_256.length];
              items[pickCol] = `fruit:${mf.mult}`;
            }
          }
        }

        rowMap.set(wy, { walls, items });
      }

      // Fantasmas en bandas superiores
      if (bandTop <= -6) {
        spawnBandGhosts(bandTop + 2);
      }

      minGeneratedRow = bandTop;
    }

    // Podar filas viejas ya devoradas por el Glitch
    const pruneBelow = Math.ceil(glitchRow) + 12;
    for (const rKey of rowMap.keys()) {
      if (rKey > pruneBelow) rowMap.delete(rKey);
    }
  }

  function spawnBandGhosts(wy) {
    const rowData = rowMap.get(wy);
    if (!rowData) return;
    const openCols = [];
    for (let c = 2; c < COLS - 2; c += 1) {
      if (!rowData.walls[c]) openCols.push(c);
    }
    if (openCols.length === 0) return;

    const bandNum = Math.abs(Math.floor(wy / 6));
    const types = [
      { id: 'blinky', color: '#EF4444' },
      { id: 'pinky', color: '#F472B6' },
      { id: 'inky', color: '#22D3EE' },
      { id: 'clyde', color: '#FB923C' },
      { id: 'funky', color: '#22C55E' },
      { id: 'spunky', color: '#A855F7' },
    ];
    const count = sector >= 4 ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      if (ghosts.length >= 9) break;
      const t = types[(bandNum + i) % types.length];
      const col = openCols[(i * 3 + bandNum) % openCols.length];
      ghosts.push({
        id: t.id,
        color: t.color,
        x: col,
        y: wy,
        dir: t.id === 'funky' ? DIRS.left : DIRS.down,
        eaten: false,
        asleep: t.id === 'spunky',
      });
    }
  }

  function isWallAt(cx, wy) {
    const rowData = rowMap.get(wy);
    if (!rowData) return cx <= 0 || cx >= COLS - 1;
    if (cx < 0 || cx >= COLS) {
      // Túnel warp lateral si los extremos de esa fila están abiertos
      return rowData.walls[0] || rowData.walls[COLS - 1];
    }
    return rowData.walls[cx];
  }

  function reset() {
    rowMap = new Map();
    minGeneratedRow = 4;
    glitchRow = 10.5;
    score = 0;
    lives = 3;
    chain = 0;
    bestChain = 0;
    maxRowReached = 0;
    sector = 1;
    frightTimer = 0;
    ghostCombo = 0;
    laserTimer = 0;
    freezeTimer = 0;
    magnetTimer = 0;
    giantTimer = 0;
    fruitMult = 1;
    fruitMultTimer = 0;
    bombs = [];
    tornado = null;
    bursts = [];
    floatTexts = [];
    dashTrail = [];
    ghosts = [];

    runner.x = 9;
    runner.y = 0;
    runner.dir = DIRS.up;
    runner.nextDir = DIRS.up;
    runner.dashTimer = 0;
    runner.dashCd = 0;
    runner.invuln = 1.5;

    ensureRowsUpTo(-30);
    camY = (runner.y - 13) * TILE;
    notifyHud();
  }

  function notifyHud() {
    if (!onStatsChange) return;
    const activePw =
      laserTimer > 0
        ? `🔦 LÁSER ${Math.ceil(laserTimer)}s`
        : giantTimer > 0
          ? `⚡ GIGANTE ${Math.ceil(giantTimer)}s`
          : freezeTimer > 0
            ? `❄️ HIELO ${Math.ceil(freezeTimer)}s`
            : magnetTimer > 0
              ? `🧲 IMÁN ${Math.ceil(magnetTimer)}s`
              : tornado
                ? `🌪️ TORNADO`
                : frightTimer > 0
                  ? `💊 ×${fruitMult}`
                  : fruitMult > 1
                    ? `🍒 ×${fruitMult}`
                    : '';
    onStatsChange({
      score,
      lives,
      level: sector,
      title: `♾️ SECTOR ${sector} · ${chain}/256`,
      powerLabel: activePw,
    });
  }

  function spawnFloat(wx, wy, text, color = '#67E8F9') {
    floatTexts.push({ x: (wx + 0.5) * TILE, y: (wy + 0.2) * TILE, text, color, life: 1.0, maxLife: 1.0 });
    if (addFloat) addFloat(wx, wy, text, color);
  }

  function eatGhostAt(g) {
    ghostCombo += 1;
    const pts = Math.min(3200, 200 * Math.pow(2, ghostCombo - 1)) * fruitMult;
    score += pts;
    soundEngine.play('ghost_eat');
    triggerHaptic('medium');
    spawnFloat(g.x, g.y - 0.4, `+${pts}`, '#67E8F9');
    bursts.push({ x: g.x, y: g.y, r: 4, maxR: 28, life: 0.35, color: g.color });
    g.eaten = true;
  }

  function activatePowerUp(pwId, gx, gy) {
    const spec = POWER_UPS_256.find((p) => p.id === pwId) || POWER_UPS_256[0];
    soundEngine.play('powerup');
    triggerHaptic('medium');
    spawnFloat(gx, gy - 0.5, `${spec.icon} ¡${spec.label}!`, spec.color);

    if (pwId === 'laser') {
      laserTimer = spec.duration;
    } else if (pwId === 'freeze') {
      freezeTimer = spec.duration;
    } else if (pwId === 'magnet') {
      magnetTimer = spec.duration;
    } else if (pwId === 'giant') {
      giantTimer = spec.duration;
      runner.invuln = Math.max(runner.invuln, spec.duration);
    } else if (pwId === 'bomb') {
      bombs.push({ x: gx, y: gy, timer: 1.05 });
    } else if (pwId === 'tornado') {
      tornado = { x: gx, y: gy, dir: runner.dir, timer: spec.duration };
    }
    notifyHud();
  }

  function trigger256ChainBlast() {
    chain = 0;
    score += 2560;
    soundEngine.play('finish');
    triggerHaptic('heavy');
    spawnFloat(runner.x, runner.y - 0.8, '💥 ¡ONDA 256! +2560', '#FACC15');
    bursts.push({ x: runner.x, y: runner.y, r: 8, maxR: 190, life: 0.75, color: '#FACC15' });
    for (let i = ghosts.length - 1; i >= 0; i -= 1) {
      if (Math.abs(ghosts[i].y - runner.y) < 16) {
        ghosts.splice(i, 1);
      }
    }
  }

  function consumeCellItem(rc, ry) {
    const rowData = rowMap.get(ry);
    if (!rowData) return;
    const item = rowData.items[rc];
    if (!item) {
      // Pisar vacío sin Imán corta la cadena 256!
      if (magnetTimer <= 0 && chain > 0) {
        chain = 0;
        notifyHud();
      }
      return;
    }

    rowData.items[rc] = null;
    if (item === 'dot') {
      chain += 1;
      bestChain = Math.max(bestChain, chain);
      score += 10 * fruitMult;
      wakaToggle += 1;
      soundEngine.play('waka', wakaToggle);
      if (chain >= 256) {
        trigger256ChainBlast();
      }
      notifyHud();
    } else if (item === 'pellet') {
      score += 50 * fruitMult;
      frightTimer = Math.max(5.0, 8.0 - sector * 0.08);
      ghostCombo = 0;
      soundEngine.play('powerup');
      triggerHaptic('medium');
      spawnFloat(rc, ry - 0.4, '⚡ ¡SOBRECARGA!', '#38BDF8');
      notifyHud();
    } else if (item.startsWith('pw:')) {
      activatePowerUp(item.slice(3), rc, ry);
    } else if (item.startsWith('fruit:')) {
      const m = Number(item.slice(6)) || 2;
      fruitMult = m;
      fruitMultTimer = 9.0;
      score += 100 * m;
      soundEngine.play('coin');
      triggerHaptic('success');
      spawnFloat(rc, ry - 0.5, `🍒 BONUS ×${m}`, '#F472B6');
      notifyHud();
    }
  }

  function chooseInfiniteGhostDir(g, canReverse = false) {
    const cx = Math.round(g.x);
    const cy = Math.round(g.y);
    const valid = DIR_LIST.filter((d) => {
      if (!canReverse && d === oppositeDir(g.dir)) return false;
      return !isWallAt(cx + d.x, cy + d.y);
    });
    if (valid.length === 0) return oppositeDir(g.dir);

    let tx = runner.x;
    let ty = runner.y;
    const frightened = frightTimer > 0;
    if (frightened) {
      // Alejarse del jugador
      let best = valid[0];
      let bestDist = -1;
      valid.forEach((d) => {
        const dist = (cx + d.x - tx) ** 2 + (cy + d.y - ty) ** 2;
        if (dist > bestDist) {
          bestDist = dist;
          best = d;
        }
      });
      return best;
    }

    if (g.id === 'funky') {
      // Funky prefiere seguir recto en pasillos horizontales
      const same = valid.find((d) => d === g.dir);
      if (same && Math.random() < 0.78) return same;
    } else if (g.id === 'pinky') {
      tx = runner.x + runner.dir.x * 3;
      ty = runner.y + runner.dir.y * 3;
    } else if (g.id === 'clyde') {
      return valid[Math.floor(Math.random() * valid.length)];
    }

    let best = valid[0];
    let minDist = Infinity;
    valid.forEach((d) => {
      const dist = (cx + d.x - tx) ** 2 + (cy + d.y - ty) ** 2;
      if (dist < minDist) {
        minDist = dist;
        best = d;
      }
    });
    return best;
  }

  function loseLife(fromGlitch = false) {
    lives -= 1;
    chain = 0;
    soundEngine.play('crash');
    triggerHaptic('error');

    if (lives <= 0) {
      notifyHud();
      if (onFinish) {
        onFinish({
          score,
          level: sector,
          detail: `Sector ${sector} · Cadena ${bestChain}/256`,
        });
      }
      return;
    }

    runner.invuln = 2.4;
    if (fromGlitch) {
      // Salta a salvo 4 filas hacia arriba y limpia celda si fuera muro
      runner.y = Math.round(runner.y - 4);
      runner.x = 9;
      glitchRow = runner.y + 6.5;
    }
    spawnFloat(runner.x, runner.y - 0.6, `💛 ${lives} ${lives === 1 ? 'VIDA' : 'VIDAS'}`, '#FCA5A5');
    notifyHud();
  }

  function stepRunner(dt) {
    if (runner.dashCd > 0) runner.dashCd = Math.max(0, runner.dashCd - dt);
    if (runner.dashTimer > 0) runner.dashTimer = Math.max(0, runner.dashTimer - dt);
    if (runner.invuln > 0) runner.invuln = Math.max(0, runner.invuln - dt);

    const speed = runner.dashTimer > 0 ? 11.4 : giantTimer > 0 ? 7.6 : 6.4;
    let rem = speed * dt;
    while (rem > 0.0001) {
      const cx = Math.round(runner.x);
      const cy = Math.round(runner.y);
      const nearX = Math.abs(runner.x - cx) < 0.14;
      const nearY = Math.abs(runner.y - cy) < 0.14;

      if (nearX && nearY && runner.nextDir && !isWallAt(cx + runner.nextDir.x, cy + runner.nextDir.y)) {
        if (runner.nextDir !== runner.dir) {
          runner.x = cx;
          runner.y = cy;
          runner.dir = runner.nextDir;
        }
      }

      if (nearX && nearY && isWallAt(cx + runner.dir.x, cy + runner.dir.y)) {
        runner.x = cx;
        runner.y = cy;
        break;
      }

      let step = Math.min(rem, 0.22);
      if (runner.dir.x !== 0) {
        runner.y += (cy - runner.y) * Math.min(1, dt * 16);
        runner.x += runner.dir.x * step;
      } else {
        runner.x += (cx - runner.x) * Math.min(1, dt * 16);
        runner.y += runner.dir.y * step;
      }

      if (runner.x < -0.5) runner.x = COLS - 0.5;
      if (runner.x > COLS - 0.5) runner.x = -0.5;
      rem -= step;
    }

    if (runner.dashTimer > 0) {
      dashTrail.push({ x: runner.x, y: runner.y, life: 0.24 });
    }
    for (let i = dashTrail.length - 1; i >= 0; i -= 1) {
      dashTrail[i].life -= dt;
      if (dashTrail[i].life <= 0) dashTrail.splice(i, 1);
    }

    maxRowReached = Math.max(maxRowReached, Math.round(-runner.y));
    const nextSector = 1 + Math.floor(maxRowReached / 28);
    if (nextSector > sector) {
      sector = nextSector;
      score += 256;
      soundEngine.play('finish');
      triggerHaptic('success');
      spawnFloat(runner.x, runner.y - 0.6, `🚀 SECTOR ${sector}! +256`, '#34D399');
    }

    ensureRowsUpTo(Math.floor(runner.y) - 24);
    const targetCamY = (runner.y - 13) * TILE;
    if (targetCamY < camY) {
      camY += (targetCamY - camY) * Math.min(1, dt * 8);
    }
  }

  function update(dt) {
    if (frightTimer > 0) frightTimer = Math.max(0, frightTimer - dt);
    if (laserTimer > 0) laserTimer = Math.max(0, laserTimer - dt);
    if (freezeTimer > 0) freezeTimer = Math.max(0, freezeTimer - dt);
    if (magnetTimer > 0) magnetTimer = Math.max(0, magnetTimer - dt);
    if (giantTimer > 0) giantTimer = Math.max(0, giantTimer - dt);
    if (fruitMultTimer > 0) {
      fruitMultTimer -= dt;
      if (fruitMultTimer <= 0) fruitMult = 1;
    }

    stepRunner(dt);

    const rc = Math.max(0, Math.min(COLS - 1, Math.round(runner.x)));
    const ry = Math.round(runner.y);
    consumeCellItem(rc, ry);

    // Imán recoge pastillas en un radio de 2 celdas alrededor!
    if (magnetTimer > 0) {
      for (let dy = -2; dy <= 2; dy += 1) {
        const rd = rowMap.get(ry + dy);
        if (!rd) continue;
        for (let dx = -2; dx <= 2; dx += 1) {
          const cx = rc + dx;
          if (cx >= 1 && cx < COLS - 1 && rd.items[cx] === 'dot' && (dx !== 0 || dy !== 0)) {
            consumeCellItem(cx, ry + dy);
          }
        }
      }
    }

    // Láser quema fantasmas en tu línea de vista!
    if (laserTimer > 0) {
      for (let gi = ghosts.length - 1; gi >= 0; gi -= 1) {
        const g = ghosts[gi];
        const dx = g.x - runner.x;
        const dy = g.y - runner.y;
        const inFront =
          (runner.dir.x !== 0 && Math.abs(dy) < 0.7 && dx * runner.dir.x > 0 && Math.abs(dx) < 8) ||
          (runner.dir.y !== 0 && Math.abs(dx) < 0.7 && dy * runner.dir.y > 0 && Math.abs(dy) < 8);
        if (inFront) {
          eatGhostAt(g);
          ghosts.splice(gi, 1);
        }
      }
    }

    // Bombas explotando
    for (let bi = bombs.length - 1; bi >= 0; bi -= 1) {
      const b = bombs[bi];
      b.timer -= dt;
      if (b.timer <= 0) {
        soundEngine.play('explode');
        triggerHaptic('heavy');
        bursts.push({ x: b.x, y: b.y, r: 8, maxR: 92, life: 0.45, color: '#F97316' });
        for (let gi = ghosts.length - 1; gi >= 0; gi -= 1) {
          if (Math.hypot(ghosts[gi].x - b.x, ghosts[gi].y - b.y) <= 4.6) {
            eatGhostAt(ghosts[gi]);
            ghosts.splice(gi, 1);
          }
        }
        bombs.splice(bi, 1);
      }
    }

    // Tornado barriendo fantasmas
    if (tornado) {
      tornado.timer -= dt;
      tornado.x += tornado.dir.x * 7.2 * dt;
      tornado.y += tornado.dir.y * 7.2 * dt;
      if (isWallAt(Math.round(tornado.x), Math.round(tornado.y))) {
        tornado.dir = chooseInfiniteGhostDir({ x: tornado.x, y: tornado.y, dir: tornado.dir, id: 'clyde' }, true);
      }
      for (let gi = ghosts.length - 1; gi >= 0; gi -= 1) {
        if (Math.hypot(ghosts[gi].x - tornado.x, ghosts[gi].y - tornado.y) < 1.2) {
          eatGhostAt(ghosts[gi]);
          ghosts.splice(gi, 1);
        }
      }
      if (tornado.timer <= 0) tornado = null;
    }

    // El GLITCH 256 sube desde abajo!
    const glitchSpeed = 1.05 + Math.min(1.6, (sector - 1) * 0.14);
    glitchRow -= glitchSpeed * dt;
    if (glitchRow - runner.y > 12.8) {
      glitchRow = runner.y + 12.8;
    }
    if (runner.y >= glitchRow - 0.35 && runner.invuln <= 0) {
      loseLife(true);
      return;
    }

    // Fantasmas IA
    const gSpd = freezeTimer > 0 ? 0 : frightTimer > 0 ? 3.2 : 4.2 + Math.min(2.2, (sector - 1) * 0.18);
    for (let gi = ghosts.length - 1; gi >= 0; gi -= 1) {
      const g = ghosts[gi];
      if (g.eaten || g.y >= glitchRow + 1) {
        ghosts.splice(gi, 1);
        continue;
      }

      if (g.asleep) {
        if (Math.hypot(g.x - runner.x, g.y - runner.y) < 4.5) {
          g.asleep = false;
          spawnFloat(g.x, g.y - 0.4, '👁️ ¡SPUNKY!', '#E879F9');
        }
      }

      if (!g.asleep && gSpd > 0) {
        let rem = gSpd * dt;
        while (rem > 0.0001) {
          const cx = Math.round(g.x);
          const cy = Math.round(g.y);
          const nearX = Math.abs(g.x - cx) < 0.12;
          const nearY = Math.abs(g.y - cy) < 0.12;
          if (nearX && nearY && !g._turned) {
            g.x = cx;
            g.y = cy;
            g.dir = chooseInfiniteGhostDir(g, false);
            g._turned = true;
          }
          const step = Math.min(rem, 0.2);
          g.x += g.dir.x * step;
          g.y += g.dir.y * step;
          if (g.x < -0.5) g.x = COLS - 0.5;
          if (g.x > COLS - 0.5) g.x = -0.5;
          if (Math.abs(g.x - cx) > 0.25 || Math.abs(g.y - cy) > 0.25) g._turned = false;
          if (isWallAt(Math.round(g.x), Math.round(g.y))) {
            g.x = cx;
            g.y = cy;
            g.dir = chooseInfiniteGhostDir(g, true);
            break;
          }
          rem -= step;
        }
      }

      // Colisión Fantasma <-> Pac-Man
      if (Math.hypot(g.x - runner.x, g.y - runner.y) < (giantTimer > 0 ? 0.95 : 0.68)) {
        if (frightTimer > 0 || giantTimer > 0 || freezeTimer > 0) {
          eatGhostAt(g);
          ghosts.splice(gi, 1);
        } else if (runner.dashTimer <= 0 && runner.invuln <= 0) {
          loseLife(false);
          return;
        }
      }
    }

    // Ondas expansivas & textos flotantes
    for (let i = bursts.length - 1; i >= 0; i -= 1) {
      bursts[i].life -= dt;
      bursts[i].r += (bursts[i].maxR - bursts[i].r) * Math.min(1, dt * 8);
      if (bursts[i].life <= 0) bursts.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i -= 1) {
      floatTexts[i].y -= 28 * dt;
      floatTexts[i].life -= dt;
      if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
    }
  }

  function render(nowMs) {
    const c2d = renderCtx;
    if (!c2d) return;
    c2d.fillStyle = '#03050C';
    c2d.fillRect(0, 0, W, H);

    c2d.save();
    c2d.translate(0, -camY);

    const topVisibleRow = Math.floor(camY / TILE) - 1;
    const botVisibleRow = Math.ceil((camY + H) / TILE) + 1;
    const pulse = 0.72 + Math.sin(nowMs / 150) * 0.28;

    for (let r = topVisibleRow; r <= botVisibleRow; r += 1) {
      const rd = rowMap.get(r);
      if (!rd) continue;
      const sectorHere = 1 + Math.floor(Math.max(0, -r) / 28);
      const theme = getSectorTheme(sectorHere);
      const glitchCorrupted = r >= glitchRow;
      const py = r * TILE;

      for (let c = 0; c < COLS; c += 1) {
        const px = c * TILE;
        if (glitchCorrupted) {
          // Renderiza el mítico Glitch 256 corrupto sobre el mapa!
          const seed = Math.abs((r * 31 + c * 17 + Math.floor(nowMs / 110)) % 99);
          c2d.fillStyle = seed % 3 === 0 ? '#EF4444' : seed % 3 === 1 ? '#38BDF8' : '#A855F7';
          c2d.globalAlpha = 0.22 + (seed % 5) * 0.1;
          c2d.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
          c2d.globalAlpha = 0.92;
          c2d.fillStyle = seed % 2 === 0 ? '#FACC15' : '#FFFFFF';
          c2d.font = '900 10px monospace';
          c2d.textAlign = 'center';
          c2d.fillText(GLITCH_CHARS[seed % GLITCH_CHARS.length], px + TILE / 2, py + TILE / 2 + 3.5);
          c2d.globalAlpha = 1;
          continue;
        }

        if (rd.walls[c]) {
          c2d.fillStyle = theme.fill;
          c2d.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
          c2d.strokeStyle = theme.wall;
          c2d.lineWidth = 1.4;
          c2d.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
        } else if (rd.items[c] === 'dot') {
          c2d.fillStyle = chain >= 200 ? '#34D399' : '#FDE68A';
          c2d.beginPath();
          c2d.arc(px + TILE / 2, py + TILE / 2, 2.2, 0, Math.PI * 2);
          c2d.fill();
        } else if (rd.items[c] === 'pellet') {
          c2d.fillStyle = '#38BDF8';
          c2d.globalAlpha = pulse;
          c2d.beginPath();
          c2d.arc(px + TILE / 2, py + TILE / 2, 5.5, 0, Math.PI * 2);
          c2d.fill();
          c2d.globalAlpha = 1;
        } else if (rd.items[c]?.startsWith('pw:')) {
          const pw = POWER_UPS_256.find((p) => p.id === rd.items[c].slice(3));
          if (pw) {
            c2d.fillStyle = pw.color + '33';
            c2d.beginPath();
            c2d.arc(px + TILE / 2, py + TILE / 2, 8.2, 0, Math.PI * 2);
            c2d.fill();
            c2d.font = '12px sans-serif';
            c2d.textAlign = 'center';
            c2d.fillText(pw.icon, px + TILE / 2, py + TILE * 0.72);
          }
        } else if (rd.items[c]?.startsWith('fruit:')) {
          const m = Number(rd.items[c].slice(6)) || 2;
          const mf = MULTI_FRUITS_256.find((f) => f.mult === m) || MULTI_FRUITS_256[0];
          c2d.font = '12px sans-serif';
          c2d.textAlign = 'center';
          c2d.fillText(mf.icon, px + TILE / 2, py + TILE * 0.74);
        }
      }
    }

    // Línea brillante superior del Glitch 256
    const glY = glitchRow * TILE;
    c2d.fillStyle = '#EF4444';
    c2d.fillRect(0, glY - 2, W, 3);
    c2d.font = '900 9px monospace';
    c2d.textAlign = 'center';
    c2d.fillStyle = '#FEF08A';
    c2d.fillText('▲▲▲ GLITCH 256 ▲▲▲', W / 2, glY - 6);

    // Rayo Láser activo
    if (laserTimer > 0) {
      const rx = (runner.x + 0.5) * TILE;
      const ry = (runner.y + 0.5) * TILE;
      c2d.strokeStyle = '#EF4444';
      c2d.lineWidth = 6;
      c2d.beginPath();
      c2d.moveTo(rx, ry);
      c2d.lineTo(rx + runner.dir.x * 160, ry + runner.dir.y * 160);
      c2d.stroke();
      c2d.strokeStyle = '#FFFFFF';
      c2d.lineWidth = 2;
      c2d.stroke();
    }

    // Bombas & Tornado & Ondas
    bombs.forEach((b) => {
      c2d.font = '14px sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText('💣', (b.x + 0.5) * TILE, (b.y + 0.75) * TILE);
    });
    if (tornado) {
      c2d.font = '16px sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText('🌪️', (tornado.x + 0.5) * TILE, (tornado.y + 0.75) * TILE);
    }
    bursts.forEach((bu) => {
      c2d.save();
      c2d.globalAlpha = Math.max(0, bu.life * 1.4);
      c2d.strokeStyle = bu.color;
      c2d.lineWidth = 3;
      c2d.beginPath();
      c2d.arc((bu.x + 0.5) * TILE, (bu.y + 0.5) * TILE, bu.r, 0, Math.PI * 2);
      c2d.stroke();
      c2d.restore();
    });

    // Estela Dash + Pac-Man Neón
    const skin = getSkin();
    dashTrail.forEach((tr) => {
      c2d.globalAlpha = Math.max(0, tr.life * 2);
      c2d.fillStyle = '#22D3EE';
      c2d.beginPath();
      c2d.arc((tr.x + 0.5) * TILE, (tr.y + 0.5) * TILE, 7.5, 0, Math.PI * 2);
      c2d.fill();
    });
    c2d.globalAlpha = 1;

    const invBlink = runner.invuln > 0 && giantTimer <= 0 && Math.floor(nowMs / 90) % 2 === 0;
    if (!invBlink) {
      const rx = (runner.x + 0.5) * TILE;
      const ry = (runner.y + 0.5) * TILE;
      const mouth = 0.25 + Math.abs(Math.sin(nowMs / 75)) * 0.45;
      const rad = giantTimer > 0 ? 12.2 : 8.2;
      c2d.save();
      c2d.translate(rx, ry);
      c2d.rotate(runner.dir.angle);
      c2d.fillStyle = giantTimer > 0 ? '#34D399' : runner.dashTimer > 0 ? '#67E8F9' : skin.color;
      c2d.shadowColor = skin.glow;
      c2d.shadowBlur = 10;
      c2d.beginPath();
      c2d.moveTo(0, 0);
      c2d.arc(0, 0, rad, mouth, Math.PI * 2 - mouth);
      c2d.closePath();
      c2d.fill();
      c2d.restore();
    }

    // Fantasmas (clásicos + Funky verde + Spunky dormilón + Hielo azul)
    ghosts.forEach((g) => {
      const gx = (g.x + 0.5) * TILE;
      const gy = (g.y + 0.5) * TILE;
      const frightened = frightTimer > 0;
      c2d.save();
      c2d.translate(gx, gy);
      c2d.fillStyle = freezeTimer > 0 ? '#7DD3FC' : frightened ? '#2563EB' : g.color;
      c2d.beginPath();
      c2d.arc(0, -1, 7.5, Math.PI, 0);
      c2d.lineTo(7.5, 7);
      c2d.lineTo(3.5, 4.5);
      c2d.lineTo(0, 7);
      c2d.lineTo(-3.5, 4.5);
      c2d.lineTo(-7.5, 7);
      c2d.closePath();
      c2d.fill();

      if (freezeTimer > 0) {
        c2d.strokeStyle = '#E0F2FE';
        c2d.lineWidth = 1.6;
        c2d.strokeRect(-8, -9, 16, 17);
      } else if (g.asleep) {
        c2d.fillStyle = '#FFFFFF';
        c2d.font = '8px sans-serif';
        c2d.textAlign = 'center';
        c2d.fillText('💤', 0, -10);
      } else {
        c2d.fillStyle = '#FFFFFF';
        c2d.beginPath();
        c2d.arc(-2.6, -1.8, 2.2, 0, Math.PI * 2);
        c2d.arc(2.6, -1.8, 2.2, 0, Math.PI * 2);
        c2d.fill();
        c2d.fillStyle = frightened ? '#FACC15' : '#0F172A';
        c2d.beginPath();
        c2d.arc(-2.6 + g.dir.x, -1.8 + g.dir.y, 1.1, 0, Math.PI * 2);
        c2d.arc(2.6 + g.dir.x, -1.8 + g.dir.y, 1.1, 0, Math.PI * 2);
        c2d.fill();
      }
      c2d.restore();
    });

    // Textos flotantes
    floatTexts.forEach((ft) => {
      c2d.save();
      c2d.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      c2d.font = '900 12px "Plus Jakarta Sans", Inter, sans-serif';
      c2d.textAlign = 'center';
      c2d.strokeStyle = 'rgba(0,0,0,0.9)';
      c2d.lineWidth = 3;
      c2d.strokeText(ft.text, ft.x, ft.y);
      c2d.fillStyle = ft.color;
      c2d.fillText(ft.text, ft.x, ft.y);
      c2d.restore();
    });

    c2d.restore();
  }

  let renderCtx = null;

  return {
    attachCanvasContext(c2d) {
      renderCtx = c2d;
    },
    reset,
    update,
    render,
    queueDir(dirKey) {
      if (DIRS[dirKey]) runner.nextDir = DIRS[dirKey];
    },
    triggerDash() {
      if (runner.dashCd > 0) return;
      runner.dashTimer = 0.34;
      runner.dashCd = 2.6;
      runner.invuln = Math.max(runner.invuln, 0.42);
      soundEngine.play('nitro');
      triggerHaptic('light');
      spawnFloat(runner.x, runner.y - 0.4, '⚡ DASH!', '#22D3EE');
    },
    revive() {
      lives = 2;
      frightTimer = 7.5;
      giantTimer = 4.0;
      runner.invuln = 3.0;
      runner.dashCd = 0;
      glitchRow = runner.y + 8.5;
      notifyHud();
      spawnFloat(runner.x, runner.y - 0.6, '⚡ ¡REVIVIDO 256!', '#FACC15');
    },
    getStats() {
      return { score, level: sector, chain, bestChain, lives };
    },
  };
}
