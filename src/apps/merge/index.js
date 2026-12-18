/**
 * App #20 de F3nix Hub: 🪐 COSMOS MERGE 2.5D — Alquimia Estelar (Estilo Suika Game 2.5D).
 * - Motor propio de físicas circulares con gravedad, rebote amortiguado, sub-stepping x4 y fusión al contacto.
 * - 10 niveles cósmicos (Asteroide -> Luna -> Mercurio -> Marte -> Tierra -> Neptuno -> Saturno -> Júpiter -> Sol -> Supernova Fénix).
 * - Monetización: 4 Packs de Skins (Planetas, Gemas, Cripto, Supernova PRO), 🎬 Sacudir Cápsula,
 *   🎬 Rayo Destructor, 🎬 Revivir vaciando tercio superior, 🎬 x2 Coins y Ranking Global | Grupo.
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
const H = 470;
const BOX_L = 18;
const BOX_R = W - 18;
const BOX_TOP = 64;
const BOX_BOT = H - 18;
const DANGER_Y = 104;

const SKINS = [
  { id: 'cosmos', name: 'Planetas 2.5D', short: 'Planetas', tag: 'Gratis', priceCoins: 0, proFree: true, accent: '#A855F7', labels: ['☄️', '🌙', '🪨', '🔴', '🌍', '🔵', '🪐', '🟠', '☀️', '🔥'] },
  { id: 'crystals', name: 'Gemas Alquimia', short: 'Gemas 3D', tag: '200 ⚡', priceCoins: 200, proFree: true, accent: '#22D3EE', labels: ['🔹', '🔸', '💚', '💜', '💙', '💎', '👑', '💠', '🌟', '🔥'] },
  { id: 'crypto', name: 'Monedas Cripto', short: 'Cripto', tag: '350 ⚡', priceCoins: 350, proFree: true, accent: '#FACC15', labels: ['¢', 'Ð', 'Ł', '◎', 'Ξ', '₮', '₿', '🏆', '💎', '🔥'] },
  { id: 'fenix_solar', name: 'Supernova PRO', short: 'Supernova', tag: '650 ⚡ · PRO', priceCoins: 650, proFree: true, accent: '#F97316', labels: ['✨', '⚡', '☄️', '🌋', '🌀', '💠', '🪐', '🌟', '☀️', '🦅'] },
];

const TIERS = [
  { name: 'Asteroide', r: 15, cA: '#CBD5E1', cB: '#475569', pts: 10 },
  { name: 'Luna', r: 20, cA: '#F8FAFC', cB: '#64748B', pts: 25 },
  { name: 'Mercurio', r: 25, cA: '#FDE68A', cB: '#B45309', pts: 55 },
  { name: 'Marte', r: 31, cA: '#FCA5A5', cB: '#B91C1C', pts: 110 },
  { name: 'Tierra', r: 37, cA: '#38BDF8', cB: '#15803D', pts: 210 },
  { name: 'Neptuno', r: 44, cA: '#818CF8', cB: '#1E3A8A', pts: 380 },
  { name: 'Saturno', r: 51, cA: '#FDE047', cB: '#A16207', pts: 650, rings: true },
  { name: 'Júpiter', r: 59, cA: '#FB923C', cB: '#9A3412', pts: 1050 },
  { name: 'Sol', r: 67, cA: '#FEF08A', cB: '#EA580C', pts: 1700, glow: true },
  { name: 'Supernova Fénix', r: 75, cA: '#F472B6', cB: '#7E22CE', pts: 3000, glow: true, rings: true },
];

export function mountMergeApp(container, ctx) {
  let mode = 'menu'; // menu | play | gameover
  let lbScope = 'global';
  let leaderboard = [];
  let groupLeaderboard = [];
  let hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
  let unmounted = false;
  let rafId = null;
  let lastTs = 0;
  let lastRunResult = null;
  let revivesUsed = 0;

  let m = null;

  function activeSkin() {
    const id = ctx.state.profile?.mergeSkin || 'cosmos';
    return SKINS.find((s) => s.id === id) || SKINS[0];
  }

  function isSkinUnlocked(sk) {
    const p = ctx.state.profile || {};
    if (sk.priceCoins === 0 || (p.isPro && sk.proFree)) return true;
    return Array.isArray(p.mergeUnlocked) && p.mergeUnlocked.includes(sk.id);
  }

  function randomDropTier() {
    return Math.floor(Math.random() * 5); // 0..4
  }

  function startRun() {
    soundEngine.unlock();
    soundEngine.play('go');
    triggerHaptic('medium');
    m = {
      score: 0,
      maxTier: 0,
      merges: 0,
      aimX: W / 2,
      curTier: randomDropTier(),
      nextTier: randomDropTier(),
      dropCd: 0,
      dangerTimer: 0,
      bodies: [],
      particles: [],
      floats: [],
      shake: 0,
      stars: Array.from({ length: 28 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 0.8 + Math.random() * 1.4,
      })),
    };
    revivesUsed = 0;
    lastRunResult = null;
    mode = 'play';
    render();
    startLoop();
  }

  function spawnBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 130;
      m.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        r: 2 + Math.random() * 3,
        life: 0.45,
        maxLife: 0.45,
      });
    }
  }

  function spawnFloat(x, y, text, color = '#FACC15') {
    m.floats.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
  }

  function dropCurrentBody() {
    if (!m || mode !== 'play' || m.dropCd > 0) return;
    const t = TIERS[m.curTier];
    const x = Math.max(BOX_L + t.r + 2, Math.min(BOX_R - t.r - 2, m.aimX));
    m.bodies.push({
      id: Math.random(),
      tier: m.curTier,
      r: t.r,
      x,
      y: BOX_TOP + 12,
      vx: (Math.random() - 0.5) * 14,
      vy: 35,
      age: 0,
    });
    m.curTier = m.nextTier;
    m.nextTier = randomDropTier();
    m.dropCd = 0.42;
    soundEngine.play('card');
    triggerHaptic('light');
    syncHud();
  }

  function stepPhysics(dt) {
    if (!m || mode !== 'play') return;
    if (m.dropCd > 0) m.dropCd = Math.max(0, m.dropCd - dt);
    if (m.shake > 0) m.shake = Math.max(0, m.shake - dt);

    const subSteps = 4;
    const sdt = dt / subSteps;

    for (let step = 0; step < subSteps; step += 1) {
      for (const b of m.bodies) {
        b.age += sdt;
        b.vy += 680 * sdt;
        b.vx *= 0.996;
        b.vy *= 0.998;
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;

        if (b.x - b.r < BOX_L) {
          b.x = BOX_L + b.r;
          b.vx = Math.abs(b.vx) * 0.32;
        } else if (b.x + b.r > BOX_R) {
          b.x = BOX_R - b.r;
          b.vx = -Math.abs(b.vx) * 0.32;
        }
        if (b.y + b.r > BOX_BOT) {
          b.y = BOX_BOT - b.r;
          b.vy = -Math.abs(b.vy) * 0.22;
          b.vx *= 0.9;
        }
      }

      // Colisiones círculo-círculo y fusiones!
      const mergedIds = new Set();
      const newBodies = [];

      for (let i = 0; i < m.bodies.length; i += 1) {
        const a = m.bodies[i];
        if (mergedIds.has(a.id)) continue;
        for (let j = i + 1; j < m.bodies.length; j += 1) {
          const b = m.bodies[j];
          if (mergedIds.has(b.id)) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const minDist = a.r + b.r;

          if (dist < minDist) {
            if (a.tier === b.tier && a.tier < TIERS.length - 1) {
              // ¡FUSIÓN CÓSMICA!
              mergedIds.add(a.id);
              mergedIds.add(b.id);
              const nextTier = a.tier + 1;
              const spec = TIERS[nextTier];
              const mx = Math.max(BOX_L + spec.r, Math.min(BOX_R - spec.r, (a.x + b.x) / 2));
              const my = Math.min(BOX_BOT - spec.r, (a.y + b.y) / 2);
              newBodies.push({
                id: Math.random(),
                tier: nextTier,
                r: spec.r,
                x: mx,
                y: my,
                vx: (a.vx + b.vx) * 0.3,
                vy: -55,
                age: 0.4,
              });
              m.score += spec.pts;
              m.merges += 1;
              m.maxTier = Math.max(m.maxTier, nextTier);
              m.shake = Math.min(0.35, 0.1 + nextTier * 0.025);
              soundEngine.play(nextTier >= 6 ? 'powerup' : 'coin');
              triggerHaptic(nextTier >= 6 ? 'heavy' : 'light');
              spawnBurst(mx, my, spec.cA, 10 + nextTier);
              spawnFloat(mx, my - spec.r * 0.4, `+${spec.pts} ${spec.name}!`, spec.cA);
              if (nextTier === TIERS.length - 1) launchConfetti({ particleCount: 55 });
              syncHud();
              break;
            } else {
              // Separación elástica estable
              const overlap = (minDist - dist) * 0.52;
              const nx = dx / dist;
              const ny = dy / dist;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;

              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const velAlongNormal = rvx * nx + rvy * ny;
              if (velAlongNormal < 0) {
                const imp = -1.16 * velAlongNormal * 0.5;
                a.vx -= imp * nx;
                a.vy -= imp * ny;
                b.vx += imp * nx;
                b.vy += imp * ny;
              }
            }
          }
        }
      }

      if (mergedIds.size > 0) {
        m.bodies = m.bodies.filter((it) => !mergedIds.has(it.id)).concat(newBodies);
      }
    }

    // Chequeo de línea roja de desborde (solo cuerpos asentados con age > 1.1s)
    const overflowing = m.bodies.some((b) => b.age > 1.1 && b.y - b.r < DANGER_Y);
    if (overflowing) {
      m.dangerTimer += dt;
      if (m.dangerTimer >= 1.9) {
        finishGame();
        return;
      }
    } else {
      m.dangerTimer = Math.max(0, m.dangerTimer - dt * 2);
    }

    for (let i = m.particles.length - 1; i >= 0; i -= 1) {
      const pt = m.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) m.particles.splice(i, 1);
    }
    for (let i = m.floats.length - 1; i >= 0; i -= 1) {
      const ft = m.floats[i];
      ft.y -= 32 * dt;
      ft.life -= dt;
      if (ft.life <= 0) m.floats.splice(i, 1);
    }
  }

  function drawPlanet25D(c2d, x, y, tierIdx, skin, alpha = 1) {
    const spec = TIERS[tierIdx];
    const r = spec.r;
    c2d.save();
    c2d.globalAlpha = alpha;

    if (spec.glow) {
      c2d.shadowColor = spec.cA;
      c2d.shadowBlur = 14;
    }

    const grad = c2d.createRadialGradient(x - r * 0.32, y - r * 0.34, r * 0.12, x, y, r);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.26, spec.cA);
    grad.addColorStop(1, spec.cB);

    c2d.fillStyle = grad;
    c2d.beginPath();
    c2d.arc(x, y, r, 0, Math.PI * 2);
    c2d.fill();

    if (spec.rings) {
      c2d.strokeStyle = 'rgba(254, 240, 138, 0.72)';
      c2d.lineWidth = 3.2;
      c2d.beginPath();
      c2d.ellipse(x, y, r * 1.32, r * 0.32, -0.25, 0, Math.PI * 2);
      c2d.stroke();
    }

    c2d.shadowBlur = 0;
    c2d.font = `${Math.max(12, Math.round(r * 0.72))}px sans-serif`;
    c2d.textAlign = 'center';
    c2d.textBaseline = 'middle';
    c2d.fillStyle = '#FFFFFF';
    c2d.fillText(skin.labels[tierIdx] || '🪐', x, y + 1);
    c2d.restore();
  }

  function renderCanvas() {
    const canvas = container.querySelector('#mg-canvas');
    if (!canvas || !m) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    const c2d = canvas.getContext('2d');
    const skin = activeSkin();

    c2d.save();
    c2d.scale(dpr, dpr);
    if (m.shake > 0) c2d.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);

    // Espacio profundo + estrellas
    const bg = c2d.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070516');
    bg.addColorStop(1, '#120A2A');
    c2d.fillStyle = bg;
    c2d.fillRect(0, 0, W, H);
    c2d.fillStyle = 'rgba(255,255,255,0.45)';
    m.stars.forEach((st) => {
      c2d.beginPath();
      c2d.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      c2d.fill();
    });

    // Cápsula de vidrio 2.5D
    c2d.fillStyle = 'rgba(15, 10, 38, 0.72)';
    c2d.beginPath();
    c2d.roundRect(BOX_L, BOX_TOP, BOX_R - BOX_L, BOX_BOT - BOX_TOP, 14);
    c2d.fill();
    c2d.strokeStyle = skin.accent + '88';
    c2d.lineWidth = 2.5;
    c2d.stroke();

    // Línea de desborde
    c2d.save();
    c2d.strokeStyle = m.dangerTimer > 0.2 ? '#EF4444' : 'rgba(244, 63, 94, 0.38)';
    c2d.lineWidth = m.dangerTimer > 0.2 ? 2.6 : 1.4;
    c2d.setLineDash([6, 6]);
    c2d.beginPath();
    c2d.moveTo(BOX_L + 6, DANGER_Y);
    c2d.lineTo(BOX_R - 6, DANGER_Y);
    c2d.stroke();
    c2d.restore();

    // Guía láser y planeta en espera arriba
    if (m.dropCd <= 0.05) {
      const curSpec = TIERS[m.curTier];
      const cx = Math.max(BOX_L + curSpec.r + 2, Math.min(BOX_R - curSpec.r - 2, m.aimX));
      c2d.save();
      c2d.strokeStyle = 'rgba(255,255,255,0.22)';
      c2d.setLineDash([4, 5]);
      c2d.beginPath();
      c2d.moveTo(cx, BOX_TOP + 22);
      c2d.lineTo(cx, BOX_BOT - 4);
      c2d.stroke();
      c2d.restore();
      drawPlanet25D(c2d, cx, BOX_TOP - 14, m.curTier, skin, 0.95);
    }

    // Cuerpos celestes con físicas
    m.bodies.forEach((b) => drawPlanet25D(c2d, b.x, b.y, b.tier, skin, 1));

    // Partículas & textos
    m.particles.forEach((pt) => {
      c2d.save();
      c2d.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      c2d.fillStyle = pt.color;
      c2d.beginPath();
      c2d.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      c2d.fill();
      c2d.restore();
    });
    m.floats.forEach((ft) => {
      c2d.save();
      c2d.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      c2d.font = '900 13px "Plus Jakarta Sans", Inter, sans-serif';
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

  function startLoop() {
    stopLoop();
    lastTs = performance.now();
    const tick = (now) => {
      if (unmounted || mode !== 'play') return;
      const dt = Math.min(0.04, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      stepPhysics(dt);
      if (mode === 'play') renderCanvas();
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
    if (!m) return;
    const sc = container.querySelector('#mg-hud-score');
    const nx = container.querySelector('#mg-hud-next');
    const maxEl = container.querySelector('#mg-hud-max');
    if (sc) sc.textContent = formatNum(m.score);
    if (nx) nx.textContent = `${activeSkin().labels[m.nextTier]} ${TIERS[m.nextTier].name}`;
    if (maxEl) maxEl.textContent = TIERS[m.maxTier].name;
  }

  async function finishGame() {
    stopLoop();
    soundEngine.play('crash');
    triggerHaptic('error');
    mode = 'gameover';
    render();

    const pName = ctx.getPlayerName ? ctx.getPlayerName() : 'Jugador';
    try {
      const res = await api.submitArcadeRun('merge', {
        score: m.score,
        waveOrLevel: m.maxTier + 1,
        detail: `Máx: ${TIERS[m.maxTier].name}`,
        skinId: activeSkin().id,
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
      const res = await api.getArcadeToday('merge', ctx.state.tgCtx?.chatInstance);
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup);
      if (res.profile) ctx.updateProfile(res.profile);
      if (mode === 'menu' || mode === 'gameover') render();
    } catch {}
  }

  async function pickSkin(sk) {
    soundEngine.play('click');
    if (!isSkinUnlocked(sk) && (ctx.state.profile?.coins ?? 0) < sk.priceCoins) {
      showQuickCoinsPrompt(ctx, { itemName: sk.name, priceCoins: sk.priceCoins, onCoinsAdded: () => render() });
      return;
    }
    try {
      const res = await api.selectArcadeSkin('merge', sk.id);
      ctx.updateProfile(res.profile);
      ctx.showToast(res.message || `${sk.short} equipado`, '🪐');
      render();
    } catch (err) {
      ctx.showToast(err?.message || 'Error equipando', '⚠️');
    }
  }

  function renderLeaderboardSection() {
    const rows = lbScope === 'group' ? groupLeaderboard : leaderboard;
    return `
      <div class="glass-card rounded-2xl p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-display text-xs font-extrabold text-white">🏆 Top Cosmos Merge Hoy</h3>
          ${renderLeaderboardScopeToggleHtml(lbScope)}
        </div>
        ${
          lbScope === 'group' && !hasGroup
            ? `<p class="text-[11px] text-slate-400 py-1">Abrí Cosmos Merge desde un grupo para competir con amigos.</p>`
            : rows.length === 0
              ? `<p class="text-[11px] text-slate-400 py-1">Sin fusiones hoy. ¡Llegá a Saturno o Supernova!</p>`
              : `<div class="space-y-1.5">
                  ${rows
                    .slice(0, 6)
                    .map(
                      (r, i) => `
                    <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/8 text-[11px]">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-4 text-center font-black ${i === 0 ? 'text-purple-300' : 'text-slate-400'}">#${i + 1}</span>
                        <span class="font-bold text-white truncate">${escapeHTML(r.player_name)}</span>
                      </div>
                      <span class="font-black text-purple-300 shrink-0">${formatNum(r.score)}</span>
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
    const eq = activeSkin();
    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        <div class="glass-merge rounded-2xl p-4 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-400/20 border border-purple-300/40 text-purple-200 text-[10px] font-black uppercase">
                🪐 FÍSICAS SUIKA · 2.5D
              </span>
              <h2 class="font-display text-xl font-black text-white mt-1 leading-tight">Cosmos Merge 2.5D</h2>
              <p class="text-[11px] text-slate-300 mt-0.5">Soltá cuerpos celestes con físicas reales y fusionalos hasta Supernova Fénix.</p>
            </div>
            <div class="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-right shrink-0">
              <p class="text-[9px] font-bold text-slate-400 uppercase">Pack</p>
              <p class="text-[11px] font-extrabold text-purple-300">${escapeHTML(eq.short)}</p>
            </div>
          </div>

          <div class="flex items-center justify-between px-2.5 py-2 rounded-xl bg-black/35 border border-white/10 text-sm overflow-x-auto thin-scroll">
            ${eq.labels.slice(0, 8).join(' → ')} → ☀️
          </div>

          <button id="mg-start-btn" type="button"
            class="btn-hero-merge w-full py-3.5 px-4 rounded-xl text-white font-display font-black text-sm shadow-lg active:scale-[0.98] transition">
            ▶ JUGAR COSMOS MERGE
          </button>
        </div>

        <div class="glass-card rounded-2xl p-3.5 space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="font-display text-xs font-extrabold text-white">✨ Packs Visuales 2.5D</h3>
            <span class="text-[10px] font-bold text-amber-300">${formatNum(p.coins ?? 0)} ⚡</span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            ${SKINS.map((sk) => {
              const unl = isSkinUnlocked(sk);
              const isEq = sk.id === eq.id;
              return `
                <button type="button" data-mg-skin="${sk.id}"
                  class="text-left p-2.5 rounded-xl border transition active:scale-95 ${isEq ? 'bg-purple-500/15 border-purple-400/70' : 'bg-white/5 border-white/10'}">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-extrabold text-white">${escapeHTML(sk.short)}</span>
                    <span class="text-sm">${sk.labels[6]}</span>
                  </div>
                  <span class="mt-1.5 inline-block px-2 py-0.5 rounded-md text-[10px] font-black ${
                    isEq ? 'bg-purple-400 text-slate-950' : unl ? 'bg-white/10 text-emerald-300' : 'bg-amber-500/15 text-amber-200'
                  }">${isEq ? '✓ Activo' : unl ? 'Elegir' : `🔒 ${sk.priceCoins} ⚡`}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${
          !p.isPro
            ? renderProBannerHtml({
                headline: 'Supernova PRO · Sacudir y Rayo Gratis',
                perk: 'Usá poderes ilimitados sin anuncios y desbloqueá todo en las 21 apps.',
              })
            : ''
        }

        ${renderLeaderboardSection()}
      </div>
    `;

    bindShopTriggers(container, ctx);
    container.querySelector('#mg-start-btn').addEventListener('click', startRun);
    container.querySelectorAll('[data-mg-skin]').forEach((btn) => {
      btn.addEventListener('click', () => pickSkin(SKINS.find((s) => s.id === btn.dataset.mgSkin) || SKINS[0]));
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
        <div class="glass-card rounded-xl px-3 py-2 flex items-center justify-between gap-2 shrink-0 text-[11px]">
          <div class="min-w-0">
            <span class="text-[10px] font-black uppercase text-purple-300">Sig: <strong id="mg-hud-next" class="text-white">${activeSkin().labels[m.nextTier]} ${TIERS[m.nextTier].name}</strong></span>
            <p class="text-[10px] text-slate-400">Máx: <span id="mg-hud-max" class="text-cyan-300 font-bold">${TIERS[m.maxTier].name}</span></p>
          </div>
          <span id="mg-hud-score" class="font-display text-xl font-black text-white tabular-nums">${formatNum(m.score)}</span>
        </div>

        <div class="flex-1 flex items-center justify-center min-h-0">
          <div class="w-full relative rounded-2xl overflow-hidden border border-purple-400/35 bg-[#070516] shadow-2xl">
            <canvas id="mg-canvas" class="w-full aspect-[36/47] block touch-none"></canvas>
          </div>
        </div>

        <div class="game-controls-dock space-y-2 pt-1">
          <button id="mg-drop-btn" type="button"
            class="btn-hero-merge w-full py-3.5 rounded-2xl text-white font-display font-black text-sm shadow-lg active:scale-95 transition">
            ⬇️ SOLTAR PLANETA (O TOCÁ LA CÁPSULA)
          </button>
          <div class="grid grid-cols-3 gap-2">
            <button id="mg-shake-btn" type="button"
              class="py-2.5 px-2 rounded-xl bg-purple-500/20 border border-purple-400/45 text-purple-200 font-black text-[10px] active:scale-95 transition">
              ${isPro ? '⭐ Sacudir' : '🎬 Sacudir'}
            </button>
            <button id="mg-zap-btn" type="button"
              class="py-2.5 px-2 rounded-xl bg-rose-500/20 border border-rose-400/45 text-rose-200 font-black text-[10px] active:scale-95 transition">
              ${isPro ? '⭐ Rayo ×2' : '🎬 Rayo ×2'}
            </button>
            <button id="mg-exit-btn" type="button"
              class="py-2.5 px-2 rounded-xl glass-subtle text-slate-300 font-extrabold text-[10px]">
              Salir
            </button>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#mg-canvas');
    const setAimFromEvent = (e) => {
      const rect = canvas.getBoundingClientRect();
      m.aimX = ((e.clientX - rect.left) / rect.width) * W;
    };
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      setAimFromEvent(e);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.buttons > 0 || e.pointerType === 'touch') setAimFromEvent(e);
    });
    canvas.addEventListener('pointerup', (e) => {
      setAimFromEvent(e);
      dropCurrentBody();
    });

    container.querySelector('#mg-drop-btn').addEventListener('click', dropCurrentBody);
    container.querySelector('#mg-shake-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        m.shake = 0.45;
        m.bodies.forEach((b) => {
          b.vx += (Math.random() - 0.5) * 260;
          b.vy -= 140 + Math.random() * 110;
        });
        soundEngine.play('crash');
        spawnFloat(W / 2, 180, '🌋 ¡SACUDIDA CÓSMICA!', '#E879F9');
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });
    container.querySelector('#mg-zap-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        // Destruye los 2 cuerpos más pequeños que estorban
        const sorted = [...m.bodies].sort((a, b) => a.tier - b.tier).slice(0, 2);
        const ids = new Set(sorted.map((x) => x.id));
        sorted.forEach((x) => spawnBurst(x.x, x.y, '#EF4444', 12));
        m.bodies = m.bodies.filter((x) => !ids.has(x.id));
        soundEngine.play('laser');
        spawnFloat(W / 2, 180, '⚡ ¡RAYO LIMPIADOR!', '#38BDF8');
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });
    container.querySelector('#mg-exit-btn').addEventListener('click', () => {
      stopLoop();
      mode = 'menu';
      render();
    });
    renderCanvas();
  }

  function renderGameOver() {
    const coinsAward = lastRunResult?.coinsAward || (m?.score > 0 ? Math.max(15, Math.min(95, Math.round(m.score / 140))) : 0);
    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        <div class="glass-merge rounded-2xl p-4 text-center space-y-2">
          <div class="text-3xl">${activeSkin().labels[m?.maxTier || 0]}</div>
          <p class="text-[10px] font-black uppercase text-purple-300">Cápsula Rebalsada</p>
          <h2 class="font-display text-2xl font-black text-white">${formatNum(m?.score || 0)} pts</h2>
          <p class="text-[11px] text-slate-300">Planeta máximo: <strong>${TIERS[m?.maxTier || 0].name}</strong> · ${m?.merges || 0} fusiones</p>
        </div>

        ${
          revivesUsed < 2
            ? `<button id="mg-revive-btn" type="button"
                class="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
                ${ctx.state.profile?.isPro ? '⭐ REVIVIR PRO (DESPEJAR ARRIBA)' : '🎬 REVIVIR VACIANDO ARRIBA (15s)'}
              </button>`
            : ''
        }

        <button id="mg-double-btn" type="button"
          class="hidden w-full py-3 px-4 rounded-xl bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 font-display font-black text-xs active:scale-95 transition">
        </button>

        <div class="grid grid-cols-2 gap-2">
          <button id="mg-retry-btn" type="button"
            class="btn-hero-merge py-3 px-3 rounded-xl text-white font-display font-black text-xs active:scale-95 transition">
            ↻ JUGAR OTRA VEZ
          </button>
          <button id="mg-share-btn" type="button"
            class="py-3 px-3 rounded-xl bg-sky-500/20 border border-sky-400/50 text-sky-200 font-display font-black text-xs active:scale-95 transition">
            📣 RETAR GRUPO
          </button>
        </div>

        <button id="mg-menu-btn" type="button" class="w-full py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-300">
          ✨ Cambiar Pack Visual
        </button>

        ${renderLeaderboardSection()}
      </div>
    `;

    if (coinsAward > 0) {
      attachDoubleRewardButton(container.querySelector('#mg-double-btn'), ctx, { baseCoins: coinsAward });
    }
    container.querySelector('#mg-revive-btn')?.addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        revivesUsed += 1;
        m.bodies = m.bodies.filter((b) => b.y > BOX_TOP + (BOX_BOT - BOX_TOP) * 0.42);
        m.dangerTimer = 0;
        mode = 'play';
        render();
        startLoop();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });
    container.querySelector('#mg-retry-btn').addEventListener('click', startRun);
    container.querySelector('#mg-menu-btn').addEventListener('click', () => {
      mode = 'menu';
      render();
    });
    container.querySelector('#mg-share-btn').addEventListener('click', async () => {
      const shareUrl = buildAppShareUrl({
        startParam: 'merge',
        botUsername: ctx.state.config?.botUsername,
        appShortName: ctx.state.config?.appShortName,
        fallbackQuery: { app: 'merge' },
      });
      const text = `🪐 Llegué a ${TIERS[m?.maxTier || 0].name} con ${formatNum(m?.score || 0)} pts en Cosmos Merge 2.5D. ¿Llegás a Supernova? 👇`;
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
