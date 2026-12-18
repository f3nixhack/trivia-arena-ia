/**
 * App #19 de F3nix Hub: ⚔️ CYBER SURVIVOR 2099 — Supervivencia Roguelite 2.5D (Estilo Survivor.io / Vampire Survivors).
 * - Joystick virtual 360° en dock inferior (+ arrastre directo en arena y WASD/Flechas), disparo automático y Onda PEM.
 * - Subida de nivel en vivo con 3 mejoras roguelite + botones Adsgram/PRO: 🔄 Cambiar 3 y 🎬 ¡Llevarse las 3 juntas!
 * - Jefes Titán cada ~50s, 4 Operadores desbloqueables (Coins/PRO), Revive con Onda PEM, x2 Coins y Ranking Global | Grupo.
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
const H = 472;
const PILLAR_SPACING = 440;

const OPERATORS = [
  { id: 'vanguard', name: 'Vanguardia 99', short: 'Vanguard', tag: 'Gratis · Equil.', priceCoins: 0, proFree: true, color: '#38BDF8', accent: '#0EA5E9', hp: 100, speed: 1.0, startSkill: 'plasma' },
  { id: 'volt', name: 'Voltio Dash', short: 'Voltio', tag: '200 ⚡ · +12% Vel', priceCoins: 200, proFree: true, color: '#FACC15', accent: '#F59E0B', hp: 95, speed: 1.12, startSkill: 'lightning' },
  { id: 'pyro', name: 'Pyro Titan', short: 'Pyro', tag: '380 ⚡ · 130 HP', priceCoins: 380, proFree: true, color: '#F97316', accent: '#EA580C', hp: 130, speed: 0.96, startSkill: 'saw' },
  { id: 'fenix_prime', name: 'Fénix Prime PRO', short: 'Prime PRO', tag: '700 ⚡ · PRO', priceCoins: 700, proFree: true, color: '#E879F9', accent: '#A855F7', hp: 120, speed: 1.1, startSkill: 'drones' },
];

const UPGRADE_POOL = [
  { id: 'plasma', icon: '🔫', name: 'Rifle Plasma', desc: '+1 proyectil y más cadencia', maxLv: 5, color: '#38BDF8' },
  { id: 'drones', icon: '🛸', name: 'Drones Orbitales', desc: 'Drones láser orbitando a tu lado', maxLv: 5, color: '#A855F7' },
  { id: 'lightning', icon: '⚡', name: 'Rayo en Cadena', desc: 'Descargas eléctricas en cadena', maxLv: 5, color: '#FACC15' },
  { id: 'saw', icon: '⚙️', name: 'Sierra Escudo', desc: 'Cuchillas giratorias alrededor', maxLv: 5, color: '#FB7185' },
  { id: 'missiles', icon: '🚀', name: 'Misiles Fénix', desc: 'Explosiones teledirigidas en área', maxLv: 5, color: '#F97316' },
  { id: 'boots', icon: '👟', name: 'Botas Turbo', desc: '+15% velocidad y agilidad', maxLv: 4, color: '#34D399' },
  { id: 'magnet', icon: '🧲', name: 'Imán Cuántico', desc: '+45% alcance de absorción XP', maxLv: 4, color: '#22D3EE' },
  { id: 'medkit', icon: '❤️', name: 'Nano-Curación', desc: '+40 HP ahora y +15 HP máx.', maxLv: 99, color: '#EF4444' },
];

export function mountSurvivorApp(container, ctx) {
  let mode = 'menu'; // menu | play | gameover
  let lbScope = 'global';
  let todayData = {
    leaderboard: [],
    groupLeaderboard: [],
    personalBest: null,
    selectedSkin: ctx.state.profile?.survivorSkin || 'vanguard',
    unlockedSkins: ctx.state.profile?.survivorUnlocked || ['vanguard'],
  };

  let g = null;
  let rafId = null;
  let lastTs = 0;
  let unmounted = false;
  let paused = false;
  let levelUpChoices = null; // null or array of 3 upgrades
  let freeRerollUsed = false;
  let revivesUsed = 0;
  let lastRunResult = null;
  let keyState = { up: false, down: false, left: false, right: false };
  let joyState = { active: false, pointerId: null, dx: 0, dy: 0, originX: 0, originY: 0 };

  function getSelectedOpId() {
    return ctx.state.profile?.survivorSkin || todayData.selectedSkin || 'vanguard';
  }
  function getSelectedOp() {
    return OPERATORS.find((o) => o.id === getSelectedOpId()) || OPERATORS[0];
  }
  function isUnlocked(id) {
    if (id === 'vanguard' || ctx.state.profile?.isPro) return true;
    const list = ctx.state.profile?.survivorUnlocked || todayData.unlockedSkins || ['vanguard'];
    return list.includes(id);
  }

  async function refreshLeaderboard() {
    try {
      const data = await api.getArcadeToday('survivor', ctx.state.tgCtx?.chatInstance || null);
      if (unmounted) return;
      todayData = {
        ...todayData,
        leaderboard: data.leaderboard || [],
        groupLeaderboard: data.groupLeaderboard || [],
        personalBest: data.personalBest || null,
        selectedSkin: data.selectedSkin || getSelectedOpId(),
        unlockedSkins: data.unlockedSkins || todayData.unlockedSkins,
      };
      if (mode === 'menu' || mode === 'gameover') render();
    } catch {
      // keep cached
    }
  }

  async function handleSelectOperator(opId) {
    const op = OPERATORS.find((o) => o.id === opId);
    if (!op) return;
    soundEngine.play('click');
    try {
      const res = await api.selectArcadeSkin('survivor', opId);
      if (res.profile) ctx.updateProfile(res.profile);
      todayData.selectedSkin = opId;
      if (!todayData.unlockedSkins.includes(opId)) todayData.unlockedSkins.push(opId);
      ctx.showToast(res.purchased ? `Operador ${op.name} desbloqueado` : `${op.name} equipado`, '⚔️');
      triggerHaptic('medium');
      render();
    } catch (err) {
      if (err?.status === 402 || /insuficientes/i.test(err?.message || '')) {
        showQuickCoinsPrompt(ctx, {
          itemName: op.name,
          priceCoins: op.priceCoins,
          onCoinsAdded: () => render(),
        });
      } else {
        ctx.showToast(err?.message || 'No se pudo equipar', '⚠️');
      }
    }
  }

  function createGameState() {
    const op = getSelectedOp();
    const skills = {
      plasma: 1,
      drones: op.startSkill === 'drones' ? 1 : 0,
      lightning: op.startSkill === 'lightning' ? 1 : 0,
      saw: op.startSkill === 'saw' ? 1 : 0,
      missiles: 0,
      boots: 0,
      magnet: 0,
    };
    return {
      op,
      x: 0,
      y: 0,
      facingX: 1,
      facingY: 0,
      hp: op.hp,
      maxHp: op.hp,
      invuln: 0,
      xp: 0,
      xpNeeded: 18,
      level: 1,
      score: 0,
      kills: 0,
      wave: 1,
      elapsed: 0,
      empCharge: 100, // 0..100
      empWave: 0, // visual ring radius
      skills,
      enemies: [],
      bullets: [],
      enemyBullets: [],
      gems: [],
      particles: [],
      lightningArcs: [],
      floats: [],
      spawnTimer: 0.4,
      bossTimer: 48,
      bossCount: 0,
      plasmaCd: 0,
      lightningCd: 1.2,
      missileCd: 2.2,
      droneAngle: 0,
      sawAngle: 0,
      shake: 0,
      hitFlash: 0,
    };
  }

  function addParticles(x, y, color, count = 10, spd = 130) {
    if (!g) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 35 + Math.random() * spd;
      g.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.25 + Math.random() * 0.28,
        maxLife: 0.53,
        size: 2.2 + Math.random() * 3.2,
        color,
      });
    }
  }

  function addFloat(x, y, text, color = '#FFF', size = 12) {
    if (!g) return;
    g.floats.push({ x, y, text, color, size, life: 0.75 });
  }

  function triggerEmp(freeRevive = false) {
    if (!g) return;
    if (!freeRevive && g.empCharge < 100) return;
    if (!freeRevive) g.empCharge = 0;
    g.empWave = 14;
    g.shake = Math.max(g.shake, 11);
    g.enemyBullets = [];
    soundEngine.play('powerup');
    triggerHaptic('heavy');

    const radius = freeRevive ? 280 : 210;
    let blasted = 0;
    for (let i = g.enemies.length - 1; i >= 0; i--) {
      const e = g.enemies[i];
      const d = Math.hypot(e.x - g.x, e.y - g.y);
      if (d <= radius) {
        const dmg = e.isBoss ? Math.round(e.maxHp * 0.25) : 9999;
        e.hp -= dmg;
        e.hitFlash = 0.18;
        if (e.hp <= 0) {
          killEnemy(i);
          blasted++;
        } else {
          addFloat(e.x, e.y - e.r, `-${dmg}`, '#38BDF8', 13);
        }
      }
    }
    addFloat(g.x, g.y - 26, freeRevive ? '⚡ REVIVE PEM!' : `⚡ PEM ×${blasted}!`, '#38BDF8', 15);
    updateEmpButton();
  }

  function killEnemy(index) {
    const e = g.enemies[index];
    if (!e) return;
    g.enemies.splice(index, 1);
    g.kills += 1;
    const pts = e.isBoss ? 500 : e.type === 'bruiser' ? 45 : e.type === 'sniper' ? 35 : 20;
    g.score += pts;
    g.empCharge = Math.min(100, g.empCharge + (e.isBoss ? 45 : 4.5));
    addParticles(e.x, e.y, e.color, e.isBoss ? 28 : 9, e.isBoss ? 220 : 120);

    if (e.isBoss) {
      soundEngine.play('finish');
      triggerHaptic('success');
      addFloat(e.x, e.y - 20, '+500 JEFE!', '#FACC15', 16);
      for (let k = 0; k < 6; k++) {
        g.gems.push({
          x: e.x + (Math.random() - 0.5) * 44,
          y: e.y + (Math.random() - 0.5) * 44,
          val: 14,
          color: '#FACC15',
          big: true,
        });
      }
    } else {
      g.gems.push({
        x: e.x,
        y: e.y,
        val: e.type === 'bruiser' ? 8 : e.type === 'sniper' ? 6 : 4,
        color: e.type === 'bruiser' ? '#A855F7' : '#22D3EE',
        big: e.type === 'bruiser',
      });
    }
  }

  function rollLevelUpChoices() {
    const available = UPGRADE_POOL.filter((u) => (g.skills[u.id] || 0) < u.maxLv);
    const pool = [...available];
    const picks = [];
    while (picks.length < 3 && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      picks.push(pool.splice(idx, 1)[0]);
    }
    return picks.length > 0 ? picks : [UPGRADE_POOL[UPGRADE_POOL.length - 1]];
  }

  function applyUpgrade(upgId) {
    if (!g) return;
    if (upgId === 'medkit') {
      g.maxHp += 15;
      g.hp = Math.min(g.maxHp, g.hp + 40);
      addFloat(g.x, g.y - 26, '+40 HP ❤️', '#34D399', 14);
    } else {
      g.skills[upgId] = (g.skills[upgId] || 0) + 1;
      const def = UPGRADE_POOL.find((u) => u.id === upgId);
      addFloat(g.x, g.y - 26, `${def?.icon || '✨'} Niv.${g.skills[upgId]}`, def?.color || '#FACC15', 13);
    }
    soundEngine.play('powerup');
    triggerHaptic('medium');
  }

  function showLevelUpModal() {
    levelUpChoices = rollLevelUpChoices();
    renderLevelUpOverlay();
  }

  function closeLevelUpModal() {
    levelUpChoices = null;
    const overlay = container.querySelector('#sv-lvl-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.innerHTML = '';
    }
    lastTs = performance.now();
  }

  function renderLevelUpOverlay() {
    const overlay = container.querySelector('#sv-lvl-overlay');
    if (!overlay || !levelUpChoices || !g) return;
    overlay.classList.remove('hidden');
    overlay.innerHTML = `
      <div class="w-full max-w-[336px] glass-survivor rounded-2xl p-3.5 space-y-2.5 shadow-2xl border border-rose-400/50">
        <div class="text-center">
          <span class="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-black uppercase">⚡ ¡Subiste a Nivel ${g.level}!</span>
          <h3 class="font-display text-base font-black text-white mt-1">Elegí tu Mejora Táctica</h3>
        </div>
        <div class="space-y-2">
          ${levelUpChoices
            .map((u) => {
              const nextLv = u.id === 'medkit' ? 'CURA' : `NIV ${(g.skills[u.id] || 0) + 1}`;
              return `
                <button type="button" data-pick-upg="${u.id}"
                  class="w-full p-2.5 rounded-xl bg-slate-900/90 border border-white/15 hover:border-rose-400/70 text-left flex items-center gap-2.5 active:scale-[0.98] transition">
                  <div class="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0" style="background:${u.color}22;border:1px solid ${u.color}55">${u.icon}</div>
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-display text-xs font-black text-white truncate">${u.name}</span>
                      <span class="text-[10px] font-black px-1.5 py-0.5 rounded-md" style="background:${u.color}26;color:${u.color}">${nextLv}</span>
                    </div>
                    <p class="text-[11px] text-slate-300 truncate">${u.desc}</p>
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
        <div class="grid grid-cols-2 gap-2 pt-1">
          <button id="sv-reroll-btn" type="button"
            class="py-2 px-2 rounded-xl bg-slate-800/90 border border-white/15 text-[11px] font-bold text-sky-200 active:scale-95 transition">
            ${!freeRerollUsed ? '🔄 Cambiar (Gratis)' : ctx.state.profile?.isPro ? '⭐ Cambiar PRO' : '🎬 Cambiar 3'}
          </button>
          <button id="sv-takeall-btn" type="button"
            class="py-2 px-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-display text-[11px] font-black active:scale-95 transition">
            ${ctx.state.profile?.isPro ? '⭐ ¡LAS 3 PRO!' : '🎬 ¡LAS 3 JUNTAS!'}
          </button>
        </div>
      </div>
    `;

    overlay.querySelectorAll('[data-pick-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyUpgrade(btn.dataset.pickUpg);
        closeLevelUpModal();
      });
    });

    overlay.querySelector('#sv-reroll-btn')?.addEventListener('click', async () => {
      soundEngine.play('click');
      if (!freeRerollUsed) {
        freeRerollUsed = true;
        levelUpChoices = rollLevelUpChoices();
        renderLevelUpOverlay();
        return;
      }
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        levelUpChoices = rollLevelUpChoices();
        renderLevelUpOverlay();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });

    overlay.querySelector('#sv-takeall-btn')?.addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        for (const u of levelUpChoices) applyUpgrade(u.id);
        launchConfetti();
        ctx.showToast('¡TRIPLE MEJORA ACTIVADA!', '🔥');
        closeLevelUpModal();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });
  }

  function spawnEnemy(isBoss = false) {
    if (!g) return;
    const angle = Math.random() * Math.PI * 2;
    const dist = 235 + Math.random() * 55;
    const ex = g.x + Math.cos(angle) * dist;
    const ey = g.y + Math.sin(angle) * dist;
    const scale = 1 + g.elapsed / 75;

    if (isBoss) {
      g.bossCount += 1;
      const maxHp = Math.round(320 * (1 + (g.bossCount - 1) * 0.65));
      g.enemies.push({
        x: ex,
        y: ey,
        r: 25,
        hp: maxHp,
        maxHp,
        speed: 54 + g.bossCount * 4,
        dmg: 22,
        color: '#F43F5E',
        type: 'boss',
        isBoss: true,
        shootCd: 2.2,
        hitFlash: 0,
      });
      addFloat(g.x, g.y - 45, `⚠️ JEFE TITÁN #${g.bossCount}!`, '#F43F5E', 15);
      soundEngine.play('crash');
      triggerHaptic('warning');
      return;
    }

    const roll = Math.random();
    let type = 'drone';
    let r = 11;
    let hp = Math.round(24 * scale);
    let speed = 64 + Math.min(48, g.elapsed * 0.35);
    let dmg = 10;
    let color = '#FB7185';

    if (g.elapsed > 25 && roll < 0.22) {
      type = 'bruiser';
      r = 16;
      hp = Math.round(68 * scale);
      speed = 46 + Math.min(26, g.elapsed * 0.22);
      dmg = 16;
      color = '#F97316';
    } else if (g.elapsed > 35 && roll < 0.38) {
      type = 'sniper';
      r = 12;
      hp = Math.round(34 * scale);
      speed = 52;
      dmg = 12;
      color = '#C084FC';
    }

    g.enemies.push({
      x: ex,
      y: ey,
      r,
      hp,
      maxHp: hp,
      speed,
      dmg,
      color,
      type,
      isBoss: false,
      shootCd: 2.6,
      hitFlash: 0,
    });
  }

  function findNearestEnemy(maxDist = 360) {
    let best = null;
    let bestD = maxDist;
    for (const e of g.enemies) {
      const d = Math.hypot(e.x - g.x, e.y - g.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  function stepGame(dt) {
    if (!g || paused || levelUpChoices) return;

    g.elapsed += dt;
    g.wave = 1 + Math.floor(g.elapsed / 20);
    g.score += dt * 4;
    if (g.invuln > 0) g.invuln = Math.max(0, g.invuln - dt);
    if (g.shake > 0) g.shake = Math.max(0, g.shake - dt * 28);
    if (g.hitFlash > 0) g.hitFlash = Math.max(0, g.hitFlash - dt);
    if (g.empWave > 0) {
      g.empWave += dt * 520;
      if (g.empWave > 280) g.empWave = 0;
    }

    // Movement vector (joystick + keyboard)
    let mx = joyState.active ? joyState.dx : 0;
    let my = joyState.active ? joyState.dy : 0;
    if (keyState.left) mx -= 1;
    if (keyState.right) mx += 1;
    if (keyState.up) my -= 1;
    if (keyState.down) my += 1;
    const mLen = Math.hypot(mx, my);
    if (mLen > 0.05) {
      const nx = mx / Math.max(1, mLen);
      const ny = my / Math.max(1, mLen);
      const spd = 132 * g.op.speed * (1 + g.skills.boots * 0.15);
      g.x += nx * spd * dt;
      g.y += ny * spd * dt;
      g.facingX = nx;
      g.facingY = ny;

      // Soft circular slide around neon 2.5D pillars
      const px = Math.round(g.x / PILLAR_SPACING) * PILLAR_SPACING;
      const py = Math.round(g.y / PILLAR_SPACING) * PILLAR_SPACING;
      if (px !== 0 || py !== 0) {
        const pdx = g.x - px;
        const pdy = g.y - py;
        const pdist = Math.hypot(pdx, pdy);
        const minDist = 30;
        if (pdist < minDist && pdist > 0.01) {
          g.x = px + (pdx / pdist) * minDist;
          g.y = py + (pdy / pdist) * minDist;
        }
      }
    }

    // Spawning
    g.spawnTimer -= dt;
    if (g.spawnTimer <= 0 && g.enemies.length < 48) {
      const batch = Math.min(4, 1 + Math.floor(g.elapsed / 35));
      for (let i = 0; i < batch; i++) spawnEnemy(false);
      g.spawnTimer = Math.max(0.32, 1.15 - g.elapsed * 0.008);
    }

    g.bossTimer -= dt;
    if (g.bossTimer <= 0) {
      spawnEnemy(true);
      g.bossTimer = 50;
    }

    // Weapon 1: Auto Plasma Rifle
    g.plasmaCd -= dt;
    if (g.plasmaCd <= 0) {
      const target = findNearestEnemy(310);
      if (target) {
        const baseAngle = Math.atan2(target.y - g.y, target.x - g.x);
        const count = g.skills.plasma;
        const spread = 0.14;
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * spread;
          const a = baseAngle + offset;
          g.bullets.push({
            x: g.x,
            y: g.y,
            vx: Math.cos(a) * 340,
            vy: Math.sin(a) * 340,
            dmg: 18 + g.skills.plasma * 5,
            r: 4.5,
            color: g.op.color,
            life: 1.05,
            kind: 'plasma',
          });
        }
        g.plasmaCd = Math.max(0.24, 0.56 - g.skills.plasma * 0.055 - g.skills.boots * 0.02);
      }
    }

    // Weapon 2: Orbital Drones
    if (g.skills.drones > 0) {
      g.droneAngle += dt * (2.6 + g.skills.drones * 0.3);
      const count = Math.min(5, 1 + g.skills.drones);
      const orbitR = 54;
      for (let i = 0; i < count; i++) {
        const a = g.droneAngle + (i * Math.PI * 2) / count;
        const dx = g.x + Math.cos(a) * orbitR;
        const dy = g.y + Math.sin(a) * orbitR;
        for (let j = g.enemies.length - 1; j >= 0; j--) {
          const e = g.enemies[j];
          if (Math.hypot(e.x - dx, e.y - dy) < e.r + 10) {
            if (!e.droneHitCd || e.droneHitCd <= 0) {
              const dmg = 16 + g.skills.drones * 7;
              e.hp -= dmg;
              e.hitFlash = 0.12;
              e.droneHitCd = 0.32;
              addFloat(e.x, e.y - e.r, `${dmg}`, '#C084FC', 10);
              if (e.hp <= 0) killEnemy(j);
            }
          }
        }
      }
    }

    // Weapon 3: Saw Shield
    if (g.skills.saw > 0) {
      g.sawAngle -= dt * (4.1 + g.skills.saw * 0.35);
      const count = 2 + g.skills.saw;
      const sawR = 34;
      for (let i = 0; i < count; i++) {
        const a = g.sawAngle + (i * Math.PI * 2) / count;
        const sx = g.x + Math.cos(a) * sawR;
        const sy = g.y + Math.sin(a) * sawR;
        for (let j = g.enemies.length - 1; j >= 0; j--) {
          const e = g.enemies[j];
          if (Math.hypot(e.x - sx, e.y - sy) < e.r + 11) {
            if (!e.sawHitCd || e.sawHitCd <= 0) {
              const dmg = 20 + g.skills.saw * 8;
              e.hp -= dmg;
              e.hitFlash = 0.12;
              e.sawHitCd = 0.28;
              addFloat(e.x, e.y - e.r, `${dmg}`, '#FB7185', 10);
              if (e.hp <= 0) killEnemy(j);
            }
          }
        }
      }
    }

    // Weapon 4: Chain Lightning
    if (g.skills.lightning > 0) {
      g.lightningCd -= dt;
      if (g.lightningCd <= 0 && g.enemies.length > 0) {
        const chains = 2 + g.skills.lightning;
        const hitSet = new Set();
        let curX = g.x;
        let curY = g.y;
        for (let c = 0; c < chains; c++) {
          let bestIdx = -1;
          let bestD = 220;
          for (let i = 0; i < g.enemies.length; i++) {
            if (hitSet.has(i)) continue;
            const d = Math.hypot(g.enemies[i].x - curX, g.enemies[i].y - curY);
            if (d < bestD) {
              bestD = d;
              bestIdx = i;
            }
          }
          if (bestIdx === -1) break;
          hitSet.add(bestIdx);
          const e = g.enemies[bestIdx];
          g.lightningArcs.push({ x1: curX, y1: curY, x2: e.x, y2: e.y, life: 0.22 });
          curX = e.x;
          curY = e.y;
        }
        if (hitSet.size > 0) {
          soundEngine.play('tick');
          const dmg = 26 + g.skills.lightning * 11;
          const sortedIndices = Array.from(hitSet).sort((a, b) => b - a);
          for (const idx of sortedIndices) {
            const e = g.enemies[idx];
            if (!e) continue;
            e.hp -= dmg;
            e.hitFlash = 0.16;
            addFloat(e.x, e.y - e.r, `⚡${dmg}`, '#FACC15', 11);
            if (e.hp <= 0) killEnemy(idx);
          }
          g.lightningCd = Math.max(0.95, 2.25 - g.skills.lightning * 0.24);
        }
      }
    }

    // Weapon 5: Homing Missiles
    if (g.skills.missiles > 0) {
      g.missileCd -= dt;
      if (g.missileCd <= 0 && g.enemies.length > 0) {
        const count = g.skills.missiles;
        for (let k = 0; k < count; k++) {
          const target = g.enemies[Math.floor(Math.random() * g.enemies.length)];
          const a = Math.atan2(target.y - g.y, target.x - g.x);
          g.bullets.push({
            x: g.x,
            y: g.y,
            vx: Math.cos(a) * 230,
            vy: Math.sin(a) * 230,
            dmg: 38 + g.skills.missiles * 12,
            r: 6.5,
            color: '#F97316',
            life: 1.8,
            kind: 'missile',
            splash: 54,
          });
        }
        g.missileCd = Math.max(1.1, 2.7 - g.skills.missiles * 0.25);
      }
    }

    // Update player bullets
    for (let i = g.bullets.length - 1; i >= 0; i--) {
      const b = g.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) {
        g.bullets.splice(i, 1);
        continue;
      }
      let hit = false;
      for (let j = g.enemies.length - 1; j >= 0; j--) {
        const e = g.enemies[j];
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.r) {
          hit = true;
          if (b.kind === 'missile') {
            addParticles(b.x, b.y, '#F97316', 14, 150);
            for (let k = g.enemies.length - 1; k >= 0; k--) {
              const e2 = g.enemies[k];
              if (Math.hypot(e2.x - b.x, e2.y - b.y) <= b.splash + e2.r) {
                e2.hp -= b.dmg;
                e2.hitFlash = 0.14;
                if (e2.hp <= 0) killEnemy(k);
              }
            }
          } else {
            e.hp -= b.dmg;
            e.hitFlash = 0.1;
            addFloat(e.x, e.y - e.r, `${b.dmg}`, '#FFF', 10);
            if (e.hp <= 0) killEnemy(j);
          }
          break;
        }
      }
      if (hit) g.bullets.splice(i, 1);
    }

    // Update enemies
    for (let i = g.enemies.length - 1; i >= 0; i--) {
      const e = g.enemies[i];
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.droneHitCd > 0) e.droneHitCd -= dt;
      if (e.sawHitCd > 0) e.sawHitCd -= dt;

      const dx = g.x - e.x;
      const dy = g.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const stopDist = e.type === 'sniper' ? 125 : 0;
      if (dist > stopDist) {
        e.x += (dx / dist) * e.speed * dt;
        e.y += (dy / dist) * e.speed * dt;
      }

      // Enemy shots (snipers & bosses)
      if (e.type === 'sniper' || e.isBoss) {
        e.shootCd -= dt;
        if (e.shootCd <= 0 && dist < 290) {
          const baseA = Math.atan2(dy, dx);
          const shots = e.isBoss ? 5 : 1;
          for (let s = 0; s < shots; s++) {
            const a = baseA + (s - (shots - 1) / 2) * 0.34;
            g.enemyBullets.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * (e.isBoss ? 145 : 130),
              vy: Math.sin(a) * (e.isBoss ? 145 : 130),
              r: e.isBoss ? 6 : 4.5,
              dmg: e.isBoss ? 16 : 11,
              life: 3.0,
            });
          }
          e.shootCd = e.isBoss ? 2.4 : 2.9;
        }
      }

      // Contact damage
      if (dist < e.r + 12 && g.invuln <= 0) {
        takePlayerDamage(e.dmg);
        if (mode !== 'play') return;
      }
    }

    // Enemy bullets
    for (let i = g.enemyBullets.length - 1; i >= 0; i--) {
      const eb = g.enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      eb.life -= dt;
      if (eb.life <= 0) {
        g.enemyBullets.splice(i, 1);
        continue;
      }
      if (Math.hypot(eb.x - g.x, eb.y - g.y) < eb.r + 11 && g.invuln <= 0) {
        g.enemyBullets.splice(i, 1);
        takePlayerDamage(eb.dmg);
        if (mode !== 'play') return;
      }
    }

    // XP Gems + Magnet
    const magR = 62 * (1 + g.skills.magnet * 0.45);
    for (let i = g.gems.length - 1; i >= 0; i--) {
      const gem = g.gems[i];
      const dx = g.x - gem.x;
      const dy = g.y - gem.y;
      const dist = Math.hypot(dx, dy);
      if (dist < magR) {
        const pull = 280 + (magR - dist) * 2.5;
        gem.x += (dx / (dist || 1)) * pull * dt;
        gem.y += (dy / (dist || 1)) * pull * dt;
      }
      if (dist < 16) {
        g.gems.splice(i, 1);
        g.xp += gem.val;
        g.score += gem.val * 3;
        if (g.xp >= g.xpNeeded) {
          g.xp -= g.xpNeeded;
          g.level += 1;
          g.xpNeeded = Math.round(g.xpNeeded * 1.32 + 8);
          showLevelUpModal();
          break;
        }
      }
    }

    // FX lifetimes
    for (let i = g.particles.length - 1; i >= 0; i--) {
      const p = g.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) g.particles.splice(i, 1);
    }
    for (let i = g.lightningArcs.length - 1; i >= 0; i--) {
      g.lightningArcs[i].life -= dt;
      if (g.lightningArcs[i].life <= 0) g.lightningArcs.splice(i, 1);
    }
    for (let i = g.floats.length - 1; i >= 0; i--) {
      const f = g.floats[i];
      f.y -= 28 * dt;
      f.life -= dt;
      if (f.life <= 0) g.floats.splice(i, 1);
    }

    updateHud();
  }

  function takePlayerDamage(amount) {
    if (!g) return;
    g.hp = Math.max(0, g.hp - amount);
    g.invuln = 0.65;
    g.hitFlash = 0.24;
    g.shake = 9;
    soundEngine.play('wrong');
    triggerHaptic('heavy');
    addFloat(g.x, g.y - 24, `-${amount}`, '#F43F5E', 13);
    if (g.hp <= 0) {
      finishRun();
    }
  }

  async function finishRun() {
    stopLoop();
    mode = 'gameover';
    soundEngine.play('crash');
    triggerHaptic('error');
    const finalScore = Math.round(g?.score || 0);
    lastRunResult = null;
    render();
    try {
      const res = await api.submitArcadeRun('survivor', {
        score: finalScore,
        waveOrLevel: g?.level || 1,
        extraStat: g?.kills || 0,
        skinId: getSelectedOpId(),
        chatInstance: ctx.state.tgCtx?.chatInstance || null,
        playerName: ctx.state.profile?.firstName || '',
      });
      if (unmounted) return;
      lastRunResult = res;
      if (res.profile) ctx.updateProfile(res.profile);
      if (res.leaderboard) todayData.leaderboard = res.leaderboard;
      if (res.groupLeaderboard) todayData.groupLeaderboard = res.groupLeaderboard;
      if (res.coinsAward > 0) ctx.showToast(`+${res.coinsAward} ⚡ F3nix Coins`, '⚔️');
      if (mode === 'gameover') render();
    } catch {
      // ignore offline
    }
  }

  function drawScene() {
    const canvas = container.querySelector('#sv-canvas');
    if (!canvas || !g) return;
    const c = canvas.getContext('2d');
    const camX = g.x - W / 2 + (g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0);
    const camY = g.y - H / 2 + (g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0);

    // 2.5D Dark Cyberpunk Grid Floor
    c.fillStyle = '#070B16';
    c.fillRect(0, 0, W, H);

    const tile = 48;
    const ox = -((camX % tile) + tile) % tile;
    const oy = -((camY % tile) + tile) % tile;
    c.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = ox; x <= W; x += tile) {
      c.moveTo(x, 0);
      c.lineTo(x, H);
    }
    for (let y = oy; y <= H; y += tile) {
      c.moveTo(0, y);
      c.lineTo(W, y);
    }
    c.stroke();

    // Accent neon conduits every 4 tiles
    const bigTile = tile * 4;
    const bx = -((camX % bigTile) + bigTile) % bigTile;
    const by = -((camY % bigTile) + bigTile) % bigTile;
    c.strokeStyle = 'rgba(236, 72, 153, 0.12)';
    c.lineWidth = 1.5;
    c.beginPath();
    for (let x = bx; x <= W; x += bigTile) {
      c.moveTo(x, 0);
      c.lineTo(x, H);
    }
    for (let y = by; y <= H; y += bigTile) {
      c.moveTo(0, y);
      c.lineTo(W, y);
    }
    c.stroke();

    // 2.5D Extruded Cyber Pillars
    const minPx = Math.floor((camX - 60) / PILLAR_SPACING) * PILLAR_SPACING;
    const maxPx = Math.ceil((camX + W + 60) / PILLAR_SPACING) * PILLAR_SPACING;
    const minPy = Math.floor((camY - 60) / PILLAR_SPACING) * PILLAR_SPACING;
    const maxPy = Math.ceil((camY + H + 60) / PILLAR_SPACING) * PILLAR_SPACING;
    for (let px = minPx; px <= maxPx; px += PILLAR_SPACING) {
      for (let py = minPy; py <= maxPy; py += PILLAR_SPACING) {
        if (px === 0 && py === 0) continue;
        const sx = px - camX;
        const sy = py - camY;
        // Shadow
        c.fillStyle = 'rgba(0,0,0,0.45)';
        c.beginPath();
        c.ellipse(sx + 6, sy + 10, 22, 13, 0, 0, Math.PI * 2);
        c.fill();
        // Extruded base
        c.fillStyle = '#1E1B4B';
        c.fillRect(sx - 16, sy - 24, 32, 30);
        // Top cap (2.5D)
        c.fillStyle = '#312E81';
        c.fillRect(sx - 16, sy - 38, 32, 18);
        c.strokeStyle = '#38BDF8';
        c.lineWidth = 1.5;
        c.strokeRect(sx - 15.5, sy - 37.5, 31, 17);
        // Beacon core
        c.fillStyle = '#22D3EE';
        c.beginPath();
        c.arc(sx, sy - 29, 4, 0, Math.PI * 2);
        c.fill();
      }
    }

    // XP Gems
    for (const gem of g.gems) {
      const sx = gem.x - camX;
      const sy = gem.y - camY;
      if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
      const s = gem.big ? 6.5 : 4.5;
      c.fillStyle = gem.color;
      c.beginPath();
      c.moveTo(sx, sy - s);
      c.lineTo(sx + s * 0.85, sy);
      c.lineTo(sx, sy + s);
      c.lineTo(sx - s * 0.85, sy);
      c.closePath();
      c.fill();
      c.fillStyle = '#FFFFFF';
      c.fillRect(sx - 1, sy - 2, 2, 2);
    }

    // EMP Ring
    if (g.empWave > 0) {
      const alpha = Math.max(0, 1 - g.empWave / 280);
      c.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
      c.lineWidth = 6;
      c.beginPath();
      c.arc(g.x - camX, g.y - camY, g.empWave, 0, Math.PI * 2);
      c.stroke();
    }

    // Saw Shield
    if (g.skills.saw > 0) {
      const count = 2 + g.skills.saw;
      const sawR = 34;
      for (let i = 0; i < count; i++) {
        const a = g.sawAngle + (i * Math.PI * 2) / count;
        const sx = g.x - camX + Math.cos(a) * sawR;
        const sy = g.y - camY + Math.sin(a) * sawR;
        c.save();
        c.translate(sx, sy);
        c.rotate(g.sawAngle * 3);
        c.fillStyle = '#FB7185';
        c.beginPath();
        for (let t = 0; t < 8; t++) {
          const ta = (t * Math.PI) / 4;
          const tr = t % 2 === 0 ? 9 : 5;
          if (t === 0) c.moveTo(Math.cos(ta) * tr, Math.sin(ta) * tr);
          else c.lineTo(Math.cos(ta) * tr, Math.sin(ta) * tr);
        }
        c.closePath();
        c.fill();
        c.fillStyle = '#FFF';
        c.beginPath();
        c.arc(0, 0, 2.5, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }

    // Orbital Drones
    if (g.skills.drones > 0) {
      const count = Math.min(5, 1 + g.skills.drones);
      const orbitR = 54;
      for (let i = 0; i < count; i++) {
        const a = g.droneAngle + (i * Math.PI * 2) / count;
        const sx = g.x - camX + Math.cos(a) * orbitR;
        const sy = g.y - camY + Math.sin(a) * orbitR;
        c.fillStyle = 'rgba(168, 85, 247, 0.35)';
        c.beginPath();
        c.arc(sx, sy, 10, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#E879F9';
        c.beginPath();
        c.arc(sx, sy, 5.5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#FFF';
        c.beginPath();
        c.arc(sx - 1.5, sy - 1.5, 2, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Enemies (2.5D Shadow + Body + HP)
    let activeBoss = null;
    for (const e of g.enemies) {
      if (e.isBoss) activeBoss = e;
      const sx = e.x - camX;
      const sy = e.y - camY;
      if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;

      // Ground shadow
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.beginPath();
      c.ellipse(sx, sy + e.r * 0.72, e.r * 0.9, e.r * 0.45, 0, 0, Math.PI * 2);
      c.fill();

      // Extruded 2.5D body
      c.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : e.color;
      c.beginPath();
      c.arc(sx, sy - 3, e.r, 0, Math.PI * 2);
      c.fill();
      // Top bevel highlight
      c.fillStyle = 'rgba(255,255,255,0.24)';
      c.beginPath();
      c.arc(sx - e.r * 0.25, sy - 3 - e.r * 0.3, e.r * 0.42, 0, Math.PI * 2);
      c.fill();
      // Cyber eyes
      c.fillStyle = '#0F172A';
      c.fillRect(sx - e.r * 0.45, sy - 6, e.r * 0.9, Math.max(3, e.r * 0.25));
      c.fillStyle = e.isBoss ? '#FACC15' : '#FEF08A';
      c.fillRect(sx - e.r * 0.32, sy - 5, 3, 2.5);
      c.fillRect(sx + e.r * 0.14, sy - 5, 3, 2.5);

      if (e.hp < e.maxHp && !e.isBoss) {
        const bw = e.r * 2;
        c.fillStyle = 'rgba(0,0,0,0.6)';
        c.fillRect(sx - bw / 2, sy - e.r - 9, bw, 3.5);
        c.fillStyle = '#FB7185';
        c.fillRect(sx - bw / 2, sy - e.r - 9, bw * Math.max(0, e.hp / e.maxHp), 3.5);
      }
    }

    // Player 2.5D Operator
    const px = g.x - camX;
    const py = g.y - camY;
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.beginPath();
    c.ellipse(px, py + 12, 14, 7, 0, 0, Math.PI * 2);
    c.fill();

    // Operator aura
    c.strokeStyle = g.invuln > 0 ? 'rgba(255,255,255,0.8)' : `${g.op.color}66`;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(px, py - 2, 17, 0, Math.PI * 2);
    c.stroke();

    // Torso + Helmet (2.5D)
    c.fillStyle = g.op.accent;
    c.beginPath();
    c.roundRect(px - 10, py - 10, 20, 18, 6);
    c.fill();
    c.fillStyle = g.op.color;
    c.beginPath();
    c.arc(px, py - 11, 9.5, 0, Math.PI * 2);
    c.fill();
    // Visor pointing towards facing
    c.fillStyle = '#0F172A';
    c.fillRect(px - 6 + g.facingX * 2.5, py - 13 + g.facingY * 1.5, 12, 4.5);
    c.fillStyle = '#E0F2FE';
    c.fillRect(px - 4 + g.facingX * 3, py - 12 + g.facingY * 1.5, 8, 2);

    // Player HP bar directly underneath
    const hpW = 34;
    c.fillStyle = 'rgba(0,0,0,0.65)';
    c.fillRect(px - hpW / 2, py + 17, hpW, 4.5);
    c.fillStyle = g.hp / g.maxHp > 0.35 ? '#34D399' : '#F43F5E';
    c.fillRect(px - hpW / 2, py + 17, hpW * Math.max(0, g.hp / g.maxHp), 4.5);

    // Bullets
    for (const b of g.bullets) {
      const sx = b.x - camX;
      const sy = b.y - camY;
      c.fillStyle = b.color;
      c.beginPath();
      c.arc(sx, sy, b.r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#FFF';
      c.beginPath();
      c.arc(sx, sy, b.r * 0.45, 0, Math.PI * 2);
      c.fill();
    }
    for (const eb of g.enemyBullets) {
      const sx = eb.x - camX;
      const sy = eb.y - camY;
      c.fillStyle = '#F43F5E';
      c.beginPath();
      c.arc(sx, sy, eb.r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#FEF08A';
      c.beginPath();
      c.arc(sx, sy, eb.r * 0.45, 0, Math.PI * 2);
      c.fill();
    }

    // Chain Lightning Arcs
    for (const arc of g.lightningArcs) {
      c.strokeStyle = '#FACC15';
      c.lineWidth = 2.6;
      c.beginPath();
      const x1 = arc.x1 - camX;
      const y1 = arc.y1 - camY;
      const x2 = arc.x2 - camX;
      const y2 = arc.y2 - camY;
      const mx = (x1 + x2) / 2 + (Math.random() - 0.5) * 18;
      const my = (y1 + y2) / 2 + (Math.random() - 0.5) * 18;
      c.moveTo(x1, y1);
      c.lineTo(mx, my);
      c.lineTo(x2, y2);
      c.stroke();
    }

    // Particles
    for (const p of g.particles) {
      c.globalAlpha = Math.max(0, p.life / p.maxLife);
      c.fillStyle = p.color;
      c.fillRect(p.x - camX - p.size / 2, p.y - camY - p.size / 2, p.size, p.size);
    }
    c.globalAlpha = 1;

    // Floating combat text
    c.textAlign = 'center';
    for (const f of g.floats) {
      c.globalAlpha = Math.min(1, f.life * 2);
      c.font = `900 ${f.size}px system-ui, sans-serif`;
      c.fillStyle = '#000';
      c.fillText(f.text, f.x - camX + 1, f.y - camY + 1);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x - camX, f.y - camY);
    }
    c.globalAlpha = 1;

    // Top XP Bar inside canvas
    c.fillStyle = 'rgba(15, 23, 42, 0.85)';
    c.fillRect(0, 0, W, 7);
    const xpPct = Math.min(1, g.xp / Math.max(1, g.xpNeeded));
    const grad = c.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, '#38BDF8');
    grad.addColorStop(1, '#E879F9');
    c.fillStyle = grad;
    c.fillRect(0, 0, W * xpPct, 7);

    // Boss HP Bar
    if (activeBoss) {
      c.fillStyle = 'rgba(15, 23, 42, 0.88)';
      c.fillRect(24, 14, W - 48, 16);
      c.fillStyle = '#F43F5E';
      c.fillRect(26, 16, (W - 52) * Math.max(0, activeBoss.hp / activeBoss.maxHp), 12);
      c.fillStyle = '#FFF';
      c.font = '800 9px system-ui, sans-serif';
      c.fillText(`⚠️ JEFE TITÁN · ${Math.max(0, Math.ceil(activeBoss.hp))} HP`, W / 2, 25);
    }

    // Hit vignette
    if (g.hitFlash > 0) {
      c.fillStyle = `rgba(244, 63, 94, ${(g.hitFlash * 1.1).toFixed(2)})`;
      c.fillRect(0, 0, W, H);
    }
  }

  function updateHud() {
    if (!g) return;
    const lvEl = container.querySelector('#sv-hud-lv');
    const timeEl = container.querySelector('#sv-hud-time');
    const killsEl = container.querySelector('#sv-hud-kills');
    const scoreEl = container.querySelector('#sv-hud-score');
    if (lvEl) lvEl.textContent = `NIV ${g.level}`;
    if (timeEl) {
      const m = Math.floor(g.elapsed / 60);
      const s = Math.floor(g.elapsed % 60);
      timeEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    if (killsEl) killsEl.textContent = `💀 ${g.kills}`;
    if (scoreEl) scoreEl.textContent = formatNum(Math.round(g.score));
    updateEmpButton();
  }

  function updateEmpButton() {
    const btn = container.querySelector('#sv-emp-btn');
    if (!btn || !g) return;
    const ready = g.empCharge >= 100;
    btn.disabled = !ready;
    btn.className = ready
      ? 'w-full py-3.5 px-3 rounded-2xl bg-gradient-to-r from-sky-400 via-cyan-300 to-fuchsia-400 text-slate-950 font-display font-black text-xs shadow-lg shadow-sky-500/30 active:scale-95 transition'
      : 'w-full py-3.5 px-3 rounded-2xl bg-slate-900/80 border border-white/10 text-slate-400 font-display font-bold text-xs transition';
    btn.textContent = ready ? '⚡ ONDA PEM ¡LISTA!' : `⚡ PEM ${Math.floor(g.empCharge)}%`;
  }

  function loop(ts) {
    if (unmounted || mode !== 'play') return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    stepGame(dt);
    drawScene();
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    stopLoop();
    lastTs = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startRun() {
    soundEngine.play('click');
    triggerHaptic('medium');
    g = createGameState();
    paused = false;
    levelUpChoices = null;
    freeRerollUsed = false;
    revivesUsed = 0;
    lastRunResult = null;
    mode = 'play';
    render();
    startLoop();
  }

  function renderLeaderboardSection() {
    const hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
    const list = lbScope === 'group' ? todayData.groupLeaderboard : todayData.leaderboard;
    return `
      <div class="glass rounded-2xl p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-display text-xs font-extrabold text-white">🏆 Ranking Supervivencia</h3>
          ${renderLeaderboardScopeToggleHtml(lbScope)}
        </div>
        ${
          list.length === 0
            ? `<p class="text-[11px] text-slate-400 text-center py-2">${
                lbScope === 'group' ? 'Todavía nadie de este grupo jugó hoy.' : 'Sé el primero en marcar récord hoy.'
              }</p>`
            : `<div class="space-y-1.5">
                ${list
                  .slice(0, 6)
                  .map(
                    (row, idx) => `
                  <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-900/60 border border-white/5 text-xs">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="font-display font-black w-5 text-center ${idx === 0 ? 'text-amber-300' : idx === 1 ? 'text-slate-300' : idx === 2 ? 'text-orange-300' : 'text-slate-500'}">#${idx + 1}</span>
                      <span class="font-semibold text-white truncate">${escapeHTML(row.playerName || 'Operador')}</span>
                      <span class="text-[10px] text-rose-300 font-bold">Niv.${row.waveOrLevel || 1}</span>
                    </div>
                    <span class="font-display font-black text-rose-300">${formatNum(row.score || 0)}</span>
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
    const selOp = getSelectedOp();
    const best = todayData.personalBest;
    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        <div class="glass-survivor rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-[10px] font-black text-rose-200 uppercase">⚔️ Roguelite 2.5D</span>
              <h2 class="font-display text-xl font-black text-white mt-1">Cyber Survivor 2099</h2>
              <p class="text-xs text-slate-300">Disparo automático, mejoras roguelite, Jefes Titán y Onda PEM.</p>
            </div>
            <div class="text-right shrink-0">
              <div class="text-[10px] text-slate-400 font-bold uppercase">Récord</div>
              <div class="font-display text-lg font-black text-rose-300">${formatNum(best?.score || 0)}</div>
            </div>
          </div>

          <button id="sv-play-btn" type="button"
            class="btn-hero-survivor w-full py-3.5 px-4 rounded-xl text-white font-display font-black text-sm tracking-wide active:scale-[0.98] transition">
            ▶ ENTRAR A LA ARENA 2099
          </button>
        </div>

        <div class="glass rounded-2xl p-3.5 space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="font-display text-xs font-extrabold text-white">🦾 Elegir Operador</h3>
            <span class="text-[10px] text-rose-300 font-bold">${selOp.name}</span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            ${OPERATORS.map((op) => {
              const unlocked = isUnlocked(op.id);
              const active = selOp.id === op.id;
              return `
                <button type="button" data-op-id="${op.id}"
                  class="p-2.5 rounded-xl border text-left transition active:scale-95 ${
                    active ? 'bg-rose-500/20 border-rose-400/70' : 'bg-slate-900/60 border-white/10'
                  }">
                  <div class="flex items-center justify-between">
                    <span class="w-4 h-4 rounded-full inline-block" style="background:${op.color};box-shadow:0 0 8px ${op.color}"></span>
                    <span class="text-[10px] font-black ${active ? 'text-rose-200' : unlocked ? 'text-emerald-300' : 'text-amber-300'}">
                      ${active ? '✓ Activo' : unlocked ? 'Elegir' : op.tag}
                    </span>
                  </div>
                  <div class="font-display text-xs font-black text-white mt-1.5 truncate">${op.short}</div>
                  <div class="text-[10px] text-slate-400 truncate">${op.hp} HP · ${Math.round(op.speed * 100)}% Vel</div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${
          !ctx.state.profile?.isPro
            ? renderProBannerHtml({
                headline: 'Fénix Prime PRO + Triple Mejora gratis',
                perk: 'Desbloqueá los 4 operadores, llevate las 3 mejoras sin anuncios y jugá las 21 apps sin límites.',
              })
            : ''
        }
        ${renderLeaderboardSection()}
      </div>
    `;

    container.querySelector('#sv-play-btn').addEventListener('click', startRun);
    container.querySelectorAll('[data-op-id]').forEach((btn) => {
      btn.addEventListener('click', () => handleSelectOperator(btn.dataset.opId));
    });
    container.querySelectorAll('[data-lb-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbScope = btn.dataset.lbScope;
        render();
      });
    });
    bindShopTriggers(container, ctx);
  }

  function renderPlay() {
    container.innerHTML = `
      <div class="game-shell-playing screen-enter">
        <div class="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl glass-subtle text-[11px] font-extrabold shrink-0">
          <span id="sv-hud-lv" class="px-2 py-0.5 rounded-lg bg-rose-500/25 text-rose-200">NIV 1</span>
          <span id="sv-hud-time" class="text-slate-200 font-mono">00:00</span>
          <span id="sv-hud-kills" class="text-amber-300">💀 0</span>
          <span id="sv-hud-score" class="font-display font-black text-white">0</span>
        </div>

        <div class="relative w-full flex-1 min-h-0 flex items-center justify-center">
          <canvas id="sv-canvas" width="${W}" height="${H}"
            class="w-full max-w-[390px] max-h-full aspect-[36/47] rounded-2xl border border-rose-400/35 bg-[#070B16] shadow-2xl touch-none select-none"></canvas>
          <div id="sv-lvl-overlay" class="hidden absolute inset-0 z-20 flex items-center justify-center p-2 bg-slate-950/75 backdrop-blur-sm rounded-2xl"></div>
        </div>

        <div class="game-controls-dock">
          <div class="flex items-center justify-between gap-3">
            <div id="sv-joystick" class="relative w-[104px] h-[104px] rounded-full bg-slate-900/80 border-2 border-rose-400/40 shrink-0 touch-none select-none flex items-center justify-center">
              <div class="w-10 h-10 rounded-full border border-white/10 pointer-events-none"></div>
              <div id="sv-knob" class="absolute w-11 h-11 rounded-full bg-gradient-to-br from-rose-400 to-fuchsia-500 shadow-lg shadow-rose-500/40 pointer-events-none"
                style="transform: translate(0px, 0px)"></div>
            </div>

            <div class="flex-1 space-y-2">
              <button id="sv-emp-btn" type="button"
                class="w-full py-3.5 px-3 rounded-2xl bg-gradient-to-r from-sky-400 via-cyan-300 to-fuchsia-400 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
                ⚡ ONDA PEM ¡LISTA!
              </button>
              <div class="grid grid-cols-2 gap-2">
                <button id="sv-pause-btn" type="button" class="py-2 rounded-xl glass-subtle text-[11px] font-bold text-slate-200">⏸ Pausa</button>
                <button id="sv-exit-btn" type="button" class="py-2 rounded-xl glass-subtle text-[11px] font-bold text-slate-300">Salir</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind Joystick (dedicated pad + optional direct drag on canvas)
    const joyEl = container.querySelector('#sv-joystick');
    const knobEl = container.querySelector('#sv-knob');
    const canvasEl = container.querySelector('#sv-canvas');

    const updateKnob = (dx, dy) => {
      const maxR = 32;
      knobEl.style.transform = `translate(${(dx * maxR).toFixed(1)}px, ${(dy * maxR).toFixed(1)}px)`;
    };

    const startJoy = (ev, useCenter) => {
      if (levelUpChoices || paused) return;
      ev.preventDefault();
      const rect = joyEl.getBoundingClientRect();
      joyState.active = true;
      joyState.pointerId = ev.pointerId;
      joyState.originX = useCenter ? rect.left + rect.width / 2 : ev.clientX;
      joyState.originY = useCenter ? rect.top + rect.height / 2 : ev.clientY;
      try {
        ev.currentTarget.setPointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
      moveJoy(ev);
    };

    const moveJoy = (ev) => {
      if (!joyState.active || joyState.pointerId !== ev.pointerId) return;
      const dx = ev.clientX - joyState.originX;
      const dy = ev.clientY - joyState.originY;
      const dist = Math.hypot(dx, dy);
      const maxDist = 38;
      if (dist < 4) {
        joyState.dx = 0;
        joyState.dy = 0;
      } else {
        const mag = Math.min(1, dist / maxDist);
        joyState.dx = (dx / dist) * mag;
        joyState.dy = (dy / dist) * mag;
      }
      updateKnob(joyState.dx, joyState.dy);
    };

    const endJoy = (ev) => {
      if (joyState.pointerId !== ev.pointerId) return;
      joyState.active = false;
      joyState.pointerId = null;
      joyState.dx = 0;
      joyState.dy = 0;
      updateKnob(0, 0);
    };

    joyEl.addEventListener('pointerdown', (e) => startJoy(e, true));
    joyEl.addEventListener('pointermove', moveJoy);
    joyEl.addEventListener('pointerup', endJoy);
    joyEl.addEventListener('pointercancel', endJoy);

    canvasEl.addEventListener('pointerdown', (e) => startJoy(e, false));
    canvasEl.addEventListener('pointermove', moveJoy);
    canvasEl.addEventListener('pointerup', endJoy);
    canvasEl.addEventListener('pointercancel', endJoy);

    container.querySelector('#sv-emp-btn').addEventListener('click', () => triggerEmp(false));
    container.querySelector('#sv-pause-btn').addEventListener('click', () => {
      paused = !paused;
      const btn = container.querySelector('#sv-pause-btn');
      if (btn) btn.textContent = paused ? '▶ Seguir' : '⏸ Pausa';
      if (!paused) lastTs = performance.now();
    });
    container.querySelector('#sv-exit-btn').addEventListener('click', () => {
      stopLoop();
      mode = 'menu';
      render();
    });

    drawScene();
    updateHud();
  }

  function renderGameOver() {
    const score = Math.round(g?.score || 0);
    const coinsAward = lastRunResult?.coinsAward || (score > 0 ? Math.max(15, Math.min(95, Math.round(score / 120))) : 0);
    const canRevive = revivesUsed < 2;
    const mins = Math.floor((g?.elapsed || 0) / 60);
    const secs = Math.floor((g?.elapsed || 0) % 60);
    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        <div class="glass-survivor rounded-2xl p-4 text-center space-y-1.5">
          <div class="text-3xl">⚔️💥</div>
          <p class="text-[10px] font-black uppercase text-rose-300">Operador Caído en 2099</p>
          <h2 class="font-display text-2xl font-black text-white">${formatNum(score)} pts</h2>
          <p class="text-[11px] text-slate-300">Nivel ${g?.level || 1} · 💀 ${g?.kills || 0} bajas · ⏱ ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}</p>
        </div>

        ${
          canRevive
            ? `<button id="sv-revive-btn" type="button"
                class="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
                ${ctx.state.profile?.isPro ? '⭐ REVIVIR PRO (100% HP + PEM)' : '🎬 REVIVIR CON ONDA PEM (100% HP)'}
              </button>`
            : ''
        }

        <button id="sv-double-btn" type="button"
          class="hidden w-full py-3 px-4 rounded-xl bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 font-display font-black text-xs active:scale-95 transition">
        </button>

        <div class="grid grid-cols-2 gap-2">
          <button id="sv-retry-btn" type="button"
            class="btn-hero-survivor py-3 px-3 rounded-xl text-white font-display font-black text-xs active:scale-95 transition">
            ↻ OTRA PARTIDA
          </button>
          <button id="sv-share-btn" type="button"
            class="py-3 px-3 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-200 font-display font-black text-xs active:scale-95 transition">
            📣 RETAR GRUPO
          </button>
        </div>

        <button id="sv-menu-btn" type="button" class="w-full py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-300">
          🦾 Cambiar Operador
        </button>

        ${renderLeaderboardSection()}
      </div>
    `;

    if (coinsAward > 0) {
      attachDoubleRewardButton(container.querySelector('#sv-double-btn'), ctx, { baseCoins: coinsAward });
    }
    container.querySelector('#sv-revive-btn')?.addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        revivesUsed += 1;
        g.hp = g.maxHp;
        g.invuln = 2.6;
        mode = 'play';
        render();
        triggerEmp(true);
        startLoop();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });
    container.querySelector('#sv-retry-btn').addEventListener('click', startRun);
    container.querySelector('#sv-menu-btn').addEventListener('click', () => {
      mode = 'menu';
      render();
    });
    container.querySelector('#sv-share-btn').addEventListener('click', async () => {
      const shareUrl = buildAppShareUrl({
        startParam: 'survivor',
        botUsername: ctx.state.config?.botUsername,
        appShortName: ctx.state.config?.appShortName,
        fallbackQuery: { app: 'survivor' },
      });
      const text = `⚔️ Sobreviví ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} (Nivel ${g?.level || 1}, ${g?.kills || 0} bajas, ${formatNum(score)} pts) en Cyber Survivor 2099. ¿Aguantás más? 👇`;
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

  function onKeyDown(e) {
    if (mode !== 'play') return;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keyState.up = true;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keyState.down = true;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyState.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyState.right = true;
    if (e.key === ' ') {
      e.preventDefault();
      triggerEmp(false);
    }
  }
  function onKeyUp(e) {
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keyState.up = false;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keyState.down = false;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyState.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyState.right = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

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
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
