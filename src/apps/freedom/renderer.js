/**
 * Motor gráfico 2.5D (Canvas) de GOLDEN FREEDOM 2086.
 * Dibuja escenarios parallax por nivel, piso en perspectiva (carriles Y), sombras por altura Z,
 * los 4 héroes paródicos, 4 vehículos/monturas, 5 arquetipos enemigos satíricos, rehenes POW,
 * destructibles, los 5 Jefes finales animados y ataques Especiales de pantalla completa.
 */

export const ARENA_W = 360;
export const ARENA_H = 390;
export const LANE_Y_MIN = 206;
export const LANE_Y_MAX = 374;

function drawOutlinedText(ctx, text, x, y, fill = '#FFFFFF', size = 11, align = 'center') {
  ctx.save();
  ctx.font = `900 ${size}px "Plus Jakarta Sans", Inter, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2.5, size * 0.28);
  ctx.strokeStyle = 'rgba(6, 8, 16, 0.94)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawSpeechTag(ctx, text, x, y, bg = '#FFFBEB', fg = '#0F172A') {
  ctx.save();
  ctx.font = '900 8px "Inter", sans-serif';
  const padX = 6;
  const w = Math.min(132, Math.max(40, ctx.measureText(text).width + padX * 2));
  const h = 15;
  const rx = Math.max(4, Math.min(ARENA_W - w - 4, x - w / 2));
  const ry = Math.max(6, y - h);

  ctx.fillStyle = bg;
  ctx.strokeStyle = '#090D16';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(rx, ry, w, h, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rx + w / 2, ry + h / 2 + 0.5, w - 6);
  ctx.restore();
}

export function drawStageBackdrop(ctx, stage, camX, time, escapeMode = false) {
  // 1. Cielo gradiente
  const skyGrad = ctx.createLinearGradient(0, 0, 0, LANE_Y_MIN);
  skyGrad.addColorStop(0, stage.skyTop);
  skyGrad.addColorStop(1, stage.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, ARENA_W, LANE_Y_MIN);

  // Halo de horizonte / Alarma en modo escape
  const horizonAlpha = escapeMode ? 0.35 + Math.sin(time * 12) * 0.2 : 0.26;
  ctx.fillStyle = escapeMode ? `rgba(239, 68, 68, ${horizonAlpha})` : stage.horizonGlow + '42';
  ctx.beginPath();
  ctx.ellipse(ARENA_W * 0.5, LANE_Y_MIN - 8, 220, 48, 0, Math.PI, 0);
  ctx.fill();

  // Sol / Luna / Disco Neón del fondo
  const sunX = ARENA_W * 0.72 - ((camX * 0.03) % 80);
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = escapeMode ? '#EF4444' : stage.horizonGlow;
  ctx.beginPath();
  ctx.arc(sunX, 74, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Siluetas Parallax Capa 1 (Edificios lejanos)
  const p1 = (camX * 0.18) % 90;
  ctx.fillStyle = 'rgba(8, 10, 20, 0.45)';
  for (let i = -1; i < 6; i++) {
    const bx = i * 90 - p1;
    const bh = 48 + ((Math.abs(i * 37 + stage.id * 13) % 5) * 14);
    ctx.fillRect(bx, LANE_Y_MIN - bh, 72, bh);
    // Ventanas tenues
    ctx.fillStyle = stage.horizonGlow + '28';
    for (let wy = LANE_Y_MIN - bh + 8; wy < LANE_Y_MIN - 14; wy += 12) {
      ctx.fillRect(bx + 10, wy, 10, 5);
      ctx.fillRect(bx + 28, wy, 10, 5);
      ctx.fillRect(bx + 46, wy, 10, 5);
    }
    ctx.fillStyle = 'rgba(8, 10, 20, 0.45)';
  }

  // 3. Elementos temáticos Capa 2 (0.45x)
  const p2 = (camX * 0.48) % 180;
  for (let i = -1; i < 4; i++) {
    const px = i * 180 - p2;
    if (stage.propTheme === 'customs') {
      // Arco metálico de Aduana
      ctx.fillStyle = '#334155';
      ctx.fillRect(px + 20, 76, 12, LANE_Y_MIN - 76);
      ctx.fillRect(px + 132, 76, 12, LANE_Y_MIN - 76);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(px + 16, 62, 132, 20);
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(px + 20, 64, 124, 3);
      drawOutlinedText(ctx, 'ADUANA 105%', px + 82, 73, '#FDE047', 8);
    } else if (stage.propTheme === 'studio') {
      // Reflectores y Aros LED
      ctx.strokeStyle = 'rgba(236, 72, 153, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(px + 86, 94, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.beginPath();
      ctx.moveTo(px + 86, 40);
      ctx.lineTo(px + 46, LANE_Y_MIN);
      ctx.lineTo(px + 126, LANE_Y_MIN);
      ctx.closePath();
      ctx.fill();
      drawOutlinedText(ctx, '● LIVE CENSURA', px + 86, 56, '#F472B6', 7);
    } else if (stage.propTheme === 'mint') {
      // Rodillos de Impresora Gigante
      ctx.fillStyle = '#14532D';
      ctx.fillRect(px + 30, 60, 108, LANE_Y_MIN - 60);
      const rot = (time * 3) % (Math.PI * 2);
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(px + 62, 112, 16, 0, Math.PI * 2);
      ctx.arc(px + 106, 112, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#052E16';
      ctx.lineWidth = 2;
      [62, 106].forEach((cx) => {
        ctx.beginPath();
        ctx.moveTo(cx, 112);
        ctx.lineTo(cx + Math.cos(rot) * 14, 112 + Math.sin(rot) * 14);
        ctx.stroke();
      });
      drawOutlinedText(ctx, 'BRRRR x1000', px + 84, 76, '#A7F3D0', 8);
    } else if (stage.propTheme === 'summit') {
      // Montañas nevadas + cartel Cumbre Verde
      ctx.fillStyle = '#1E3A5F';
      ctx.beginPath();
      ctx.moveTo(px, LANE_Y_MIN);
      ctx.lineTo(px + 75, 68);
      ctx.lineTo(px + 150, LANE_Y_MIN);
      ctx.fill();
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.moveTo(px + 75, 68);
      ctx.lineTo(px + 54, 96);
      ctx.lineTo(px + 96, 96);
      ctx.closePath();
      ctx.fill();
      drawOutlinedText(ctx, 'CUMBRE VIP', px + 75, 116, '#7DD3FC', 8);
    } else {
      // Columnas Palacio Consenso
      ctx.fillStyle = '#3F1D2B';
      ctx.fillRect(px + 28, 52, 18, LANE_Y_MIN - 52);
      ctx.fillRect(px + 122, 52, 18, LANE_Y_MIN - 52);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(px + 56, 56, 56, 44);
      drawOutlinedText(ctx, 'OMEGA', px + 84, 78, '#FACC15', 9);
    }
  }

  // 4. Piso 2.5D con perspectiva
  const groundGrad = ctx.createLinearGradient(0, LANE_Y_MIN - 6, 0, ARENA_H);
  groundGrad.addColorStop(0, stage.groundTop);
  groundGrad.addColorStop(1, stage.groundBottom);
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, LANE_Y_MIN - 6, ARENA_W, ARENA_H - (LANE_Y_MIN - 6));

  // Cordón superior luminoso
  ctx.fillStyle = stage.curbColor;
  ctx.fillRect(0, LANE_Y_MIN - 6, ARENA_W, 4);

  // Líneas de carriles horizontales tenues (depth guides)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  [240, 278, 316, 352].forEach((ly) => {
    ctx.beginPath();
    ctx.moveTo(0, ly);
    ctx.lineTo(ARENA_W, ly);
    ctx.stroke();
  });

  // Baldosas en perspectiva diagonal
  const tileOffset = camX % 48;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  for (let gx = -48; gx < ARENA_W + 64; gx += 48) {
    const topX = gx - tileOffset;
    const botX = topX - 34;
    ctx.beginPath();
    ctx.moveTo(topX, LANE_Y_MIN - 2);
    ctx.lineTo(botX, ARENA_H);
    ctx.stroke();
  }

  // Franjas de peligro si está por caer derrumbe en escapeMode
  if (escapeMode) {
    ctx.fillStyle = `rgba(239, 68, 68, ${0.12 + Math.sin(time * 16) * 0.08})`;
    ctx.fillRect(0, LANE_Y_MIN - 2, ARENA_W, ARENA_H - LANE_Y_MIN);
  }
}

export function drawHeroMount(ctx, p, hero, time) {
  const x = p.x;
  const y = p.y - p.z;

  // Sombra en el piso
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, 34, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(p.facing, 1);

  if (hero.id === 'lion') {
    // Tanque-León Dorado estilo SV-001 Metal Slug
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(-28, -14, 56, 18, 6);
    ctx.fill();
    // Orugas doradas
    ctx.fillStyle = '#D97706';
    for (let wx = -20; wx <= 20; wx += 13) {
      ctx.beginPath();
      ctx.arc(wx, -5, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Chasis principal
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-24, -34, 48, 22, 6);
    ctx.fill();
    ctx.stroke();
    // Cañón pesado
    ctx.fillStyle = '#334155';
    ctx.fillRect(16, -29, 22, 7);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(34, -30, 6, 9);
    // Cabina abierta con león crest
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-10, -44, 20, 12);
    drawOutlinedText(ctx, 'SV-LEÓN', -2, -22, '#090D16', 7);
  } else if (hero.id === 'architect') {
    // Planeador Azul flotante
    const hover = Math.sin(time * 8) * 3;
    ctx.translate(0, -10 + hover);
    ctx.fillStyle = '#0EA5E9';
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-30, 0);
    ctx.lineTo(36, -6);
    ctx.lineTo(14, 8);
    ctx.lineTo(-22, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-18, 9, 32, 3);
  } else if (hero.id === 'magnate') {
    // Cyber-Camioneta Angular low-poly
    ctx.fillStyle = '#94A3B8';
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-32, -8);
    ctx.lineTo(-28, -26);
    ctx.lineTo(6, -34);
    ctx.lineTo(34, -18);
    ctx.lineTo(32, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Ventana & Luz delantera
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.moveTo(-14, -22);
    ctx.lineTo(4, -30);
    ctx.lineTo(18, -21);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#E879F9';
    ctx.fillRect(26, -18, 8, 3);
    // Ruedas angulares
    [-19, 19].forEach((wx) => {
      ctx.fillStyle = '#090D16';
      ctx.beginPath();
      ctx.arc(wx, -6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#A855F7';
      ctx.beginPath();
      ctx.arc(wx, -6, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    // Limusina "La Bestia" blindada
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-34, -28, 68, 22, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(-20, -25, 38, 9);
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(30, -20, 6, 8);
    [-22, 22].forEach((wx) => {
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(wx, -5, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(wx, -5, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.restore();
}

export function drawHero(ctx, p, hero, time) {
  if (p.mountHp > 0) {
    drawHeroMount(ctx, p, hero, time);
    // Cabeza + rasgo distintivo del héroe asomando de la cabina
    ctx.save();
    ctx.translate(p.x, p.y - p.z - 28);
    ctx.scale(p.facing, 1);
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(0, -14, 6.5, 0, Math.PI * 2);
    ctx.fill();
    if (hero.id === 'lion') {
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.arc(-1, -16, 8, Math.PI * 0.85, Math.PI * 2.15);
      ctx.fill();
    } else if (hero.id === 'architect') {
      ctx.fillStyle = '#090D16';
      ctx.beginPath();
      ctx.arc(-1, -15, 7.8, Math.PI * 0.78, Math.PI * 2.15);
      ctx.fill();
    } else if (hero.id === 'magnate') {
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, -16, 7, 3);
    } else {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(-1, -16, 7, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(2, -17, 7, 2);
    }
    ctx.restore();
    return;
  }

  const x = p.x;
  const y = p.y;
  const z = p.z;
  const shadowScale = Math.max(0.45, 1 - z / 140);

  // Sombra
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 15 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y - z);

  // Parpadeo translúcido de invulnerabilidad (nunca oculta al héroe del todo)
  if (p.invuln > 0 && p.dashTimer <= 0 && Math.floor(time * 24) % 2 === 0) {
    ctx.globalAlpha = 0.58;
  }

  // Estela Phantom Dash (especialmente brillante con Arquitecto)
  if (p.dashTimer > 0) {
    ctx.save();
    ctx.globalAlpha = 0.38;
    ctx.fillStyle = hero.aura;
    ctx.beginPath();
    ctx.ellipse(-p.facing * 14, -22, 16, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Aviones de papel orbitando al Arquitecto Azul
  if (hero.id === 'architect') {
    for (let i = 0; i < 3; i++) {
      const ang = time * 3.8 + i * ((Math.PI * 2) / 3);
      const ox = Math.cos(ang) * 20;
      const oy = -24 + Math.sin(ang) * 7;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(ang + Math.PI / 2);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(5, 0);
      ctx.lineTo(-4, -3);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Corbata roja flotante para El Tycoon
  ctx.scale(p.facing, 1);

  const runSwing = p.isMoving && z < 2 ? Math.sin(time * 18) * 6 : 0;

  // Jetpack llamas para Magnate X en el aire
  if (hero.id === 'magnate' && z > 2) {
    ctx.fillStyle = '#E879F9';
    ctx.beginPath();
    ctx.moveTo(-11, -18);
    ctx.lineTo(-17, -4 + Math.sin(time * 35) * 4);
    ctx.lineTo(-6, -15);
    ctx.fill();
  }

  // Piernas animadas
  ctx.strokeStyle = hero.id === 'tycoon' ? '#1E3A8A' : hero.id === 'architect' ? '#111827' : '#1E293B';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -14);
  ctx.lineTo(-5 - runSwing, -2);
  ctx.moveTo(4, -14);
  ctx.lineTo(5 + runSwing, -2);
  ctx.stroke();

  // Botas / Zapatos
  ctx.fillStyle = '#090D16';
  ctx.fillRect(-9 - runSwing, -4, 8, 4.5);
  ctx.fillRect(1 + runSwing, -4, 8, 4.5);

  // Torso (campera/traje/hoodie según héroe)
  ctx.fillStyle = hero.accent;
  ctx.strokeStyle = hero.primary;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-10, -34, 20, 21, 5);
  ctx.fill();
  ctx.stroke();

  // Detalle distintivo en el pecho
  if (hero.id === 'lion') {
    // Cierre plateado campera cuero
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, -33, 2, 19);
  } else if (hero.id === 'architect') {
    // Logo avión azul en pecho
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(5, -24);
    ctx.lineTo(-3, -27);
    ctx.lineTo(-1, -21);
    ctx.closePath();
    ctx.fill();
  } else if (hero.id === 'magnate') {
    // Emblema X neón
    ctx.strokeStyle = '#E879F9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -28);
    ctx.lineTo(4, -20);
    ctx.moveTo(4, -28);
    ctx.lineTo(-4, -20);
    ctx.stroke();
  } else if (hero.id === 'tycoon') {
    // Corbata roja larga flotando
    const tieWave = Math.sin(time * 12) * 3;
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-1, -33);
    ctx.lineTo(4, -33);
    ctx.lineTo(6 - (p.isMoving ? 4 : 0), -11 + tieWave);
    ctx.lineTo(0 - (p.isMoving ? 5 : 0), -11 + tieWave);
    ctx.closePath();
    ctx.fill();
  }

  // Cabeza
  ctx.fillStyle = '#FDBA74';
  ctx.beginPath();
  ctx.arc(0, -42, 8.5, 0, Math.PI * 2);
  ctx.fill();

  // Pelo / Sombrero distintivo
  if (hero.id === 'lion') {
    // Melena rockstar leonina desordenada
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.arc(-2, -45, 10.5, Math.PI * 0.85, Math.PI * 2.15);
    ctx.fill();
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.moveTo(-9, -43);
    ctx.lineTo(-12, -37);
    ctx.lineTo(-5, -39);
    ctx.moveTo(3, -55);
    ctx.lineTo(10, -49);
    ctx.lineTo(4, -46);
    ctx.fill();
    // Patillas & ojos encendidos
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(3, -43, 3.5, 2.2);
  } else if (hero.id === 'architect') {
    // Capucha minimalista oscura + cabello oscuro lacio
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.arc(-1, -44, 10.2, Math.PI * 0.78, Math.PI * 2.15);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(3, -43, 3.5, 2);
  } else if (hero.id === 'magnate') {
    // Anteojos oscuros futuristas + pelo corto
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(0, -46, 8.8, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#020617';
    ctx.fillRect(-1, -44, 9, 3.5);
  } else {
    // Jopo dorado exagerado + gorra roja "FREE"
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.ellipse(2, -50, 10, 4.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(-1, -47, 8.8, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(3, -48, 9, 2.5);
  }

  // Arma activa O Ataque Cuerpo a Cuerpo!
  if (p.meleeTimer > 0) {
    ctx.save();
    if (hero.id === 'lion') {
      // Motosierra Dorada gigante vibrando con chispas
      const buzz = Math.sin(time * 55) * 1.6;
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(8, -28 + buzz, 12, 9);
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.roundRect(19, -27 + buzz, 24, 7, 3);
      ctx.fill();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2;
      ctx.strokeRect(19, -27 + buzz, 24, 7);
    } else if (hero.id === 'architect') {
      // Tajo binario AES-256
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(16, -24, 22, -0.9, 0.9);
      ctx.stroke();
    } else if (hero.id === 'magnate') {
      // Ráfaga "Not-A-Flamethrower"
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(12, -24);
      ctx.lineTo(44, -34 + Math.sin(time * 40) * 4);
      ctx.lineTo(44, -14 + Math.cos(time * 40) * 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#E879F9';
      ctx.beginPath();
      ctx.moveTo(12, -24);
      ctx.lineTo(30, -29);
      ctx.lineTo(30, -19);
      ctx.closePath();
      ctx.fill();
    } else {
      // Mazo Dorado gigante bajando con fuerza
      ctx.save();
      ctx.translate(16, -24);
      ctx.rotate((0.25 - p.meleeTimer) * 4);
      ctx.fillStyle = '#92400E';
      ctx.fillRect(0, -2, 22, 4);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(18, -10, 12, 20);
      ctx.restore();
    }
    ctx.restore();
  } else {
    // Arma equipada en mano
    const wColor =
      p.weapon === 'H' ? '#F59E0B' : p.weapon === 'S' ? '#FB923C' : p.weapon === 'R' ? '#EF4444' : p.weapon === 'L' ? '#38BDF8' : '#94A3B8';
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(6, -25, 16, 5.5);
    ctx.fillStyle = wColor;
    ctx.fillRect(14, -26, 11, 4.5);
  }

  ctx.restore();
}

export function drawEnemy(ctx, e, time) {
  const x = e.x;
  const y = e.y;
  const z = e.z || 0;
  const shadowScale = Math.max(0.45, 1 - z / 150);

  // Sombra
  ctx.fillStyle = e.kind === 'drone' ? 'rgba(239, 68, 68, 0.35)' : 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 14 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y - z);

  // Telegraph visual antes de disparar o embestir
  if (e.telegraph > 0) {
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -24, 17 + Math.sin(time * 24) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.scale(e.facing || -1, 1);

  if (e.kind === 'drone') {
    // Drone Fotomulta flotante
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-14, -14, 28, 15, 5);
    ctx.fill();
    ctx.stroke();
    // Hélices girando
    const blade = Math.sin(time * 36) * 10;
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14 - blade, -17);
    ctx.lineTo(-14 + blade, -17);
    ctx.moveTo(14 - blade, -17);
    ctx.lineTo(14 + blade, -17);
    ctx.stroke();
    // Lente roja cámara
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(4, -7, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.kind === 'gremlin') {
    // Duendecillo Recaudador (huye con orbe azul Golden Axe!)
    const hop = Math.abs(Math.sin(time * 16)) * 5;
    ctx.translate(0, -hop);
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.roundRect(-8, -22, 16, 18, 5);
    ctx.fill();
    // Bolsa gigante de energía azul en la espalda
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(-8, -16, 8, 0, Math.PI * 2);
    ctx.fill();
    // Sombrero de copa burocrático
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-9, -30, 18, 3);
    ctx.fillRect(-6, -39, 12, 9);
    // Ojos pillos
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(2, -18, 4, 3);
  } else {
    // Piernas animadas
    const walk = Math.sin(time * 12 + e.seed) * 4;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -13);
    ctx.lineTo(-5 - walk, -1);
    ctx.moveTo(4, -13);
    ctx.lineTo(5 + walk, -1);
    ctx.stroke();

    if (e.kind === 'streamer') {
      // Monopatín eléctrico con ruedas neón
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(-14, -4, 28, 3.5);
    }

    // Torso
    ctx.fillStyle = e.hurtFlash > 0 ? '#FFFFFF' : e.shirtColor;
    ctx.beginPath();
    ctx.roundRect(-9, -32, 18, 20, 4);
    ctx.fill();

    // Cabeza
    ctx.fillStyle = e.hurtFlash > 0 ? '#FFFFFF' : '#FDE68A';
    ctx.beginPath();
    ctx.arc(0, -40, 8, 0, Math.PI * 2);
    ctx.fill();

    if (e.kind === 'activist') {
      // Pelo neón puntiagudo + anteojos gruesos + megáfono rojo + vaso latte
      ctx.fillStyle = e.hairColor;
      ctx.beginPath();
      ctx.moveTo(-7, -44);
      ctx.lineTo(-4, -54);
      ctx.lineTo(1, -47);
      ctx.lineTo(6, -53);
      ctx.lineTo(8, -43);
      ctx.fill();
      ctx.fillStyle = '#090D16';
      ctx.fillRect(-1, -42, 8, 3.5);
      // Megáfono
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.moveTo(7, -26);
      ctx.lineTo(20, -32);
      ctx.lineTo(20, -20);
      ctx.closePath();
      ctx.fill();
      // Vaso café latte en la otra mano
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(-14, -27, 6, 8);
      ctx.fillStyle = '#92400E';
      ctx.fillRect(-14, -29, 6, 2.5);
    } else if (e.kind === 'streamer') {
      // Bufanda larga + Selfie Stick con aro de luz neón
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(-14, -31, 14, 4);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-4, -48, 10, 4);
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(15, -36, 7, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.kind === 'inspector') {
      // Casco Wi-Fi + Maletín escudo "105%"
      ctx.fillStyle = '#334155';
      ctx.fillRect(-9, -49, 18, 8);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -51, 5, Math.PI, 0);
      ctx.stroke();
      // Escudo maletín delantero
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(7, -34, 10, 26, 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();

  // Mini barra de vida sobre el enemigo si fue golpeado
  if (e.hp < e.maxHp && e.hp > 0) {
    const bw = 24;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(x - bw / 2, y - z - 58, bw, 3.5);
    ctx.fillStyle = e.kind === 'gremlin' ? '#38BDF8' : '#EF4444';
    ctx.fillRect(x - bw / 2, y - z - 58, bw * Math.max(0, e.hp / e.maxHp), 3.5);
  }
}

export function drawPowAndProps(ctx, item, time) {
  ctx.save();
  if (item.kind === 'crate' || item.kind === 'barricade' || item.kind === 'server') {
    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(item.x, item.y + 3, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (item.kind === 'crate') {
      const bob = Math.sin(time * 5 + item.x) * 1.5;
      ctx.fillStyle = '#B45309';
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(item.x - 13, item.y - 26 + bob, 26, 24, 4);
      ctx.fill();
      ctx.stroke();
      drawOutlinedText(ctx, `[${item.drop || 'H'}]`, item.x, item.y - 14 + bob, '#FEF08A', 10);
    } else if (item.kind === 'server') {
      ctx.fillStyle = '#1E1B4B';
      ctx.strokeStyle = '#EC4899';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(item.x - 14, item.y - 42, 28, 40, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = Math.floor(time * 8) % 2 === 0 ? '#22D3EE' : '#F43F5E';
      ctx.fillRect(item.x - 8, item.y - 34, 16, 4);
      ctx.fillRect(item.x - 8, item.y - 24, 16, 4);
      drawOutlinedText(ctx, 'CENSURA', item.x, item.y - 11, '#F9A8D4', 6.5);
    } else {
      ctx.fillStyle = '#78350F';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(item.x - 15, item.y - 28, 30, 26, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(item.x - 13, item.y - 20, 26, 4);
    }
  } else if (item.kind === 'pow') {
    // Emprendedor prisionero atado
    const hop = item.rescued ? 0 : Math.abs(Math.sin(time * 4 + item.x)) * 2.5;
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(item.x, item.y + 3, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.roundRect(item.x - 8, item.y - 30 - hop, 16, 22, 4);
    ctx.fill();
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(item.x, item.y - 37 - hop, 7, 0, Math.PI * 2);
    ctx.fill();
    if (!item.rescued) {
      // Soga blanca
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2;
      ctx.strokeRect(item.x - 9, item.y - 24 - hop, 18, 6);
      drawSpeechTag(ctx, '¡AYUDA! POW', item.x, item.y - 48 - hop, '#FEF08A', '#0F172A');
    } else {
      drawSpeechTag(ctx, item.shout || '¡GRACIAS!', item.x, item.y - 48, '#A7F3D0', '#064E3B');
    }
  } else if (item.kind === 'pickup') {
    // Caja / Orbe azul / Botiquín en el piso
    const bob = Math.sin(time * 7 + item.x) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(item.x, item.y + 3, 10, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (item.subType === 'blue_orb') {
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(item.x, item.y - 12 + bob, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawOutlinedText(ctx, '⚡', item.x, item.y - 11.5 + bob, '#FFFFFF', 9);
    } else if (item.subType === 'medkit') {
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(item.x - 10, item.y - 19 + bob, 20, 15, 3);
      ctx.fill();
      ctx.stroke();
      drawOutlinedText(ctx, '+', item.x, item.y - 11 + bob, '#10B981', 12);
    } else if (item.subType === 'coin') {
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(item.x, item.y - 11 + bob, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawOutlinedText(ctx, '$', item.x, item.y - 10.5 + bob, '#78350F', 8.5);
    } else {
      // Caja de arma pesada [H] / [S] / [R] / [L]
      const col =
        item.subType === 'H' ? '#F59E0B' : item.subType === 'S' ? '#FB923C' : item.subType === 'R' ? '#EF4444' : '#38BDF8';
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(item.x - 11, item.y - 20 + bob, 22, 16, 4);
      ctx.fill();
      ctx.stroke();
      drawOutlinedText(ctx, item.subType, item.x, item.y - 11.5 + bob, col, 10.5);
    }
  }
  ctx.restore();
}

export function drawBoss(ctx, boss, time) {
  if (!boss || boss.hp <= 0) return;

  ctx.save();
  const bx = boss.x;
  const by = boss.y;
  const bz = boss.z || 0;

  // Z-Telegraphs en el piso (bombas VIP, láser Shadowban, golpes Omega)
  if (Array.isArray(boss.hazards)) {
    boss.hazards.forEach((hz) => {
      const pulse = 0.35 + Math.sin(time * 22) * 0.25;
      ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 1.5;
      if (hz.shape === 'lane') {
        ctx.fillRect(0, hz.y - 14, ARENA_W, 28);
        drawOutlinedText(ctx, hz.label || '¡PELIGRO SHADOWBAN!', ARENA_W * 0.45, hz.y, '#FEF08A', 9);
      } else {
        ctx.beginPath();
        ctx.ellipse(hz.x, hz.y, hz.r || 22, (hz.r || 22) * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    });
  }

  // Sombra
  ctx.fillStyle = 'rgba(0,0,0,0.52)';
  ctx.beginPath();
  ctx.ellipse(bx, by + 6, 46, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(bx, by - bz);

  if (boss.id === 'tax_truck') {
    // Camión Blindado Caja Registradora
    ctx.fillStyle = boss.hurtFlash > 0 ? '#FFFFFF' : '#334155';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-48, -68, 96, 56, 8);
    ctx.fill();
    ctx.stroke();
    // Visor recibo verde/rojo
    ctx.fillStyle = boss.phase === 2 ? '#EF4444' : '#10B981';
    ctx.fillRect(-34, -56, 52, 16);
    drawOutlinedText(ctx, boss.phase === 2 ? 'EMBARGO!' : '105% IVA', -8, -48, '#FFFFFF', 9);
    // Ojo escáner rojo
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(-40, -30, 7, 0, Math.PI * 2);
    ctx.fill();
    // Ruedas enormes
    [-28, 6, 32].forEach((wx) => {
      ctx.fillStyle = '#090D16';
      ctx.beginPath();
      ctx.arc(wx, -8, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(wx, -8, 5, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (boss.id === 'hologram_4k') {
    // Aro LED Gigante + Silueta Holograma 4K
    const pulse = Math.sin(time * 5) * 4;
    ctx.strokeStyle = boss.hurtFlash > 0 ? '#FFFFFF' : '#EC4899';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -48 + pulse, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -48 + pulse, 32, 0, Math.PI * 2);
    ctx.stroke();
    // Silueta holográfica interior
    ctx.fillStyle = boss.hurtFlash > 0 ? '#FFFFFF' : 'rgba(236, 72, 153, 0.72)';
    ctx.beginPath();
    ctx.roundRect(-14, -52 + pulse, 28, 34, 8);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -64 + pulse, 12, 0, Math.PI * 2);
    ctx.fill();
    drawOutlinedText(ctx, '4K CANCEL', 0, -34 + pulse, '#E0F2FE', 8.5);
  } else if (boss.id === 'printer_9000') {
    // Impresora Suprema 9000
    const shake = boss.phase === 2 ? Math.sin(time * 40) * 3 : 0;
    ctx.fillStyle = boss.hurtFlash > 0 ? '#FFFFFF' : boss.phase === 2 ? '#7F1D1D' : '#064E3B';
    ctx.strokeStyle = boss.phase === 2 ? '#EF4444' : '#34D399';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-48 + shake, -78, 96, 72, 7);
    ctx.fill();
    ctx.stroke();
    // Rodillos giratorios
    const spin = time * (boss.phase === 2 ? 11 : 5);
    [-22, 22].forEach((rx) => {
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(rx + shake, -38, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#090D16';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(rx + shake, -38);
      ctx.lineTo(rx + shake + Math.cos(spin) * 14, -38 + Math.sin(spin) * 14);
      ctx.stroke();
    });
    drawOutlinedText(ctx, boss.phase === 2 ? 'HIPERINFLACIÓN!' : 'BRRRR 9000', shake, -64, '#FEF08A', 9);
  } else if (boss.id === 'vip_jet') {
    // Jet Privado del Comité (Hi-Do estilo)
    const bob = Math.sin(time * 4) * 5;
    ctx.translate(0, bob);
    ctx.fillStyle = boss.hurtFlash > 0 ? '#FFFFFF' : '#E2E8F0';
    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-58, -14);
    ctx.lineTo(-10, -28);
    ctx.lineTo(54, -22);
    ctx.lineTo(44, -4);
    ctx.lineTo(-42, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cabina verde VIP
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-38, -21, 20, 8);
    // Cola alta
    ctx.fillStyle = '#16A34A';
    ctx.beginPath();
    ctx.moveTo(28, -22);
    ctx.lineTo(52, -48);
    ctx.lineTo(56, -20);
    ctx.closePath();
    ctx.fill();
    // Rotores dobles
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = 2.5;
    const rW = Math.sin(time * 48) * 26;
    ctx.beginPath();
    ctx.moveTo(-20 - rW, -32);
    ctx.lineTo(-20 + rW, -32);
    ctx.moveTo(22 - rW, -32);
    ctx.lineTo(22 + rW, -32);
    ctx.stroke();
    drawOutlinedText(ctx, 'COMITÉ VIP', 0, -12, '#065F46', 8);
  } else {
    // Jefe Final: El Gran Colectivo Omega
    ctx.fillStyle = boss.hurtFlash > 0 ? '#FFFFFF' : '#450A0A';
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-50, -90, 100, 84, 10);
    ctx.fill();
    ctx.stroke();
    // Núcleo expuesto en Fase 2
    ctx.fillStyle = boss.phase === 2 ? '#EF4444' : '#334155';
    ctx.beginPath();
    ctx.arc(0, -48, 22, 0, Math.PI * 2);
    ctx.fill();
    if (boss.phase === 2) {
      // 4 escudos rotando
      const labels = ['SUBSIDIO', 'CUPO', 'MULTA', 'CEPO'];
      for (let i = 0; i < 4; i++) {
        const ang = time * 2.2 + (i * Math.PI) / 2;
        const sx = Math.cos(ang) * 42;
        const sy = -48 + Math.sin(ang) * 28;
        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(sx - 18, sy - 7, 36, 14, 4);
        ctx.fill();
        ctx.stroke();
        drawOutlinedText(ctx, labels[i], sx, sy + 0.5, '#FDE047', 6.5);
      }
    } else {
      // Brazo Martillo + Sensor Láser
      ctx.fillStyle = '#B91C1C';
      ctx.fillRect(-62, -62 + Math.sin(time * 7) * 8, 16, 36);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-66, -32 + Math.sin(time * 7) * 8, 24, 14);
    }
    drawOutlinedText(ctx, 'OMEGA', 0, -78, '#FACC15', 10);
  }

  ctx.restore();
}

export function drawBulletsAndParticles(ctx, bullets, particles, heroBullets, specialFx, hero, time) {
  // Balas del héroe
  heroBullets.forEach((b) => {
    ctx.save();
    ctx.translate(b.x, b.y - (b.z || 0));
    if (b.kind === 'rocket') {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.roundRect(-8, -3.5, 16, 7, 3);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-12, -2, 5, 4);
    } else if (b.kind === 'laser') {
      ctx.fillStyle = '#38BDF8';
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 8;
      ctx.fillRect(-18, -2.5, 36, 5);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-16, -1, 32, 2);
    } else if (b.kind === 'paper') {
      // Avión de papel azul supersónico del Arquitecto
      ctx.scale(b.vx >= 0 ? 1 : -1, 1);
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-7, -5);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = b.color || '#FACC15';
      ctx.beginPath();
      ctx.ellipse(0, 0, b.big ? 6 : 4.5, b.big ? 3.5 : 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-2, -1, 4, 2);
    }
    ctx.restore();
  });

  // Proyectiles enemigos
  bullets.forEach((b) => {
    ctx.save();
    ctx.translate(b.x, b.y - (b.z || 0));
    if (b.kind === 'sonic') {
      ctx.strokeStyle = '#EC4899';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 6 + Math.sin(time * 18) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (b.kind === 'bomb') {
      ctx.fillStyle = '#22C55E';
      ctx.strokeStyle = '#052E16';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawOutlinedText(ctx, '%', 0, 0.5, '#FEF08A', 8);
    } else if (b.kind === 'bill') {
      ctx.fillStyle = '#34D399';
      ctx.strokeStyle = '#064E3B';
      ctx.lineWidth = 1;
      ctx.fillRect(-6, -3.5, 12, 7);
      ctx.strokeRect(-6, -3.5, 12, 7);
    } else {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // Especiales de pantalla completa (Golden Axe vibe!)
  if (specialFx && specialFx.timer > 0) {
    const tNorm = specialFx.timer / 1.15;
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, tNorm * 1.1);
    if (hero.id === 'lion') {
      // Rayos dorados ¡AFUERA!
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      for (let i = 0; i < 6; i++) {
        const lx = ((i * 67 + Math.floor(time * 240)) % ARENA_W);
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx - 18, 90);
        ctx.lineTo(lx + 14, 180);
        ctx.lineTo(lx - 8, ARENA_H);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      drawOutlinedText(ctx, '⚡ ¡AFUERA! ⚡', ARENA_W / 2, 110, '#FACC15', 22);
    } else if (hero.id === 'architect') {
      // Lluvia binaria + aviones cyan
      ctx.fillStyle = 'rgba(14, 165, 233, 0.24)';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      for (let i = 0; i < 16; i++) {
        const px = (i * 29 + (1 - tNorm) * 420) % (ARENA_W + 40) - 20;
        const py = 40 + ((i * 53) % 210);
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(px + 12, py);
        ctx.lineTo(px - 8, py - 5);
        ctx.lineTo(px - 8, py + 5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawOutlinedText(ctx, '✈️ PROTOCOLO PRIVADO ✈️', ARENA_W / 2, 110, '#7DD3FC', 18);
    } else if (hero.id === 'magnate') {
      // 5 Cohetes orbitales + Shiba relámpago
      ctx.fillStyle = 'rgba(168, 85, 247, 0.24)';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      for (let i = 0; i < 5; i++) {
        const rx = 44 + i * 68;
        ctx.fillStyle = 'rgba(232, 121, 249, 0.45)';
        ctx.fillRect(rx - 10, 0, 20, ARENA_H);
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.roundRect(rx - 7, 130 + (1 - tNorm) * 80, 14, 34, 6);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawOutlinedText(ctx, '🚀 MISIÓN MARTE 🚀', ARENA_W / 2, 106, '#F0ABFC', 20);
    } else {
      // Torre dorada aplastante + monedas
      ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      const dropY = Math.min(0, (tNorm - 0.8) * 260);
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 3;
      ctx.fillRect(ARENA_W / 2 - 44, 30 + dropY, 88, 220);
      ctx.strokeRect(ARENA_W / 2 - 44, 30 + dropY, 88, 220);
      ctx.globalAlpha = 1;
      drawOutlinedText(ctx, '🦅 MEGA-TORRE 🦅', ARENA_W / 2, 112, '#FEF08A', 20);
    }
    ctx.restore();
  }

  // Partículas, casquillos dorados y popups de texto
  particles.forEach((pt) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    if (pt.text) {
      drawOutlinedText(ctx, pt.text, pt.x, pt.y, pt.color || '#FACC15', pt.size || 11);
    } else if (pt.casing) {
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.life * 22);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-2, -1, 4, 2);
    } else {
      ctx.fillStyle = pt.color || '#F59E0B';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r || 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
}
