/**
 * Motor gráfico 2.5D para VIPER NEO 2.5D (La Viborita).
 * Proyecta el tablero de 17×17 en perspectiva trapezoidal inclinada, con paredes biseladas 3D,
 * sombras flotantes, cuerpos extruidos/articulados a 60fps, cabeza expresiva con ojos y lengua,
 * y frutas/power-ups flotantes con destellos.
 */
import { GRID_COLS, GRID_ROWS } from './data.js';

export const ARENA_W = 360;
export const ARENA_H = 430;
const BOARD_TOP_Y = 24;
const BOARD_BOT_Y = 408;
const BASE_WIDTH = 348;
const HORIZON_SCALE = 0.76;

export function projectPoint(gx, gy, z = 0) {
  const ny = Math.max(-0.08, Math.min(1.08, gy / GRID_ROWS));
  const perspY = ny * 0.86 + ny * ny * 0.14;
  const groundY = BOARD_TOP_Y + perspY * (BOARD_BOT_Y - BOARD_TOP_Y);
  const scale = HORIZON_SCALE + (1 - HORIZON_SCALE) * perspY;
  const rowW = BASE_WIDTH * scale;
  const leftX = ARENA_W / 2 - rowW / 2;
  const x = leftX + (gx / GRID_COLS) * rowW;
  return {
    x,
    y: groundY - z * scale,
    groundY,
    scale,
    cellW: rowW / GRID_COLS,
  };
}

