/**
 * App #21 de F3nix Hub: ☕ F3NIX EMPIRE 2.5D — Café & Parrilla Cyber Tycoon (Estilo Pizza Ready! + Catizen Offline).
 * - Joystick 360° en dock inferior: apilás bandejas 2.5D desde las Estaciones de Cocina y atendés clientes en mostrador/mesas.
 * - Robots Meseros IA autónomos, monedas físicas volando al jugador, 4 mejoras rápidas en vivo y 4 Temas 2.5D.
 * - Persistencia real en localStorage + Supabase (empire_state) + Ganancias Offline hasta 3 horas con Adsgram 🎬 Cobrar ×2.
 * - Boosters Adsgram/PRO: 🎬 ×2 Ganancia (3 min) y 🎬 Robot VIP (3 min) + Ranking Global | Grupo de Fortuna Total.
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { launchConfetti } from '../../confetti.js';
import { escapeHTML, formatNum } from '../../core/utils.js';
import {
  renderProBannerHtml,
  bindShopTriggers,
  showQuickCoinsPrompt,
  renderLeaderboardScopeToggleHtml,
} from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const W = 360;
const H = 446;
const LOCAL_STORAGE_KEY = 'f3nix_empire_v1';
const MAX_OFFLINE_SEC = 3 * 3600; // 3 horas máx.

const THEMES = [
  { id: 'cyber_cafe', name: 'Café & Parrilla', short: 'Café Cyber', tag: 'Gratis', priceCoins: 0, proFree: true, floorA: '#1A130D', floorB: '#231A12', accent: '#F59E0B', counter: '#78350F', neon: '#FBBF24', dishEmoji: '☕' },
  { id: 'neon_bistro', name: 'Bistró Tokio 86', short: 'Tokio 86', tag: '220 ⚡', priceCoins: 220, proFree: true, floorA: '#160B1E', floorB: '#1F102A', accent: '#EC4899', counter: '#831843', neon: '#F472B6', dishEmoji: '🍜' },
  { id: 'space_hub', name: 'Estación Orbital', short: 'Orbital', tag: '400 ⚡', priceCoins: 400, proFree: true, floorA: '#091525', floorB: '#0E1F35', accent: '#38BDF8', counter: '#0C4A6E', neon: '#7DD3FC', dishEmoji: '⚡' },
  { id: 'gold_palace', name: 'Imperio Fénix PRO', short: 'Palacio PRO', tag: '750 ⚡ · PRO', priceCoins: 750, proFree: true, floorA: '#181207', floorB: '#251C0A', accent: '#FACC15', counter: '#713F12', neon: '#FEF08A', dishEmoji: '👑' },
];

function defaultEmpireState() {
  return {
    cash: 60,
    totalEarned: 60,
    robots: 0,
    stations: 1,
    speedLv: 1,
    menuLv: 1,
    served: 0,
    milestoneCoinsClaimed: 0,
    lastSavedAt: Date.now(),
  };
}

function sanitizeEmpireState(raw) {
  const base = defaultEmpireState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    cash: Math.max(0, Math.floor(Number(raw.cash) || base.cash)),
    totalEarned: Math.max(60, Math.floor(Number(raw.totalEarned) || base.totalEarned)),
    robots: Math.max(0, Math.min(6, Math.floor(Number(raw.robots) || 0))),
    stations: Math.max(1, Math.min(4, Math.floor(Number(raw.stations) || 1))),
    speedLv: Math.max(1, Math.min(8, Math.floor(Number(raw.speedLv) || 1))),
    menuLv: Math.max(1, Math.min(12, Math.floor(Number(raw.menuLv) || 1))),
    served: Math.max(0, Math.floor(Number(raw.served) || 0)),
    milestoneCoinsClaimed: Math.max(0, Math.floor(Number(raw.milestoneCoinsClaimed) || 0)),
    lastSavedAt: Number(raw.lastSavedAt) || Date.now(),
  };
}

function formatCash(n) {
  const v = Math.floor(Number(n) || 0);
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${formatNum(v)}`;
}

export function mountEmpireApp(container, ctx) {
  let mode = 'menu'; // menu | play
  let lbScope = 'global';
  let todayData = {
    leaderboard: [],
    groupLeaderboard: [],
    personalBest: null,
    selectedSkin: ctx.state.profile?.empireSkin || 'cyber_cafe',
    unlockedSkins: ctx.state.profile?.empireUnlocked || ['cyber_cafe'],
  };

  let emp = loadBestEmpireState();
  let offlinePending = computeOfflineEarnings(emp);

  let sim = null;
  let rafId = null;
  let saveTimer = null;
  let lastTs = 0;
  let unmounted = false;
  let boostDoubleUntil = 0;
  let vipRobotUntil = 0;
  let keyState = { up: false, down: false, left: false, right: false };
  let joyState = { active: false, pointerId: null, dx: 0, dy: 0, originX: 0, originY: 0 };

  function loadBestEmpireState() {
    let localRaw = null;
    try {
      const s = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (s) localRaw = JSON.parse(s);
    } catch {
      // ignore
    }
    const cloudRaw = ctx.state.profile?.empireState && Object.keys(ctx.state.profile.empireState).length > 0
      ? ctx.state.profile.empireState
      : null;
    const localState = localRaw ? sanitizeEmpireState(localRaw) : null;
    const cloudState = cloudRaw ? sanitizeEmpireState(cloudRaw) : null;
    if (localState && cloudState) {
      return localState.totalEarned >= cloudState.totalEarned ? localState : cloudState;
    }
    return cloudState || localState || defaultEmpireState();
  }

  function getPassivePerSec(st) {
    // Passive $/sec generated while offline (robots + stations + menu level)
    const dishVal = getDishPrice(st);
    const botThroughput = (0.35 + st.robots * 0.55) * (0.7 + st.stations * 0.3);
    return Math.max(1, Math.round(dishVal * botThroughput * 0.42));
  }

  function computeOfflineEarnings(st) {
    const now = Date.now();
    const diffSec = Math.floor((now - (st.lastSavedAt || now)) / 1000);
    if (diffSec < 35) return null;
    const cappedSec = Math.min(MAX_OFFLINE_SEC, diffSec);
    const rate = getPassivePerSec(st);
    const amount = Math.floor(rate * cappedSec);
    if (amount < 25) return null;
    return { seconds: cappedSec, amount };
  }

  function getDishPrice(st = emp) {
    return Math.round(18 * Math.pow(1.36, st.menuLv - 1));
  }
  function getCarryCap(st = emp) {
    return 2 + Math.floor(st.speedLv / 2);
  }
  function getShopLevel(st = emp) {
    return 1 + st.robots + (st.stations - 1) + Math.floor((st.menuLv - 1) / 2);
  }

  function getUpgradeCost(kind) {
    if (kind === 'robot') return Math.round(95 * Math.pow(2.15, emp.robots));
    if (kind === 'station') return Math.round(140 * Math.pow(2.5, emp.stations - 1));
    if (kind === 'speed') return Math.round(75 * Math.pow(1.85, emp.speedLv - 1));
    if (kind === 'menu') return Math.round(85 * Math.pow(1.78, emp.menuLv - 1));
    return 999999;
  }

  function getSelectedThemeId() {
    return ctx.state.profile?.empireSkin || todayData.selectedSkin || 'cyber_cafe';
  }
  function getSelectedTheme() {
    return THEMES.find((t) => t.id === getSelectedThemeId()) || THEMES[0];
  }
  function isUnlocked(id) {
    if (id === 'cyber_cafe' || ctx.state.profile?.isPro) return true;
    const list = ctx.state.profile?.empireUnlocked || todayData.unlockedSkins || ['cyber_cafe'];
    return list.includes(id);
  }

  function persistLocal() {
    emp.lastSavedAt = Date.now();
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(emp));
    } catch {
      // ignore
    }
  }

  async function persistCloud(syncLeaderboard = false) {
    persistLocal();
    try {
      await api.saveEmpireState({ ...emp });
      if (syncLeaderboard && emp.totalEarned >= 120) {
        const res = await api.submitArcadeRun('empire', {
          score: Math.min(5_000_000, Math.round(emp.totalEarned)),
          waveOrLevel: getShopLevel(emp),
          extraStat: emp.served,
          skinId: getSelectedThemeId(),
          chatInstance: ctx.state.tgCtx?.chatInstance || null,
          playerName: ctx.state.profile?.firstName || '',
        });
        if (unmounted) return;
        if (res.profile) ctx.updateProfile(res.profile);
        if (res.leaderboard) todayData.leaderboard = res.leaderboard;
        if (res.groupLeaderboard) todayData.groupLeaderboard = res.groupLeaderboard;
        if (res.coinsAward > 0 && syncLeaderboard) {
          ctx.showToast(`¡Récord guardado! +${res.coinsAward} ⚡ Coins`, '☕');
        }
      }
    } catch {
      // keep local safe
    }
  }

  async function refreshLeaderboard() {
    try {
      const data = await api.getArcadeToday('empire', ctx.state.tgCtx?.chatInstance || null);
      if (unmounted) return;
      todayData = {
        ...todayData,
        leaderboard: data.leaderboard || [],
        groupLeaderboard: data.groupLeaderboard || [],
        personalBest: data.personalBest || null,
        selectedSkin: data.selectedSkin || getSelectedThemeId(),
        unlockedSkins: data.unlockedSkins || todayData.unlockedSkins,
      };
      if (mode === 'menu') render();
    } catch {
      // ignore
    }
  }

  async function handleSelectTheme(themeId) {
    const t = THEMES.find((x) => x.id === themeId);
    if (!t) return;
    soundEngine.play('click');
    try {
      const res = await api.selectArcadeSkin('empire', themeId);
      if (res.profile) ctx.updateProfile(res.profile);
      todayData.selectedSkin = themeId;
      if (!todayData.unlockedSkins.includes(themeId)) todayData.unlockedSkins.push(themeId);
      ctx.showToast(res.purchased ? `Local "${t.name}" desbloqueado` : `Estilo "${t.name}" activado`, '☕');
      triggerHaptic('medium');
      render();
    } catch (err) {
      if (err?.status === 402 || /insuficientes/i.test(err?.message || '')) {
        showQuickCoinsPrompt(ctx, {
          itemName: t.name,
          priceCoins: t.priceCoins,
          onCoinsAdded: () => render(),
        });
      } else {
        ctx.showToast(err?.message || 'No se pudo aplicar', '⚠️');
      }
    }
  }

  // --- Simulation (2.5D Café Floor) ---
  function createSimulation() {
    const stationCoords = [
      { x: 74, y: 88 },
      { x: 180, y: 88 },
      { x: 286, y: 88 },
      { x: 74, y: 170 },
    ];
    const tableCoords = [
      { x: 78, y: 296 },
      { x: 180, y: 296 },
      { x: 282, y: 296 },
      { x: 128, y: 382 },
      { x: 234, y: 382 },
    ];
    const stations = stationCoords.map((pos, idx) => ({
      id: idx,
      x: pos.x,
      y: pos.y,
      progress: 0,
      stock: idx === 0 ? 2 : 0,
      maxStock: 5,
    }));
    const tables = tableCoords.map((pos, idx) => ({
      id: idx,
      x: pos.x,
      y: pos.y,
      customer: null,
      spawnCd: 0.6 + idx * 0.7,
    }));
    return {
      player: { x: 180, y: 196, vx: 0, vy: 0, trays: 0, bob: 0 },
      stations,
      tables,
      bots: [],
      coins: [],
      floats: [],
      particles: [],
    };
  }

  function syncBotsCount() {
    if (!sim) return;
    const vipActive = Date.now() < vipRobotUntil;
    const desired = emp.robots + (vipActive ? 1 : 0);
    while (sim.bots.length < desired) {
      const isVip = vipActive && sim.bots.length === desired - 1;
      sim.bots.push({
        x: 165 + Math.random() * 30,
        y: 175 + Math.random() * 25,
        trays: 0,
        isVip,
        bob: Math.random() * 6,
      });
    }
    if (sim.bots.length > desired) {
      sim.bots.length = desired;
    }
    if (sim.bots.length > 0) {
      sim.bots.forEach((b, idx) => {
        b.isVip = vipActive && idx === sim.bots.length - 1;
      });
    }
  }

  function earnCash(amount, x, y, showCoinText = true) {
    const mult = Date.now() < boostDoubleUntil ? 2 : 1;
    const finalAmt = Math.max(1, Math.round(amount * mult));
    emp.cash += finalAmt;
    emp.totalEarned += finalAmt;
    if (sim && showCoinText) {
      sim.floats.push({
        x,
        y: y - 12,
        text: `+${formatCash(finalAmt)}${mult > 1 ? ' ×2' : ''}`,
        color: mult > 1 ? '#FACC15' : '#34D399',
        life: 0.9,
      });
    }
  }

  function spawnCustomerAt(table) {
    const colors = ['#38BDF8', '#EC4899', '#A855F7', '#34D399', '#FB923C', '#FACC15'];
    const want = 1 + (Math.random() < 0.38 ? 1 : 0) + (emp.stations >= 3 && Math.random() < 0.25 ? 1 : 0);
    table.customer = {
      color: colors[Math.floor(Math.random() * colors.length)],
      want,
      received: 0,
      happyTimer: 0,
    };
  }

  function dropCashStack(x, y, amount) {
    if (!sim) return;
    sim.coins.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y + 8 + (Math.random() - 0.5) * 10,
      amount,
      age: 0,
    });
  }

  function buyUpgrade(kind) {
    const cost = getUpgradeCost(kind);
    if (kind === 'robot' && emp.robots >= 6) return;
    if (kind === 'station' && emp.stations >= 4) return;
    if (kind === 'speed' && emp.speedLv >= 8) return;
    if (kind === 'menu' && emp.menuLv >= 12) return;
    if (emp.cash < cost) {
      soundEngine.play('wrong');
      ctx.showToast(`Te faltan ${formatCash(cost - emp.cash)}`, '💰');
      return;
    }
    emp.cash -= cost;
    if (kind === 'robot') emp.robots += 1;
    if (kind === 'station') emp.stations += 1;
    if (kind === 'speed') emp.speedLv += 1;
    if (kind === 'menu') emp.menuLv += 1;
    soundEngine.play('powerup');
    triggerHaptic('medium');
    syncBotsCount();
    if (sim) {
      sim.floats.push({ x: sim.player.x, y: sim.player.y - 32, text: '⬆ ¡MEJORA!', color: '#FACC15', life: 1.0 });
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        sim.particles.push({
          x: sim.player.x,
          y: sim.player.y,
          vx: Math.cos(a) * 110,
          vy: Math.sin(a) * 110,
          color: '#FACC15',
          life: 0.45,
          size: 3.5,
        });
      }
    }
    updateUpgradeButtons();
    updateHud();
    persistCloud(false);
  }

  function stepSim(dt) {
    if (!sim) return;
    syncBotsCount();
    const theme = getSelectedTheme();
    const cap = getCarryCap(emp);
    const pSpd = 128 + (emp.speedLv - 1) * 15;

    // Player movement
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
      sim.player.x = Math.max(26, Math.min(W - 26, sim.player.x + nx * pSpd * dt));
      sim.player.y = Math.max(106, Math.min(H - 26, sim.player.y + ny * pSpd * dt));
      sim.player.bob += dt * 13;
    }

    // Kitchen stations produce trays
    const cookRate = 0.55 + (emp.speedLv - 1) * 0.1 + (emp.stations - 1) * 0.08;
    for (let i = 0; i < emp.stations; i++) {
      const st = sim.stations[i];
      if (st.stock < st.maxStock) {
        st.progress += cookRate * dt;
        if (st.progress >= 1) {
          st.progress = 0;
          st.stock += 1;
        }
      }
      // Player picks up trays when near station
      if (st.stock > 0 && sim.player.trays < cap && Math.hypot(sim.player.x - st.x, sim.player.y - (st.y + 24)) < 42) {
        st.stock -= 1;
        sim.player.trays += 1;
        soundEngine.play('tick');
        triggerHaptic('light');
      }
    }

    // Customers at tables
    const activeTables = Math.min(sim.tables.length, 2 + emp.stations);
    for (let i = 0; i < activeTables; i++) {
      const tb = sim.tables[i];
      if (!tb.customer) {
        tb.spawnCd -= dt;
        if (tb.spawnCd <= 0) spawnCustomerAt(tb);
        continue;
      }
      if (tb.customer.happyTimer > 0) {
        tb.customer.happyTimer -= dt;
        if (tb.customer.happyTimer <= 0) {
          tb.customer = null;
          tb.spawnCd = Math.max(0.8, 2.2 - emp.stations * 0.25);
        }
        continue;
      }

      // Player serves customer
      if (
        sim.player.trays > 0 &&
        tb.customer.received < tb.customer.want &&
        Math.hypot(sim.player.x - tb.x, sim.player.y - tb.y) < 46
      ) {
        sim.player.trays -= 1;
        tb.customer.received += 1;
        soundEngine.play('coin');
        triggerHaptic('light');
        if (tb.customer.received >= tb.customer.want) {
          emp.served += 1;
          tb.customer.happyTimer = 0.7;
          dropCashStack(tb.x, tb.y + 10, getDishPrice(emp) * tb.customer.want);
          sim.floats.push({ x: tb.x, y: tb.y - 26, text: `${theme.dishEmoji} ¡Listo!`, color: '#FEF08A', life: 0.75 });
        }
      }
    }

    // AI Waiter Robots
    for (const bot of sim.bots) {
      const botSpd = (bot.isVip ? 165 : 92) + (emp.speedLv - 1) * 10;
      const botCap = bot.isVip ? 3 : 2;
      let targetX = 180;
      let targetY = 190;
      let action = null;

      if (bot.trays < botCap) {
        // Find station with stock
        let bestSt = null;
        let bestD = 9999;
        for (let i = 0; i < emp.stations; i++) {
          const st = sim.stations[i];
          if (st.stock > 0) {
            const d = Math.hypot(st.x - bot.x, st.y + 24 - bot.y);
            if (d < bestD) {
              bestD = d;
              bestSt = st;
            }
          }
        }
        if (bestSt) {
          targetX = bestSt.x;
          targetY = bestSt.y + 26;
          action = { type: 'pickup', st: bestSt };
        }
      }
      if (!action && bot.trays > 0) {
        let bestTb = null;
        let bestD = 9999;
        for (let i = 0; i < activeTables; i++) {
          const tb = sim.tables[i];
          if (tb.customer && tb.customer.happyTimer <= 0 && tb.customer.received < tb.customer.want) {
            const d = Math.hypot(tb.x - bot.x, tb.y - 22 - bot.y);
            if (d < bestD) {
              bestD = d;
              bestTb = tb;
            }
          }
        }
        if (bestTb) {
          targetX = bestTb.x;
          targetY = bestTb.y - 22;
          action = { type: 'serve', tb: bestTb };
        }
      }

      const dx = targetX - bot.x;
      const dy = targetY - bot.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        bot.x += (dx / dist) * botSpd * dt;
        bot.y += (dy / dist) * botSpd * dt;
        bot.bob += dt * 11;
      } else if (action) {
        if (action.type === 'pickup' && action.st.stock > 0 && bot.trays < botCap) {
          action.st.stock -= 1;
          bot.trays += 1;
        } else if (action.type === 'serve' && action.tb.customer && action.tb.customer.received < action.tb.customer.want) {
          bot.trays -= 1;
          action.tb.customer.received += 1;
          if (action.tb.customer.received >= action.tb.customer.want) {
            emp.served += 1;
            action.tb.customer.happyTimer = 0.65;
            earnCash(getDishPrice(emp) * action.tb.customer.want, action.tb.x, action.tb.y, true);
          }
        }
      }
    }

    // Physical Cash Stacks (magnetic pickup by player + auto-collect after 3.2s)
    for (let i = sim.coins.length - 1; i >= 0; i--) {
      const c = sim.coins[i];
      c.age += dt;
      const dx = sim.player.x - c.x;
      const dy = sim.player.y - c.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 85 || c.age > 2.6) {
        c.x += (dx / (dist || 1)) * 320 * dt;
        c.y += (dy / (dist || 1)) * 320 * dt;
      }
      if (dist < 20 || c.age > 3.6) {
        sim.coins.splice(i, 1);
        earnCash(c.amount, sim.player.x, sim.player.y - 10, true);
        soundEngine.play('coin');
      }
    }

    for (let i = sim.particles.length - 1; i >= 0; i--) {
      const p = sim.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) sim.particles.splice(i, 1);
    }
    for (let i = sim.floats.length - 1; i >= 0; i--) {
      const f = sim.floats[i];
      f.y -= 26 * dt;
      f.life -= dt;
      if (f.life <= 0) sim.floats.splice(i, 1);
    }

    updateHud();
    updateUpgradeButtons();
  }

  function drawScene() {
    const canvas = container.querySelector('#em-canvas');
    if (!canvas || !sim) return;
    const c = canvas.getContext('2d');
    const theme = getSelectedTheme();

    // Checkered 2.5D Café Floor
    const tile = 36;
    for (let y = 0; y < H; y += tile) {
      for (let x = 0; x < W; x += tile) {
        const even = ((x / tile) + (y / tile)) % 2 === 0;
        c.fillStyle = even ? theme.floorA : theme.floorB;
        c.fillRect(x, y, tile, tile);
      }
    }

    // Back wall header strip (2.5D depth)
    c.fillStyle = '#090D18';
    c.fillRect(0, 0, W, 52);
    c.fillStyle = theme.accent;
    c.fillRect(0, 49, W, 3);
    c.font = '900 11px system-ui, sans-serif';
    c.fillStyle = theme.neon;
    c.textAlign = 'center';
    c.fillText(`${theme.dishEmoji} ${theme.name.toUpperCase()} · NIV.${getShopLevel(emp)}`, W / 2, 22);
    c.font = '700 9px system-ui, sans-serif';
    c.fillStyle = '#94A3B8';
    c.fillText(`Plato: ${formatCash(getDishPrice(emp))} · Offline: ${formatCash(getPassivePerSec(emp))}/s`, W / 2, 38);

    // Kitchen Stations (2.5D counters)
    for (let i = 0; i < sim.stations.length; i++) {
      const st = sim.stations[i];
      const unlocked = i < emp.stations;
      // Shadow
      c.fillStyle = 'rgba(0,0,0,0.4)';
      c.beginPath();
      c.roundRect(st.x - 36, st.y - 10, 72, 34, 8);
      c.fill();

      if (!unlocked) {
        c.strokeStyle = 'rgba(255,255,255,0.16)';
        c.setLineDash([4, 4]);
        c.lineWidth = 1.5;
        c.strokeRect(st.x - 32, st.y - 16, 64, 30);
        c.setLineDash([]);
        c.fillStyle = '#64748B';
        c.font = '800 9px system-ui, sans-serif';
        c.fillText('🔒 Estación', st.x, st.y + 3);
        continue;
      }

      // 3D front face
      c.fillStyle = '#1E293B';
      c.beginPath();
      c.roundRect(st.x - 34, st.y - 6, 68, 26, 6);
      c.fill();
      // Top bevel counter
      c.fillStyle = theme.counter;
      c.beginPath();
      c.roundRect(st.x - 34, st.y - 18, 68, 18, 6);
      c.fill();
      c.strokeStyle = theme.neon;
      c.lineWidth = 1.4;
      c.stroke();

      // Cooking bar
      c.fillStyle = 'rgba(0,0,0,0.6)';
      c.fillRect(st.x - 24, st.y + 10, 48, 4.5);
      c.fillStyle = '#34D399';
      c.fillRect(st.x - 24, st.y + 10, 48 * st.progress, 4.5);

      // Stacked trays on counter (2.5D)
      for (let t = 0; t < st.stock; t++) {
        const ty = st.y - 13 - t * 6;
        c.fillStyle = '#F8FAFC';
        c.beginPath();
        c.ellipse(st.x, ty, 13, 5, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = theme.accent;
        c.beginPath();
        c.arc(st.x, ty - 2, 4.5, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Dining Tables & Customers (2.5D)
    const activeTables = Math.min(sim.tables.length, 2 + emp.stations);
    for (let i = 0; i < activeTables; i++) {
      const tb = sim.tables[i];
      // Table shadow + 2.5D round top
      c.fillStyle = 'rgba(0,0,0,0.42)';
      c.beginPath();
      c.ellipse(tb.x, tb.y + 12, 26, 12, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#334155';
      c.fillRect(tb.x - 4, tb.y - 2, 8, 14);
      c.fillStyle = theme.counter;
      c.beginPath();
      c.ellipse(tb.x, tb.y - 3, 24, 11, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = `${theme.neon}88`;
      c.lineWidth = 1.2;
      c.stroke();

      // Customer
      if (tb.customer) {
        const cust = tb.customer;
        const cx = tb.x;
        const cy = tb.y + 20;
        c.fillStyle = 'rgba(0,0,0,0.4)';
        c.beginPath();
        c.ellipse(cx, cy + 8, 12, 6, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = cust.color;
        c.beginPath();
        c.roundRect(cx - 9, cy - 8, 18, 14, 5);
        c.fill();
        c.fillStyle = '#FDE68A';
        c.beginPath();
        c.arc(cx, cy - 11, 7.5, 0, Math.PI * 2);
        c.fill();

        // Order bubble
        const remain = Math.max(0, cust.want - cust.received);
        c.fillStyle = 'rgba(15, 23, 42, 0.92)';
        c.beginPath();
        c.roundRect(tb.x - 20, tb.y - 34, 40, 20, 8);
        c.fill();
        c.strokeStyle = remain === 0 ? '#34D399' : theme.neon;
        c.lineWidth = 1.2;
        c.stroke();
        c.font = '800 10px system-ui, sans-serif';
        c.fillStyle = '#FFF';
        c.fillText(remain === 0 ? '💚 OK!' : `${theme.dishEmoji}×${remain}`, tb.x, tb.y - 21);
      }
    }

    // Physical Cash Stacks
    for (const coin of sim.coins) {
      c.fillStyle = 'rgba(0,0,0,0.4)';
      c.beginPath();
      c.ellipse(coin.x, coin.y + 5, 11, 5, 0, 0, Math.PI * 2);
      c.fill();
      for (let k = 0; k < 3; k++) {
        c.fillStyle = k === 2 ? '#4ADE80' : '#16A34A';
        c.fillRect(coin.x - 8, coin.y - k * 3.5, 16, 6);
        c.strokeStyle = '#DCFCE7';
        c.lineWidth = 0.8;
        c.strokeRect(coin.x - 8, coin.y - k * 3.5, 16, 6);
      }
    }

    // AI Waiter Robots
    for (const bot of sim.bots) {
      const by = bot.y + Math.sin(bot.bob) * 2;
      c.fillStyle = 'rgba(0,0,0,0.42)';
      c.beginPath();
      c.ellipse(bot.x, bot.y + 11, 11, 5.5, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = bot.isVip ? '#FACC15' : '#38BDF8';
      c.beginPath();
      c.roundRect(bot.x - 9, by - 10, 18, 17, 6);
      c.fill();
      c.fillStyle = '#0F172A';
      c.fillRect(bot.x - 6, by - 6, 12, 4.5);
      c.fillStyle = bot.isVip ? '#FEF08A' : '#67E8F9';
      c.fillRect(bot.x - 4, by - 5, 3, 2.5);
      c.fillRect(bot.x + 1, by - 5, 3, 2.5);

      for (let t = 0; t < bot.trays; t++) {
        const ty = by - 15 - t * 6;
        c.fillStyle = '#FFF';
        c.beginPath();
        c.ellipse(bot.x, ty, 11, 4.5, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = theme.accent;
        c.beginPath();
        c.arc(bot.x, ty - 2, 3.8, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Player Manager (2.5D + swaying stacked trays)
    const p = sim.player;
    const py = p.y + Math.sin(p.bob) * 2.2;
    c.fillStyle = 'rgba(0,0,0,0.48)';
    c.beginPath();
    c.ellipse(p.x, p.y + 12, 13, 6.5, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = `${theme.neon}88`;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(p.x, p.y + 6, 16, 0, Math.PI * 2);
    c.stroke();

    // Apron & Chef Hat
    c.fillStyle = theme.accent;
    c.beginPath();
    c.roundRect(p.x - 10, py - 10, 20, 18, 6);
    c.fill();
    c.fillStyle = '#FDE68A';
    c.beginPath();
    c.arc(p.x, py - 13, 8.5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#FFF';
    c.beginPath();
    c.roundRect(p.x - 8, py - 24, 16, 7, 3);
    c.fill();

    // Carried Trays Stack
    for (let t = 0; t < p.trays; t++) {
      const ty = py - 28 - t * 6.5;
      c.fillStyle = '#F8FAFC';
      c.beginPath();
      c.ellipse(p.x, ty, 13, 5, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = theme.accent;
      c.beginPath();
      c.arc(p.x, ty - 2, 4.5, 0, Math.PI * 2);
      c.fill();
    }

    // Particles & Floats
    for (const pt of sim.particles) {
      c.globalAlpha = Math.max(0, pt.life * 2);
      c.fillStyle = pt.color;
      c.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    c.globalAlpha = 1;

    c.textAlign = 'center';
    for (const f of sim.floats) {
      c.globalAlpha = Math.min(1, f.life * 1.8);
      c.font = '900 12px system-ui, sans-serif';
      c.fillStyle = '#000';
      c.fillText(f.text, f.x + 1, f.y + 1);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x, f.y);
    }
    c.globalAlpha = 1;
  }

  function updateHud() {
    const cashEl = container.querySelector('#em-hud-cash');
    const totalEl = container.querySelector('#em-hud-total');
    const boostEl = container.querySelector('#em-hud-boost');
    if (cashEl) cashEl.textContent = formatCash(emp.cash);
    if (totalEl) totalEl.textContent = `Fortuna ${formatCash(emp.totalEarned)}`;
    if (boostEl) {
      const remD = Math.max(0, Math.ceil((boostDoubleUntil - Date.now()) / 1000));
      const remV = Math.max(0, Math.ceil((vipRobotUntil - Date.now()) / 1000));
      if (remD > 0) {
        boostEl.textContent = `🔥 ×2 (${Math.floor(remD / 60)}:${String(remD % 60).padStart(2, '0')})`;
        boostEl.classList.remove('hidden');
      } else if (remV > 0) {
        boostEl.textContent = `🤖 VIP (${Math.floor(remV / 60)}:${String(remV % 60).padStart(2, '0')})`;
        boostEl.classList.remove('hidden');
      } else {
        boostEl.classList.add('hidden');
      }
    }
  }

  function updateUpgradeButtons() {
    const defs = [
      { kind: 'robot', label: `🤖 Robot (${emp.robots}/6)`, max: emp.robots >= 6 },
      { kind: 'station', label: `🔥 Cocina (${emp.stations}/4)`, max: emp.stations >= 4 },
      { kind: 'speed', label: `⚡ Vel (${emp.speedLv}/8)`, max: emp.speedLv >= 8 },
      { kind: 'menu', label: `💎 Menú (${emp.menuLv}/12)`, max: emp.menuLv >= 12 },
    ];
    for (const d of defs) {
      const btn = container.querySelector(`[data-upg="${d.kind}"]`);
      if (!btn) continue;
      const cost = getUpgradeCost(d.kind);
      const canBuy = !d.max && emp.cash >= cost;
      btn.className = `px-2 py-1.5 rounded-xl border text-left transition active:scale-95 ${
        d.max
          ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
          : canBuy
            ? 'bg-amber-400/20 border-amber-400/70 text-white'
            : 'bg-slate-900/75 border-white/10 text-slate-400'
      }`;
      btn.innerHTML = `
        <div class="text-[10px] font-black leading-tight truncate">${d.label}</div>
        <div class="text-[10px] font-bold ${d.max ? 'text-emerald-300' : canBuy ? 'text-amber-300' : 'text-slate-500'}">${d.max ? 'MÁX ✓' : formatCash(cost)}</div>
      `;
    }
  }

  function loop(ts) {
    if (unmounted || mode !== 'play') return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    stepSim(dt);
    drawScene();
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    stopLoop();
    lastTs = performance.now();
    rafId = requestAnimationFrame(loop);
    saveTimer = setInterval(() => {
      if (!unmounted && mode === 'play') persistCloud(false);
    }, 14000);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (saveTimer) {
      clearInterval(saveTimer);
      saveTimer = null;
    }
  }

  function openPlay() {
    soundEngine.play('click');
    triggerHaptic('medium');
    if (!sim) sim = createSimulation();
    syncBotsCount();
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
          <h3 class="font-display text-xs font-extrabold text-white">🏆 Ranking Magnates</h3>
          ${renderLeaderboardScopeToggleHtml(lbScope)}
        </div>
        ${
          list.length === 0
            ? `<p class="text-[11px] text-slate-400 text-center py-2">${
                lbScope === 'group' ? 'Todavía nadie de este grupo subió su imperio.' : 'Sé el primer magnate F3nix hoy.'
              }</p>`
            : `<div class="space-y-1.5">
                ${list
                  .slice(0, 6)
                  .map(
                    (row, idx) => `
                  <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-900/60 border border-white/5 text-xs">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="font-display font-black w-5 text-center ${idx === 0 ? 'text-amber-300' : idx === 1 ? 'text-slate-300' : idx === 2 ? 'text-orange-300' : 'text-slate-500'}">#${idx + 1}</span>
                      <span class="font-semibold text-white truncate">${escapeHTML(row.playerName || 'Magnate')}</span>
                      <span class="text-[10px] text-amber-300 font-bold">Niv.${row.waveOrLevel || 1}</span>
                    </div>
                    <span class="font-display font-black text-emerald-300">${formatCash(row.score || 0)}</span>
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
    const theme = getSelectedTheme();
    const offMins = offlinePending ? Math.max(1, Math.round(offlinePending.seconds / 60)) : 0;
    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        ${
          offlinePending
            ? `<div class="glass-empire rounded-2xl p-3.5 border border-amber-400/60 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <div>
                    <span class="text-[10px] font-black uppercase text-amber-300">💰 ¡Tu Local Siguió Facturando!</span>
                    <div class="font-display text-lg font-black text-white">+${formatCash(offlinePending.amount)}</div>
                    <p class="text-[11px] text-slate-300">Generado offline durante ${offMins} min (tope 3h).</p>
                  </div>
                  <div class="text-3xl">🤖💵</div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <button id="em-off-claim" type="button" class="py-2.5 rounded-xl glass-subtle text-xs font-black text-white active:scale-95 transition">
                    Cobrar ${formatCash(offlinePending.amount)}
                  </button>
                  <button id="em-off-x2" type="button" class="py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 font-display text-xs font-black active:scale-95 transition">
                    ${ctx.state.profile?.isPro ? '⭐ ×2 PRO' : '🎬 COBRAR ×2'}
                  </button>
                </div>
              </div>`
            : ''
        }

        <div class="glass-empire rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-black text-amber-200 uppercase">☕ Tycoon 2.5D · Offline 3h</span>
              <h2 class="font-display text-xl font-black text-white mt-1">F3nix Empire 2.5D</h2>
              <p class="text-xs text-slate-300">Serví bandejas, contratá Robots IA y facturá hasta 3h sin abrir la app.</p>
            </div>
            <div class="text-right shrink-0">
              <div class="text-[10px] text-slate-400 font-bold uppercase">Caja</div>
              <div class="font-display text-lg font-black text-amber-300">${formatCash(emp.cash)}</div>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2 text-center text-[10px]">
            <div class="rounded-xl bg-slate-900/60 border border-white/10 py-1.5">
              <div class="text-slate-400">Fortuna</div>
              <div class="font-display font-black text-emerald-300">${formatCash(emp.totalEarned)}</div>
            </div>
            <div class="rounded-xl bg-slate-900/60 border border-white/10 py-1.5">
              <div class="text-slate-400">Robots IA</div>
              <div class="font-display font-black text-sky-300">${emp.robots} / 6</div>
            </div>
            <div class="rounded-xl bg-slate-900/60 border border-white/10 py-1.5">
              <div class="text-slate-400">Nivel Local</div>
              <div class="font-display font-black text-amber-300">Niv. ${getShopLevel(emp)}</div>
            </div>
          </div>

          <button id="em-play-btn" type="button"
            class="btn-hero-empire w-full py-3.5 px-4 rounded-xl text-slate-950 font-display font-black text-sm tracking-wide active:scale-[0.98] transition">
            ▶ ABRIR MI LOCAL 2.5D
          </button>

          <div class="grid grid-cols-2 gap-2">
            <button id="em-sync-btn" type="button" class="py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold active:scale-95 transition">
              🏆 Subir al Ranking
            </button>
            <button id="em-share-btn" type="button" class="py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold active:scale-95 transition">
              📣 Mostrar Imperio
            </button>
          </div>
        </div>

        <div class="glass rounded-2xl p-3.5 space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="font-display text-xs font-extrabold text-white">🏪 Estilos de Local 2.5D</h3>
            <span class="text-[10px] text-amber-300 font-bold">${theme.name}</span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            ${THEMES.map((t) => {
              const unlocked = isUnlocked(t.id);
              const active = theme.id === t.id;
              return `
                <button type="button" data-theme-id="${t.id}"
                  class="p-2.5 rounded-xl border text-left transition active:scale-95 ${
                    active ? 'bg-amber-500/20 border-amber-400/70' : 'bg-slate-900/60 border-white/10'
                  }">
                  <div class="flex items-center justify-between">
                    <span class="text-base">${t.dishEmoji}</span>
                    <span class="text-[10px] font-black ${active ? 'text-amber-200' : unlocked ? 'text-emerald-300' : 'text-amber-300'}">
                      ${active ? '✓ Activo' : unlocked ? 'Usar' : t.tag}
                    </span>
                  </div>
                  <div class="font-display text-xs font-black text-white mt-1 truncate">${t.short}</div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${
          !ctx.state.profile?.isPro
            ? renderProBannerHtml({
                headline: 'Palacio Fénix PRO + Cobro Offline ×2',
                perk: 'Desbloqueá los 4 estilos 2.5D, Robot VIP y ×2 dinero sin anuncios en las 21 apps.',
              })
            : ''
        }
        ${renderLeaderboardSection()}
      </div>
    `;

    container.querySelector('#em-off-claim')?.addEventListener('click', () => {
      if (!offlinePending) return;
      emp.cash += offlinePending.amount;
      emp.totalEarned += offlinePending.amount;
      offlinePending = null;
      soundEngine.play('coin');
      ctx.showToast('¡Ganancias offline acreditadas!', '💰');
      persistCloud(false);
      render();
    });
    container.querySelector('#em-off-x2')?.addEventListener('click', async () => {
      if (!offlinePending) return;
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        const bonus = offlinePending.amount * 2;
        emp.cash += bonus;
        emp.totalEarned += bonus;
        offlinePending = null;
        launchConfetti();
        ctx.showToast(`¡Cobraste ×2 Offline: ${formatCash(bonus)}!`, '🔥');
        persistCloud(true);
        render();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });

    container.querySelector('#em-play-btn').addEventListener('click', openPlay);
    container.querySelector('#em-sync-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      await persistCloud(true);
      ctx.showToast('Fortuna sincronizada en el ranking 🏆', '☕');
      render();
    });
    container.querySelector('#em-share-btn').addEventListener('click', async () => {
      const shareUrl = buildAppShareUrl({
        startParam: 'empire',
        botUsername: ctx.state.config?.botUsername,
        appShortName: ctx.state.config?.appShortName,
        fallbackQuery: { app: 'empire' },
      });
      const text = `☕ Mi local en F3nix Empire 2.5D ya facturó ${formatCash(emp.totalEarned)} (Nivel ${getShopLevel(emp)}, ${emp.robots} Robots IA). ¿Superás mi imperio? 👇`;
      await copyToClipboard(`${text}\n${shareUrl}`);
      shareViaTelegram({ shareUrl, text });
    });
    container.querySelectorAll('[data-theme-id]').forEach((btn) => {
      btn.addEventListener('click', () => handleSelectTheme(btn.dataset.themeId));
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
          <span id="em-hud-cash" class="px-2 py-0.5 rounded-lg bg-amber-400/20 text-amber-300 font-display font-black">${formatCash(emp.cash)}</span>
          <span id="em-hud-boost" class="hidden px-2 py-0.5 rounded-lg bg-emerald-500/25 text-emerald-200 text-[10px]">🔥 ×2</span>
          <span id="em-hud-total" class="text-slate-300 text-[10px]">Fortuna ${formatCash(emp.totalEarned)}</span>
          <button id="em-exit-btn" type="button" class="px-2 py-0.5 rounded-lg bg-white/10 text-slate-200 text-[10px]">Menú</button>
        </div>

        <div class="relative w-full flex-1 min-h-0 flex items-center justify-center">
          <canvas id="em-canvas" width="${W}" height="${H}"
            class="w-full max-w-[390px] max-h-full aspect-[36/45] rounded-2xl border border-amber-400/35 bg-[#120E0A] shadow-2xl touch-none select-none"></canvas>
        </div>

        <div class="game-controls-dock space-y-2">
          <div class="flex items-center gap-2.5">
            <div id="em-joystick" class="relative w-[96px] h-[96px] rounded-full bg-slate-900/85 border-2 border-amber-400/45 shrink-0 touch-none select-none flex items-center justify-center">
              <div class="w-9 h-9 rounded-full border border-white/10 pointer-events-none"></div>
              <div id="em-knob" class="absolute w-10 h-10 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 shadow-lg shadow-amber-500/40 pointer-events-none"
                style="transform: translate(0px, 0px)"></div>
            </div>

            <div class="flex-1 grid grid-cols-2 gap-1.5">
              <button type="button" data-upg="robot"></button>
              <button type="button" data-upg="station"></button>
              <button type="button" data-upg="speed"></button>
              <button type="button" data-upg="menu"></button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button id="em-boost-x2" type="button"
              class="py-2 px-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 font-display text-[11px] font-black active:scale-95 transition">
              ${ctx.state.profile?.isPro ? '⭐ ×2 Dinero (3m)' : '🎬 ×2 Dinero (3m)'}
            </button>
            <button id="em-boost-vip" type="button"
              class="py-2 px-2 rounded-xl bg-sky-500/20 border border-sky-400/50 text-sky-200 font-display text-[11px] font-black active:scale-95 transition">
              ${ctx.state.profile?.isPro ? '⭐ Robot VIP (3m)' : '🎬 Robot VIP (3m)'}
            </button>
          </div>
        </div>
      </div>
    `;

    const joyEl = container.querySelector('#em-joystick');
    const knobEl = container.querySelector('#em-knob');
    const canvasEl = container.querySelector('#em-canvas');

    const updateKnob = (dx, dy) => {
      const maxR = 28;
      knobEl.style.transform = `translate(${(dx * maxR).toFixed(1)}px, ${(dy * maxR).toFixed(1)}px)`;
    };
    const startJoy = (ev, useCenter) => {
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
      const maxDist = 34;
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

    container.querySelectorAll('[data-upg]').forEach((btn) => {
      btn.addEventListener('click', () => buyUpgrade(btn.dataset.upg));
    });

    container.querySelector('#em-boost-x2').addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        boostDoubleUntil = Date.now() + 180 * 1000;
        soundEngine.play('powerup');
        ctx.showToast('¡Ganancias ×2 activas por 3 minutos!', '🔥');
        updateHud();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });

    container.querySelector('#em-boost-vip').addEventListener('click', async () => {
      soundEngine.play('click');
      try {
        if (!ctx.state.profile?.isPro) await ctx.watchRewardedAd('revive');
        vipRobotUntil = Date.now() + 180 * 1000;
        syncBotsCount();
        soundEngine.play('powerup');
        ctx.showToast('¡Robot Mesero VIP activo 3 minutos!', '🤖');
        updateHud();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });

    container.querySelector('#em-exit-btn').addEventListener('click', async () => {
      stopLoop();
      await persistCloud(true);
      mode = 'menu';
      render();
    });

    updateUpgradeButtons();
    updateHud();
    drawScene();
  }

  function onKeyDown(e) {
    if (mode !== 'play') return;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keyState.up = true;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keyState.down = true;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyState.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyState.right = true;
  }
  function onKeyUp(e) {
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keyState.up = false;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keyState.down = false;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyState.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyState.right = false;
  }
  function onVisibilityChange() {
    if (document.hidden) persistLocal();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  document.addEventListener('visibilitychange', onVisibilityChange);

  function render() {
    if (unmounted) return;
    if (mode === 'play') renderPlay();
    else renderMenu();
  }

  render();
  refreshLeaderboard();

  return {
    onProfileUpdated() {
      if (mode === 'menu') render();
    },
    unmount() {
      unmounted = true;
      stopLoop();
      persistLocal();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    },
  };
}