function drawOutlinedText(ctx, text, x, y, fill = '#FFFFFF', size = 11) {
  ctx.save();
  ctx.font = `900 ${size}px "Plus Jakarta Sans", Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2.5, size * 0.28);
  ctx.strokeStyle = 'rgba(4, 10, 14, 0.94)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawBoard25D(ctx, state, skin, time) {
  const wallsKill = state.wallsKill;
  const borderGlow = wallsKill ? '#F43F5E' : '#22D3EE';

  // Fondo ambiental superior
  const bg = ctx.createLinearGradient(0, 0, 0, ARENA_H);
  bg.addColorStop(0, '#04120F');
  bg.addColorStop(1, '#071D19');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);

  // Halo detrás del horizonte del tablero
  const glow = ctx.createRadialGradient(ARENA_W / 2, BOARD_TOP_Y, 10, ARENA_W / 2, BOARD_TOP_Y, 190);
  glow.addColorStop(0, skin.glow + '30');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, ARENA_W, 130);

  // Esquinas del trapecio del tablero
  const tl = projectPoint(0, 0);
  const tr = projectPoint(GRID_COLS, 0);
  const bl = projectPoint(0, GRID_ROWS);
  const br = projectPoint(GRID_COLS, GRID_ROWS);

  // Base frontal extruida 3D del tablero (da sensación sólida de consola/mesa flotante)
  const slabDepth = 15;
  ctx.fillStyle = '#052E2B';
  ctx.beginPath();
  ctx.moveTo(bl.x, bl.groundY);
  ctx.lineTo(br.x, br.groundY);
  ctx.lineTo(br.x, br.groundY + slabDepth);
  ctx.lineTo(bl.x, bl.groundY + slabDepth);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = skin.retroBlock ? 'rgba(250, 204, 21, 0.28)' : borderGlow + '48';
  ctx.fillRect(bl.x, bl.groundY + slabDepth - 3, br.x - bl.x, 3);

  // Superficie del tablero
  const floorGrad = ctx.createLinearGradient(0, BOARD_TOP_Y, 0, BOARD_BOT_Y);
  floorGrad.addColorStop(0, skin.retroBlock ? '#1A240E' : '#09201B');
  floorGrad.addColorStop(1, skin.retroBlock ? '#263412' : '#0D2F27');
  ctx.fillStyle = floorGrad;
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.groundY);
  ctx.lineTo(tr.x, tr.groundY);
  ctx.lineTo(br.x, br.groundY);
  ctx.lineTo(bl.x, bl.groundY);
  ctx.closePath();
  ctx.fill();

  // Cuadrícula sutil en perspectiva (alternancia ajedrez tenue para lectura exacta de distancia!)
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      if ((r + c) % 2 === 0) continue;
      const p0 = projectPoint(c, r);
      const p1 = projectPoint(c + 1, r);
      const p2 = projectPoint(c + 1, r + 1);
      const p3 = projectPoint(c, r + 1);
      ctx.fillStyle = skin.retroBlock ? 'rgba(250, 204, 21, 0.045)' : 'rgba(255, 255, 255, 0.032)';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.groundY);
      ctx.lineTo(p1.x, p1.groundY);
      ctx.lineTo(p2.x, p2.groundY);
      ctx.lineTo(p3.x, p3.groundY);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Borde superior y laterales 2.5D: si es Clásico/Campaña = muro rojo biselado; si es Infinito = borde portal punteado cyan
  ctx.save();
  if (wallsKill) {
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#EF4444';
    ctx.shadowBlur = 8;
  } else {
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -time * 24;
  }
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.groundY);
  ctx.lineTo(tr.x, tr.groundY);
  ctx.lineTo(br.x, br.groundY);
  ctx.lineTo(bl.x, bl.groundY);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawWallCube3D(ctx, gx, gy, wallColor, topColor) {
  const p0 = projectPoint(gx + 0.08, gy + 0.08);
  const p1 = projectPoint(gx + 0.92, gy + 0.08);
  const p2 = projectPoint(gx + 0.92, gy + 0.92);
  const p3 = projectPoint(gx + 0.08, gy + 0.92);

  const h = 11 * p2.scale;

  // Sombra
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.moveTo(p0.x + 3, p0.groundY + 3);
  ctx.lineTo(p1.x + 3, p1.groundY + 3);
  ctx.lineTo(p2.x + 3, p2.groundY + 3);
  ctx.lineTo(p3.x + 3, p3.groundY + 3);
  ctx.closePath();
  ctx.fill();

  // Cara frontal del bloque 3D
  ctx.fillStyle = wallColor;
  ctx.beginPath();
  ctx.moveTo(p3.x, p3.groundY);
  ctx.lineTo(p2.x, p2.groundY);
  ctx.lineTo(p2.x, p2.groundY - h);
  ctx.lineTo(p3.x, p3.groundY - h);
  ctx.closePath();
  ctx.fill();

  // Tapa superior iluminada
  ctx.fillStyle = topColor;
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.groundY - h);
  ctx.lineTo(p1.x, p1.groundY - h);
  ctx.lineTo(p2.x, p2.groundY - h);
  ctx.lineTo(p3.x, p3.groundY - h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawFruitOrPowerup(ctx, item, skin, time) {
  const bob = 4 + Math.sin(time * 5 + item.x) * 2.5;
  const ground = projectPoint(item.x + 0.5, item.y + 0.5, 0);
  const pos = projectPoint(item.x + 0.5, item.y + 0.5, bob);
  const r = Math.max(4.5, pos.cellW * 0.38);

  // Sombra
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(ground.x, ground.groundY, r * 0.9, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  if (item.kind === 'bonus') {
    // Fruta Bonus Nokia dorada con halo pulsante
    ctx.save();
    ctx.fillStyle = '#FACC15';
    ctx.shadowColor = '#F59E0B';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y - r * 0.4, r * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawOutlinedText(ctx, '👑', pos.x, pos.y - r * 0.45, '#FFFFFF', Math.round(r * 1.35));
    return;
  }

  if (item.kind === 'shield' || item.kind === 'slow' || item.kind === 'magnet') {
    const col = item.kind === 'shield' ? '#38BDF8' : item.kind === 'slow' ? '#A855F7' : '#F59E0B';
    const icon = item.kind === 'shield' ? '💎' : item.kind === 'slow' ? '❄️' : '⚡';
    ctx.save();
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y - r * 0.4, r * 1.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawOutlinedText(ctx, icon, pos.x, pos.y - r * 0.42, '#FFFFFF', Math.round(r * 1.25));
    return;
  }

  // Manzana clásica (o píxel dorado en modo Nokia 3310 Gold)
  if (skin.retroBlock) {
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(pos.x - r * 0.75, pos.y - r * 1.1, r * 1.5, r * 1.4);
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(pos.x - r * 0.75, pos.y - r * 1.1, r * 1.5, r * 1.4);
  } else {
    const appleGrad = ctx.createRadialGradient(pos.x - r * 0.3, pos.y - r * 0.85, r * 0.15, pos.x, pos.y - r * 0.4, r);
    appleGrad.addColorStop(0, '#FCA5A5');
    appleGrad.addColorStop(0.45, '#EF4444');
    appleGrad.addColorStop(1, '#991B1B');
    ctx.fillStyle = appleGrad;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y - r * 0.4, r, 0, Math.PI * 2);
    ctx.fill();
    // Hojita verde
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.ellipse(pos.x + r * 0.25, pos.y - r * 1.42, r * 0.38, r * 0.2, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSnakeSegment25D(ctx, seg, idx, totalLen, state, skin, interp, time) {
  // Evita interpolar si acaba de cruzar un portal en modo Infinito
  const jumpedEdge = Math.abs(seg.x - seg.px) > 2 || Math.abs(seg.y - seg.py) > 2;
  const fx = jumpedEdge ? seg.x : seg.px + (seg.x - seg.px) * interp;
  const fy = jumpedEdge ? seg.y : seg.py + (seg.y - seg.py) * interp;

  const ground = projectPoint(fx + 0.5, fy + 0.5, 0);
  const zHeight = idx === 0 ? 5.5 : 4.2;
  const pos = projectPoint(fx + 0.5, fy + 0.5, zHeight);

  const taper = idx === 0 ? 1.06 : Math.max(0.58, 1 - (idx / Math.max(8, totalLen + 2)) * 0.36);
  const r = Math.max(4, pos.cellW * 0.42 * taper);

  // Sombra real proyectada en el piso
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.beginPath();
  ctx.ellipse(ground.x, ground.groundY + 1, r * 0.95, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  let fillA = idx === 0 ? skin.head : idx % 2 === 0 ? skin.bodyA : skin.bodyB;
  if (skin.prism) {
    const hue = (idx * 24 + time * 140) % 360;
    fillA = `hsl(${hue}, 88%, 60%)`;
  }

  if (skin.retroBlock) {
    // Bloques Nokia pixel-3D extruidos
    const w = r * 1.65;
    ctx.fillStyle = fillA;
    ctx.fillRect(pos.x - w / 2, pos.y - w / 2, w, w);
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(pos.x - w / 2, pos.y - w / 2, w, w);
  } else {
    // Esfera/cápsula 3D con brillo especular + escudo visual en cabeza
    ctx.save();
    if (state.turboActive && idx < 4) {
      ctx.shadowColor = skin.glow;
      ctx.shadowBlur = 10;
    }
    const g = ctx.createRadialGradient(pos.x - r * 0.32, pos.y - r * 0.35, r * 0.15, pos.x, pos.y, r);
    g.addColorStop(0, skin.belly);
    g.addColorStop(0.35, fillA);
    g.addColorStop(1, '#090D16');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Detalles de la cabeza (ojos mirando dirección, lengua bífida, escudo activo)
  if (idx === 0) {
    const dx = state.dir.x;
    const dy = state.dir.y;
    const eyeOff = r * 0.42;
    const e1x = pos.x + dx * r * 0.22 - dy * eyeOff;
    const e1y = pos.y + dy * r * 0.22 + dx * eyeOff;
    const e2x = pos.x + dx * r * 0.22 + dy * eyeOff;
    const e2y = pos.y + dy * r * 0.22 - dx * eyeOff;

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(e1x, e1y, r * 0.26, 0, Math.PI * 2);
    ctx.arc(e2x, e2y, r * 0.26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.arc(e1x + dx * 1.2, e1y + dy * 1.2, r * 0.13, 0, Math.PI * 2);
    ctx.arc(e2x + dx * 1.2, e2y + dy * 1.2, r * 0.13, 0, Math.PI * 2);
    ctx.fill();

    // Lengua bífida animada al acercarse a manzana o periódicamente
    if (Math.sin(time * 7) > 0.35 || state.nearFood) {
      const tx = pos.x + dx * (r + 5);
      const ty = pos.y + dy * (r + 5);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(pos.x + dx * (r * 0.8), pos.y + dy * (r * 0.8));
      ctx.lineTo(tx, ty);
      ctx.lineTo(tx + (dy ? 2.5 : dx * 2.5), ty + (dx ? 2.5 : dy * 2.5));
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - (dy ? 2.5 : -dx * 2.5), ty - (dx ? 2.5 : -dy * 2.5));
      ctx.stroke();
    }

    if (state.shieldCount > 0) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export function renderSnakeScene(ctx, state, skin, interp, time) {
  drawBoard25D(ctx, state, skin, time);

  // Recopilar todos los objetos 3D (muros, segmentos, frutas) para ordenarlos por profundidad Y real!
  const drawItems = [];

  state.walls.forEach(([wx, wy]) => {
    drawItems.push({ kind: 'wall', y: wy + 0.5, wx, wy });
  });

  state.foods.forEach((f) => {
    drawItems.push({ kind: 'food', y: f.y + 0.48, item: f });
  });

  for (let i = state.snake.length - 1; i >= 0; i--) {
    const seg = state.snake[i];
    const jumpedEdge = Math.abs(seg.x - seg.px) > 2 || Math.abs(seg.y - seg.py) > 2;
    const fy = jumpedEdge ? seg.y : seg.py + (seg.y - seg.py) * interp;
    drawItems.push({ kind: 'seg', y: fy + 0.52, seg, idx: i });
  }

  drawItems.sort((a, b) => a.y - b.y);
  drawItems.forEach((d) => {
    if (d.kind === 'wall') {
      drawWallCube3D(ctx, d.wx, d.wy, state.mazeWallColor, state.mazeTopColor);
    } else if (d.kind === 'food') {
      drawFruitOrPowerup(ctx, d.item, skin, time);
    } else {
      drawSnakeSegment25D(ctx, d.seg, d.idx, state.snake.length, state, skin, interp, time);
    }
  });

  // Partículas y textos flotantes (+50, ESCUDO!, BONUS!)
  state.particles.forEach((pt) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    if (pt.text) {
      drawOutlinedText(ctx, pt.text, pt.x, pt.y, pt.color || '#FACC15', pt.size || 12);
    } else {
      ctx.fillStyle = pt.color || '#34D399';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r || 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // Barra superior de tiempo para Fruta Bonus Nokia (si está activa)
  const bonus = state.foods.find((f) => f.kind === 'bonus');
  if (bonus) {
    const pct = Math.max(0, bonus.ttl / bonus.maxTtl);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.beginPath();
    ctx.roundRect(74, 10, ARENA_W - 148, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.roundRect(76, 12, (ARENA_W - 152) * pct, 12, 5);
    ctx.fill();
    drawOutlinedText(ctx, `👑 BONUS ${Math.ceil(bonus.ttl)}s`, ARENA_W / 2, 18.5, '#FFFFFF', 9);
  }
}
