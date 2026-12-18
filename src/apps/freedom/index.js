/**
 * App #16 de F3nix Hub: 🦅 GOLDEN FREEDOM 2086 (2.5D Run & Gun + Beat 'em Up).
 * - Fusión arcade de Metal Slug + Golden Axe en 5 Distritos + Escape Final de 20s.
 * - 4 Héroes jugables: El León, El Arquitecto Azul (desbloqueable con 2 referidos),
 *   El Magnate X (doble salto Jetpack) y El Tycoon Dorado (135 HP).
 * - Monetización: Tienda de Héroes (Coins / 2 Ref / PRO), 🎬 Insert Coin (10..9..8),
 *   🎬 Caja Arma Pesada [R], 🎬 Duplicar Premio x2 y Ranking Global | Grupo.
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
  FREEDOM_HEROES_LIST,
  WEAPON_SPECS,
  INTRO_COMIC_PANELS,
  FREEDOM_STAGES,
  ENEMY_TYPES,
  POW_SHOUTS,
  getFreedomHero,
  buildEpilogueNewspaper,
} from './data.js';
import {
  ARENA_W,
  ARENA_H,
  LANE_Y_MIN,
  LANE_Y_MAX,
  drawStageBackdrop,
  drawHero,
  drawEnemy,
  drawPowAndProps,
  drawBoss,
  drawBulletsAndParticles,
} from './renderer.js';

export function mountFreedomApp(container, ctx) {
  let mode = 'menu'; // menu | prologue | play | pause | continue | gameover
  let prologueIndex = 0;
  let lbScope = 'global';
  let leaderboard = [];
  let groupLeaderboard = [];
  let hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
  let rafId = null;
  let continueTimerId = null;
  let lastTs = 0;
  let gameTime = 0;
  let unmounted = false;

  // Input state
  const keys = { left: false, right: false, up: false, down: false, fire: false };
  const joy = { active: false, pointerId: null, dx: 0, dy: 0 };

  // Simulation state
  let g = null;
  let continueLeft = 10;
  let continueUsed = 0;
  let lastRunResult = null;
  let epilogueData = null;

  function selectedHeroId() {
    return ctx.state.profile?.freedomHero || 'lion';
  }

  function isHeroUnlocked(hero) {
    const p = ctx.state.profile || {};
    if (hero.priceCoins === 0) return true;
    if (p.isPro && hero.proFree) return true;
    if (hero.referralsFree && (p.referrals?.count || 0) >= hero.referralsFree) return true;
    return Array.isArray(p.freedomUnlocked) && p.freedomUnlocked.includes(hero.id);
  }

  function createFreshRun(heroObj) {
    return {
      hero: heroObj,
      stageIdx: 0,
      camX: 0,
      stageScroll: 0,
      score: 0,
      kills: 0,
      powCount: 0,
      combo: 0,
      comboTimer: 0,
      bestCombo: 0,
      stageBannerTimer: 2.2,
      screenShake: 0,
      bossAlertTimer: 0,
      escapeMode: false,
      escapeTimer: 20,
      victory: false,
      nextWaveX: 280,
      mountSpawnedInStage: false,
      player: {
        x: 78,
        y: 288,
        z: 0,
        vz: 0,
        jumpsUsed: 0,
        facing: 1,
        hp: heroObj.hp,
        maxHp: heroObj.hp,
        mountHp: 0,
        special: 100,
        weapon: 'P',
        ammo: Infinity,
        fireCd: 0,
        meleeTimer: 0,
        dashTimer: 0,
        dashCd: 0,
        invuln: 0.8,
        isMoving: false,
      },
      enemies: [],
      props: [],
      heroBullets: [],
      enemyBullets: [],
      particles: [],
      boss: null,
      specialFx: null,
    };
  }

  function spawnPopup(x, y, text, color = '#FACC15', size = 11) {
    if (!g) return;
    g.particles.push({ x, y, vx: 0, vy: -28, text, color, size, life: 0.9, maxLife: 0.9 });
  }

  function spawnSparkBurst(x, y, color = '#FACC15', count = 8) {
    if (!g) return;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      g.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        color,
        r: 2 + Math.random() * 2.5,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  function seedStageProps(stageIdx) {
    if (!g) return;
    const isStudio = stageIdx === 1;
    // Barrera / Cajas iniciales + primer POW
    g.props.push({
      kind: 'crate',
      x: 245,
      y: 246,
      hp: 30,
      drop: stageIdx === 0 ? 'H' : stageIdx === 1 ? 'S' : stageIdx === 2 ? 'R' : 'L',
    });
    g.props.push({
      kind: 'pow',
      x: 318,
      y: 324,
      hp: 10,
      rescued: false,
      drop: ['H', 'S', 'R', 'L'][stageIdx % 4],
      shout: POW_SHOUTS[stageIdx % POW_SHOUTS.length],
    });
    if (isStudio) {
      g.props.push({ kind: 'server', x: 350, y: 274, hp: 55 });
    }
  }

  function startMission({ showIntro = false } = {}) {
    soundEngine.unlock();
    soundEngine.play('go');
    triggerHaptic('medium');

    const heroObj = getFreedomHero(selectedHeroId());
    if (!isHeroUnlocked(heroObj)) {
      ctx.showToast(`Desbloqueá a ${heroObj.shortName} primero o usá El León`, '🔒');
      return;
    }

    if (showIntro) {
      prologueIndex = 0;
      mode = 'prologue';
      render();
      return;
    }

    g = createFreshRun(heroObj);
    seedStageProps(0);
    continueUsed = 0;
    lastRunResult = null;
    epilogueData = null;
    mode = 'play';
    render();
    startLoop();
  }

  function spawnWaveAt(dist) {
    if (!g) return;
    const st = FREEDOM_STAGES[g.stageIdx];
    const diff = 1 + g.stageIdx * 0.22;
    const ySlots = [234, 286, 344];

    // Variedad por escenario
    const pool = ['activist', 'streamer', 'inspector'];
    if (g.stageIdx >= 1) pool.push('drone');
    const count = Math.min(4, 2 + Math.floor(dist / 650));

    for (let i = 0; i < count; i++) {
      const kind = pool[(Math.floor(dist / 90) + i + g.stageIdx) % pool.length];
      const spec = ENEMY_TYPES[kind];
      const fromLeft = kind === 'streamer' && i % 2 === 1;
      g.enemies.push({
        kind,
        x: fromLeft ? -18 : ARENA_W + 24 + i * 36,
        y: ySlots[(i + g.stageIdx) % ySlots.length] + (Math.random() * 14 - 7),
        z: kind === 'drone' ? 46 : 0,
        facing: fromLeft ? 1 : -1,
        hp: Math.round(spec.hp * diff),
        maxHp: Math.round(spec.hp * diff),
        speed: spec.speed,
        score: spec.score,
        hairColor: spec.hairColor,
        shirtColor: spec.shirtColor,
        attackType: spec.attackType,
        fireCd: 1.1 + Math.random() * 1.1,
        telegraph: 0,
        hurtFlash: 0,
        seed: Math.random() * 10,
      });
    }

    // Caja destructible o Servidor Censura / POW ocasional
    const roll = Math.floor(dist / 260) % 4;
    if (roll === 1) {
      const dropPool = ['H', 'S', 'R', 'L', 'medkit'];
      g.props.push({
        kind: 'crate',
        x: ARENA_W + 32,
        y: 230 + Math.random() * 124,
        hp: 26,
        drop: dropPool[(g.stageIdx + Math.floor(dist)) % dropPool.length],
      });
    } else if (roll === 2) {
      g.props.push({
        kind: 'pow',
        x: ARENA_W + 38,
        y: 240 + Math.random() * 116,
        hp: 10,
        rescued: false,
        drop: ['H', 'S', 'R', 'L'][Math.floor(Math.random() * 4)],
        shout: POW_SHOUTS[Math.floor(Math.random() * POW_SHOUTS.length)],
      });
    } else if (g.stageIdx === 1 || g.stageIdx === 4) {
      g.props.push({
        kind: g.stageIdx === 1 ? 'server' : 'barricade',
        x: ARENA_W + 42,
        y: 286,
        hp: 58,
      });
    }

    // Duendecillo Recaudador con Orbe Azul (estilo Golden Axe!)
    if (Math.random() < 0.45) {
      g.enemies.push({
        kind: 'gremlin',
        x: ARENA_W + 18,
        y: 318,
        z: 0,
        facing: -1,
        hp: 45,
        maxHp: 45,
        speed: 142,
        score: 350,
        hairColor: '#38BDF8',
        shirtColor: '#10B981',
        attackType: 'loot',
        fireCd: 99,
        telegraph: 0,
        hurtFlash: 0,
        seed: 2,
      });
    }

    // Montura blindada del héroe a mitad de nivel (si aún no la agarró)
    if (!g.mountSpawnedInStage && dist >= st.length * 0.48 && g.player.mountHp <= 0) {
      g.mountSpawnedInStage = true;
      g.props.push({ kind: 'pickup', subType: 'mount', x: ARENA_W + 24, y: 294 });
    }
  }

  function spawnStageBoss() {
    if (!g) return;
    const st = FREEDOM_STAGES[g.stageIdx];
    const b = st.boss;
    g.boss = {
      ...b,
      x: ARENA_W - 62,
      y: b.id === 'vip_jet' ? 242 : 292,
      z: b.id === 'vip_jet' ? 54 : 0,
      maxHp: b.hp,
      phase: 1,
      dirY: 1,
      attackCd: 1.5,
      hazardCd: 2.8,
      hurtFlash: 0,
      hazards: [],
    };
    g.bossAlertTimer = 2.0;
    soundEngine.play('beep');
    triggerHaptic('heavy');
    spawnPopup(ARENA_W / 2, 112, `⚠️ JEFE: ${b.name}`, '#EF4444', 12);
    spawnPopup(ARENA_W / 2, 130, b.quoteStart, '#FEF08A', 9.5);
  }

  function advanceAfterBoss() {
    if (!g) return;
    const defeatedId = g.boss?.id;
    const defeatedName = g.boss?.name || 'Jefe';
    g.boss = null;
    g.enemyBullets = [];
    soundEngine.play('powerup');
    triggerHaptic('heavy');
    g.score += 1200 + g.stageIdx * 400;

    if (defeatedId === 'omega_collective') {
      // ¡Activa el Escape de 20 segundos estilo Metal Slug!
      g.escapeMode = true;
      g.escapeTimer = 20;
      g.enemies = [];
      g.props = [];
      spawnPopup(ARENA_W / 2, 95, '🔥 ¡EL PALACIO COLAPSA!', '#EF4444', 15);
      spawnPopup(ARENA_W / 2, 118, 'CORRÉ 20s Y ESQUIVÁ DERRUMBES', '#FEF08A', 10);
      return;
    }

    // Pasar al siguiente distrito
    if (g.stageIdx < FREEDOM_STAGES.length - 1) {
      g.stageIdx += 1;
      g.stageScroll = 0;
      g.nextWaveX = 220;
      g.mountSpawnedInStage = false;
      g.enemies = [];
      g.props = [];
      g.player.hp = Math.min(g.player.maxHp, g.player.hp + 35);
      g.stageBannerTimer = 2.4;
      seedStageProps(g.stageIdx);
      spawnPopup(ARENA_W / 2, 108, `✓ ${defeatedName} DERROTADO · +35 HP`, '#10B981', 11);
    }
  }

  function triggerHeroJump() {
    if (!g || mode !== 'play') return;
    const p = g.player;
    if (p.z <= 2) {
      p.vz = 250;
      p.jumpsUsed = 1;
      soundEngine.play('jump');
      triggerHaptic('light');
    } else if (g.hero.doubleJump && p.jumpsUsed < 2 && p.mountHp <= 0) {
      p.vz = 235;
      p.jumpsUsed = 2;
      soundEngine.play('nitro');
      spawnSparkBurst(p.x, p.y - p.z, '#E879F9', 10);
    }
  }

  function triggerHeroDashOrDismount() {
    if (!g || mode !== 'play') return;
    const p = g.player;
    if (p.mountHp > 0) {
      // Saltar fuera de la montura si desea esquivar o al estar baja de HP
      p.mountHp = 0;
      p.vz = 190;
      p.invuln = 0.7;
      soundEngine.play('jump');
      spawnPopup(p.x, p.y - 45, '¡EYECCIÓN!', '#38BDF8', 10);
      return;
    }
    if (p.dashCd > 0) return;
    p.dashTimer = 0.24;
    p.dashCd = g.hero.dashCooldown;
    p.invuln = Math.max(p.invuln, 0.32);
    soundEngine.play('slide');
    triggerHaptic('light');
    spawnSparkBurst(p.x, p.y - 20, g.hero.aura, 8);
  }

  function triggerHeroSpecial() {
    if (!g || mode !== 'play') return;
    const p = g.player;
    if (p.special < 100) {
      ctx.showToast(`Especial al ${Math.floor(p.special)}% · Pegale al Duendecillo o juntá orbes ⚡`, '🔵');
      return;
    }
    p.special = 0;
    p.invuln = Math.max(p.invuln, 1.4);
    g.specialFx = { timer: 1.15 };
    g.screenShake = 0.55;
    g.enemyBullets = [];
    soundEngine.play('emp');
    triggerHaptic('heavy');

    const baseDmg = 155 * g.hero.damageMult;
    g.enemies.forEach((e) => {
      e.hp -= baseDmg;
      e.hurtFlash = 0.25;
      spawnSparkBurst(e.x, e.y - 24, g.hero.aura, 8);
    });
    g.props.forEach((pr) => {
      if (pr.kind === 'crate' || pr.kind === 'barricade' || pr.kind === 'server') {
        const mult = pr.kind === 'server' && g.hero.id === 'architect' ? 2.2 : 1;
        pr.hp -= baseDmg * mult;
      }
    });
    if (g.boss) {
      const stage2Bonus = g.hero.id === 'architect' && g.stageIdx === 1 ? 75 : 0;
      const dmg = Math.round(165 * g.hero.damageMult + stage2Bonus);
      g.boss.hp -= dmg;
      g.boss.hurtFlash = 0.28;
      spawnPopup(g.boss.x, g.boss.y - 80, `-${dmg} ¡${g.hero.specialName}!`, g.hero.primary, 13);
      if (g.boss.hp <= 0) advanceAfterBoss();
    }
    updateHudDom();
  }

  function performAttack() {
    if (!g || mode !== 'play') return;
    const p = g.player;
    if (p.fireCd > 0) return;

    // 1. Auto-Cuerpo a Cuerpo cuando hay enemigo/caja/rehén/jefe muy cerca y no está en tanque
    if (p.mountHp <= 0) {
      const nearEnemy = g.enemies.find(
        (e) => Math.abs(e.x - p.x) < 56 && Math.abs(e.y - p.y) < 28 && Math.abs((e.z || 0) - p.z) < 42
      );
      const nearProp = g.props.find(
        (pr) =>
          (pr.kind === 'crate' || pr.kind === 'barricade' || pr.kind === 'server' || (pr.kind === 'pow' && !pr.rescued)) &&
          Math.abs(pr.x - p.x) < 52 &&
          Math.abs(pr.y - p.y) < 28
      );
      const nearBoss =
        g.boss && Math.abs(g.boss.x - p.x) < 68 && Math.abs(g.boss.y - p.y) < 42 && Math.abs((g.boss.z || 0) - p.z) < 56;
      if (nearEnemy || nearProp || nearBoss) {
        p.meleeTimer = 0.24;
        p.fireCd = 0.26 / g.hero.fireRate;
        soundEngine.play('crash');
        triggerHaptic('medium');
        const meleeDmg = Math.round(44 * g.hero.damageMult);

        g.enemies.forEach((e) => {
          if (Math.abs(e.x - p.x) < 62 && Math.abs(e.y - p.y) < 30 && Math.abs((e.z || 0) - p.z) < 46) {
            e.hp -= meleeDmg;
            e.hurtFlash = 0.16;
            e.x += p.facing * 14;
            g.score += 35;
            p.special = Math.min(100, p.special + 5);
            spawnSparkBurst(e.x, e.y - 24, g.hero.primary, 7);
            spawnPopup(e.x, e.y - 54, `${meleeDmg}!`, g.hero.primary, 11);
          }
        });
        g.props.forEach((pr) => {
          if (Math.abs(pr.x - p.x) < 58 && Math.abs(pr.y - p.y) < 30) {
            if (pr.kind === 'pow' && !pr.rescued) {
              rescuePow(pr);
            } else if (pr.kind === 'crate' || pr.kind === 'barricade' || pr.kind === 'server') {
              pr.hp -= meleeDmg;
              spawnSparkBurst(pr.x, pr.y - 18, '#FACC15', 6);
            }
          }
        });
        if (nearBoss && g.boss) {
          g.boss.hp -= meleeDmg;
          g.boss.hurtFlash = 0.14;
          g.score += 45;
          p.special = Math.min(100, p.special + 6);
          spawnSparkBurst(g.boss.x - 24, g.boss.y - 30, g.hero.primary, 8);
          spawnPopup(g.boss.x, g.boss.y - 84, `${meleeDmg}!`, g.hero.primary, 12);
          if (g.boss.hp < g.boss.maxHp * 0.5 && g.boss.phase === 1) {
            g.boss.phase = 2;
            soundEngine.play('beep');
            spawnPopup(g.boss.x, g.boss.y - 96, g.boss.quotePhase2, '#EF4444', 10);
          }
          if (g.boss.hp <= 0) advanceAfterBoss();
        }
        if (Math.random() < 0.25) {
          spawnPopup(p.x, p.y - 62, g.hero.meleeShout, g.hero.primary, 9);
        }
        return;
      }
    }

    // 2. Disparo con Arma Equipada o Cañón de Montura
    const spec = p.mountHp > 0 ? { ...WEAPON_SPECS.H, cooldown: 0.13, damage: 24 } : WEAPON_SPECS[p.weapon] || WEAPON_SPECS.P;
    p.fireCd = spec.cooldown / g.hero.fireRate;
    soundEngine.play(p.weapon === 'L' ? 'laser' : p.weapon === 'R' ? 'explode' : 'card');

    const pellets = g.hero.id === 'tycoon' && p.weapon === 'P' && p.mountHp <= 0 ? 2 : spec.pellets;
    for (let i = 0; i < pellets; i++) {
      const spreadY = pellets > 1 ? (i - (pellets - 1) / 2) * 85 * (spec.spread || 0.45) : 0;
      g.heroBullets.push({
        x: p.x + p.facing * 18,
        y: p.y,
        z: p.z + (p.mountHp > 0 ? 26 : 22),
        vx: p.facing * spec.speed,
        vy: spreadY,
        damage: Math.round(spec.damage * g.hero.damageMult),
        kind:
          p.weapon === 'R'
            ? 'rocket'
            : p.weapon === 'L'
              ? 'laser'
              : g.hero.id === 'architect' && p.weapon === 'P'
                ? 'paper'
                : 'bullet',
        pierce: spec.pierce || (g.hero.id === 'architect' && p.weapon === 'P'),
        aoe: spec.aoe || 0,
        big: p.mountHp > 0 || p.weapon === 'S' || p.weapon === 'H',
        color: p.weapon === 'P' ? g.hero.bulletColor : spec.color,
        life: 1.1,
      });
    }

    // Casquillo dorado saliendo hacia atrás (Metal Slug feel)
    g.particles.push({
      x: p.x - p.facing * 4,
      y: p.y - 24,
      vx: -p.facing * (35 + Math.random() * 25),
      vy: -60 - Math.random() * 35,
      casing: true,
      life: 0.45,
      maxLife: 0.45,
    });

    if (p.mountHp <= 0 && p.weapon !== 'P') {
      p.ammo -= 1;
      if (p.ammo <= 0) {
        p.weapon = 'P';
        p.ammo = Infinity;
        spawnPopup(p.x, p.y - 52, 'ARMA BASE [P]', '#CBD5E1', 9);
      }
    }
  }

  function rescuePow(pr) {
    pr.rescued = true;
    pr.vx = -95;
    g.powCount += 1;
    g.score += 250;
    g.player.special = Math.min(100, g.player.special + 16);
    soundEngine.play('coin');
    triggerHaptic('medium');
    g.props.push({ kind: 'pickup', subType: pr.drop || 'H', x: pr.x, y: pr.y });
    spawnPopup(pr.x, pr.y - 46, '+250 POW!', '#10B981', 11);
  }

  function damagePlayer(amount) {
    if (!g || mode !== 'play') return;
    const p = g.player;
    if (p.invuln > 0) return;

    p.invuln = 0.85;
    g.combo = 0;
    g.screenShake = 0.3;
    soundEngine.play('wrong');
    triggerHaptic('heavy');

    if (p.mountHp > 0) {
      p.mountHp = Math.max(0, p.mountHp - amount);
      spawnSparkBurst(p.x, p.y - 20, '#F59E0B', 10);
      if (p.mountHp === 0) {
        spawnPopup(p.x, p.y - 54, '¡MONTURA DESTRUIDA!', '#EF4444', 11);
      } else {
        spawnPopup(p.x, p.y - 48, `-${amount} BLINDAJE`, '#F59E0B', 10);
      }
      updateHudDom();
      return;
    }

    p.hp = Math.max(0, p.hp - amount);
    spawnPopup(p.x, p.y - 52, `-${amount}`, '#EF4444', 12);
    updateHudDom();

    if (p.hp <= 0) {
      stopLoop();
      if (continueUsed < 2) {
        startContinueCountdown();
      } else {
        finishGame(false);
      }
    }
  }

  function stepGame(dt) {
    if (!g || mode !== 'play') return;
    gameTime += dt;
    const p = g.player;
    const stage = FREEDOM_STAGES[g.stageIdx];

    if (g.stageBannerTimer > 0) g.stageBannerTimer -= dt;
    if (g.bossAlertTimer > 0) g.bossAlertTimer -= dt;
    if (g.screenShake > 0) g.screenShake = Math.max(0, g.screenShake - dt);
    if (g.comboTimer > 0) {
      g.comboTimer -= dt;
      if (g.comboTimer <= 0) g.combo = 0;
    }
    if (g.specialFx) {
      g.specialFx.timer -= dt;
      if (g.specialFx.timer <= 0) g.specialFx = null;
    }

    // Cooldowns jugador
    if (p.fireCd > 0) p.fireCd -= dt;
    if (p.meleeTimer > 0) p.meleeTimer -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;
    if (p.invuln > 0) p.invuln -= dt;

    // Input vector
    let mx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let my = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (joy.active) {
      mx = joy.dx;
      my = joy.dy;
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      mx = p.facing * 2.25;
      my *= 0.6;
    }

    const baseSpd = 128 * g.hero.speed * (p.mountHp > 0 ? 1.12 : 1);
    const moveVx = mx * baseSpd;
    const moveVy = my * baseSpd * 0.72;
    p.isMoving = Math.abs(mx) > 0.12 || Math.abs(my) > 0.12;
    if (Math.abs(mx) > 0.15 && p.dashTimer <= 0) {
      p.facing = mx > 0 ? 1 : -1;
    }

    p.x += moveVx * dt;
    p.y = Math.max(LANE_Y_MIN, Math.min(LANE_Y_MAX, p.y + moveVy * dt));

    // Salto en Z
    if (p.z > 0 || p.vz !== 0) {
      p.z += p.vz * dt;
      p.vz -= 640 * dt;
      if (p.z <= 0) {
        p.z = 0;
        p.vz = 0;
        p.jumpsUsed = 0;
      }
    }

    // Disparo continuo si botón sostenido
    if (keys.fire) {
      performAttack();
    }

    // Avance de cámara en el nivel o Modo Escape 20s!
    const arenaLocked = Boolean(g.boss);
    if (g.escapeMode) {
      const runScroll = 148 * dt;
      g.camX += runScroll;
      g.escapeTimer -= dt;
      p.x = Math.max(24, Math.min(ARENA_W - 28, p.x));
      if (Math.random() < dt * 2.6) {
        // Escombro cayendo desde arriba con sombra de advertencia
        g.props.push({
          kind: 'rubble',
          x: 34 + Math.random() * (ARENA_W - 68),
          y: LANE_Y_MIN + Math.random() * (LANE_Y_MAX - LANE_Y_MIN),
          z: 190,
          vz: -165,
        });
      }
      if (g.escapeTimer <= 0) {
        finishGame(true);
        return;
      }
    } else if (!arenaLocked && g.stageScroll < stage.length) {
      if (p.x > 165 && moveVx > 0) {
        const push = moveVx * dt;
        p.x = 165;
        g.camX += push;
        g.stageScroll += push;
        g.enemies.forEach((e) => (e.x -= push));
        g.props.forEach((pr) => (pr.x -= push));
        g.heroBullets.forEach((b) => (b.x -= push * 0.25));
      }
      if (g.stageScroll >= g.nextWaveX && g.enemies.length < 5) {
        spawnWaveAt(g.stageScroll);
        g.nextWaveX += 260;
      }
      if (g.stageScroll >= stage.length) {
        spawnStageBoss();
      }
    } else if (arenaLocked) {
      g.camX += 14 * dt; // suave parallax ambiental durante jefe
    }
    p.x = Math.max(22, Math.min(ARENA_W - 22, p.x));

    // Balas del héroe
    for (let i = g.heroBullets.length - 1; i >= 0; i--) {
      const b = g.heroBullets[i];
      b.x += b.vx * dt;
      b.y += (b.vy || 0) * dt;
      b.life -= dt;
      let remove = b.life <= 0 || b.x < -30 || b.x > ARENA_W + 30;

      // Impacto a enemigos
      if (!remove) {
        for (const e of g.enemies) {
          if (Math.abs(e.x - b.x) < 18 && Math.abs(e.y - b.y) < 22 && Math.abs((e.z || 0) - ((b.z || 22) - 22)) < 34) {
            let dmg = b.damage;
            // Inspector bloquea parcialmente tiros débiles de frente
            if (e.kind === 'inspector' && !b.pierce && b.kind !== 'rocket' && b.vx * e.facing < 0) {
              dmg = Math.max(4, Math.round(dmg * 0.35));
              spawnPopup(e.x, e.y - 48, '¡BLINDADO!', '#94A3B8', 8);
            }
            e.hp -= dmg;
            e.hurtFlash = 0.1;
            spawnSparkBurst(b.x, b.y - (b.z || 22), b.color, 4);
            if (b.aoe > 0) {
              soundEngine.play('explode');
              g.screenShake = 0.22;
              g.enemies.forEach((oe) => {
                if (oe !== e && Math.hypot(oe.x - b.x, oe.y - b.y) < b.aoe) {
                  oe.hp -= Math.round(b.damage * 0.65);
                }
              });
            }
            if (!b.pierce) {
              remove = true;
              break;
            }
          }
        }
      }

      // Impacto a props (Cajas, Barreras, Servidores, Rehenes POW)
      if (!remove) {
        for (const pr of g.props) {
          if (pr.kind === 'pickup' || pr.kind === 'rubble') continue;
          if (Math.abs(pr.x - b.x) < 18 && Math.abs(pr.y - b.y) < 22) {
            if (pr.kind === 'pow' && !pr.rescued) {
              rescuePow(pr);
            } else if (pr.kind === 'crate' || pr.kind === 'barricade' || pr.kind === 'server') {
              const sMult = pr.kind === 'server' && g.hero.id === 'architect' ? 1.5 : 1;
              pr.hp -= b.damage * sMult;
              spawnSparkBurst(b.x, b.y - 16, '#FACC15', 4);
            }
            if (!b.pierce) {
              remove = true;
              break;
            }
          }
        }
      }

      // Impacto al Jefe
      if (!remove && g.boss) {
        const bs = g.boss;
        const hitboxW = bs.id === 'vip_jet' ? 54 : 48;
        if (Math.abs(bs.x - b.x) < hitboxW && Math.abs(bs.y - b.y) < 38) {
          let bDmg = b.damage;
          if (bs.id === 'hologram_4k' && g.hero.id === 'architect') bDmg = Math.round(bDmg * 1.2);
          bs.hp -= bDmg;
          bs.hurtFlash = 0.08;
          g.score += 18;
          spawnSparkBurst(b.x, b.y - 36, '#FACC15', 4);
          if (bs.hp < bs.maxHp * 0.5 && bs.phase === 1) {
            bs.phase = 2;
            soundEngine.play('beep');
            spawnPopup(bs.x, bs.y - 96, bs.quotePhase2, '#EF4444', 10);
          }
          if (bs.hp <= 0) {
            advanceAfterBoss();
          }
          remove = !b.pierce;
        }
      }

      if (remove) g.heroBullets.splice(i, 1);
    }

    // Enemigos IA + Choque montura
    for (let i = g.enemies.length - 1; i >= 0; i--) {
      const e = g.enemies[i];
      if (e.hurtFlash > 0) e.hurtFlash -= dt;

      if (e.hp <= 0) {
        soundEngine.play('pop');
        g.kills += 1;
        g.combo += 1;
        g.comboTimer = 2.5;
        g.bestCombo = Math.max(g.bestCombo, g.combo);
        const pts = e.score + Math.min(200, g.combo * 15);
        g.score += pts;
        p.special = Math.min(100, p.special + (e.kind === 'gremlin' ? 18 : 6));
        spawnSparkBurst(e.x, e.y - 24, e.shirtColor, 10);
        spawnPopup(e.x, e.y - 46, `+${pts}`, '#FDE047', 10);
        if (e.kind === 'gremlin') {
          g.props.push({ kind: 'pickup', subType: 'blue_orb', x: e.x, y: e.y });
          g.props.push({ kind: 'pickup', subType: 'coin', x: e.x + 14, y: e.y + 4 });
        } else if (Math.random() < 0.22) {
          g.props.push({ kind: 'pickup', subType: 'coin', x: e.x, y: e.y });
        }
        g.enemies.splice(i, 1);
        continue;
      }

      // Embestida con montura blindada atropella enemigos débiles
      if (p.mountHp > 0 && Math.abs(e.x - p.x) < 34 && Math.abs(e.y - p.y) < 22) {
        e.hp -= 85 * dt * 10;
        e.hurtFlash = 0.1;
      }

      if (e.kind === 'gremlin') {
        e.x -= e.speed * dt;
        e.facing = -1;
        if (e.x < -30) g.enemies.splice(i, 1);
        continue;
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      e.facing = dx >= 0 ? 1 : -1;

      if (e.kind === 'streamer') {
        // Pasa rápido en monopatín por el carril lanzando flash
        e.x += e.facing * e.speed * dt * 0.85;
        e.y += Math.sign(dy) * 28 * dt;
      } else {
        const stopDist = e.kind === 'inspector' ? 38 : 115;
        if (Math.abs(dx) > stopDist) e.x += Math.sign(dx) * e.speed * dt;
        if (Math.abs(dy) > 10) e.y += Math.sign(dy) * e.speed * 0.55 * dt;
      }
      e.y = Math.max(LANE_Y_MIN, Math.min(LANE_Y_MAX, e.y));

      // Ataque / Disparo con telegraph breve
      e.fireCd -= dt;
      if (e.fireCd < 0.35 && e.fireCd > 0) e.telegraph = e.fireCd;
      if (e.fireCd <= 0) {
        e.telegraph = 0;
        if (e.kind === 'inspector' && Math.abs(dx) < 50 && Math.abs(dy) < 24 && p.z < 18) {
          damagePlayer(18);
          e.fireCd = 1.6;
        } else if (Math.abs(dx) < 260) {
          g.enemyBullets.push({
            x: e.x + e.facing * 12,
            y: e.y,
            z: e.kind === 'drone' ? 44 : 20,
            vx: e.facing * (e.kind === 'activist' ? 165 : 195),
            vy: (dy / Math.max(80, Math.abs(dx))) * 55,
            vz: e.kind === 'drone' ? -35 : 0,
            kind: e.kind === 'activist' ? 'sonic' : 'bullet',
            damage: 14,
            life: 2.2,
          });
          if (Math.random() < 0.28) spawnPopup(e.x, e.y - 54, ENEMY_TYPES[e.kind].shout, '#FCA5A5', 8.5);
          e.fireCd = e.kind === 'streamer' ? 1.85 : 2.1;
        } else {
          e.fireCd = 1.0;
        }
      }
    }

    // Jefe IA (los 5 Jefes únicos)
    if (g.boss) {
      const bs = g.boss;
      if (bs.hurtFlash > 0) bs.hurtFlash -= dt;
      bs.y += bs.dirY * (bs.phase === 2 ? 48 : 30) * dt;
      if (bs.y > LANE_Y_MAX - 10) bs.dirY = -1;
      if (bs.y < LANE_Y_MIN + 12) bs.dirY = 1;
      if (bs.id === 'vip_jet') {
        bs.x = 240 + Math.sin(gameTime * 1.4) * 65;
      }

      // Actualizar hazards (Shadowban / Bombas / Escombros)
      for (let hi = bs.hazards.length - 1; hi >= 0; hi--) {
        const hz = bs.hazards[hi];
        hz.timer -= dt;
        if (hz.timer <= 0) {
          soundEngine.play('explode');
          g.screenShake = 0.25;
          if (hz.shape === 'lane') {
            if (Math.abs(p.y - hz.y) < 18 && p.z < 20) damagePlayer(22);
          } else {
            if (Math.hypot(p.x - hz.x, p.y - hz.y) < (hz.r || 24) && p.z < 22) damagePlayer(22);
          }
          spawnSparkBurst(hz.x || ARENA_W * 0.5, hz.y, '#EF4444', 10);
          bs.hazards.splice(hi, 1);
        }
      }

      bs.attackCd -= dt;
      if (bs.attackCd <= 0) {
        const shots = bs.phase === 2 ? 3 : 2;
        for (let s = 0; s < shots; s++) {
          g.enemyBullets.push({
            x: bs.x - 24,
            y: bs.y + (s - 0.5) * 18,
            z: bs.z > 20 ? bs.z : 24,
            vx: -195 - s * 22,
            vy: (p.y - bs.y) * 0.45,
            kind: bs.id === 'printer_9000' ? 'bill' : bs.id === 'vip_jet' ? 'bomb' : 'bullet',
            damage: 16,
            life: 2.5,
          });
        }
        bs.attackCd = bs.phase === 2 ? 1.15 : 1.55;
      }

      bs.hazardCd -= dt;
      if (bs.hazardCd <= 0) {
        if (bs.id === 'hologram_4k' || bs.id === 'tax_truck') {
          bs.hazards.push({
            shape: 'lane',
            y: p.y,
            label: bs.id === 'hologram_4k' ? '¡ALERTA SHADOWBAN!' : '¡LÁSER EMBARGO!',
            timer: 1.05,
          });
        } else {
          bs.hazards.push({
            shape: 'circle',
            x: p.x + (Math.random() * 40 - 20),
            y: p.y,
            r: 26,
            timer: 1.05,
          });
        }
        bs.hazardCd = bs.phase === 2 ? 2.1 : 3.0;
      }
    }

    // Props, cajas, rehenes, pickups & escombros escape
    for (let i = g.props.length - 1; i >= 0; i--) {
      const pr = g.props[i];
      if (pr.kind === 'pow' && pr.rescued) {
        pr.x += (pr.vx || -95) * dt;
        if (pr.x < -40) g.props.splice(i, 1);
        continue;
      }
      if (pr.kind === 'rubble') {
        pr.z += pr.vz * dt;
        if (pr.z <= 0) {
          soundEngine.play('crash');
          if (Math.hypot(p.x - pr.x, p.y - pr.y) < 24 && p.z < 16) damagePlayer(18);
          spawnSparkBurst(pr.x, pr.y, '#EF4444', 8);
          g.props.splice(i, 1);
        }
        continue;
      }
      if (pr.kind === 'pickup') {
        if (Math.abs(p.x - pr.x) < 26 && Math.abs(p.y - pr.y) < 24 && p.z < 36) {
          if (pr.subType === 'blue_orb') {
            p.special = Math.min(100, p.special + 34);
            soundEngine.play('powerup');
            spawnPopup(p.x, p.y - 46, '+34% ESPECIAL ⚡', '#38BDF8', 11);
          } else if (pr.subType === 'medkit') {
            p.hp = Math.min(p.maxHp, p.hp + 38);
            soundEngine.play('powerup');
            spawnPopup(p.x, p.y - 46, '+38 HP', '#10B981', 11);
          } else if (pr.subType === 'coin') {
            g.score += 120;
            soundEngine.play('coin');
            spawnPopup(p.x, p.y - 42, '+120 COIN', '#FACC15', 10);
          } else if (pr.subType === 'mount') {
            p.mountHp = g.hero.mountHp;
            p.invuln = 0.8;
            soundEngine.play('go');
            triggerHaptic('heavy');
            spawnPopup(p.x, p.y - 54, `🚀 ¡${g.hero.mountName.toUpperCase()}!`, '#FACC15', 11);
          } else if (WEAPON_SPECS[pr.subType]) {
            p.weapon = pr.subType;
            p.ammo = WEAPON_SPECS[pr.subType].ammo;
            soundEngine.play('powerup');
            triggerHaptic('medium');
            spawnPopup(p.x, p.y - 52, `${WEAPON_SPECS[pr.subType].name.toUpperCase()}!`, WEAPON_SPECS[pr.subType].color, 11);
          }
          g.props.splice(i, 1);
          updateHudDom();
        }
        continue;
      }

      if ((pr.kind === 'crate' || pr.kind === 'barricade' || pr.kind === 'server') && pr.hp <= 0) {
        soundEngine.play('crash');
        g.score += 80;
        spawnSparkBurst(pr.x, pr.y - 16, '#F59E0B', 9);
        if (pr.kind === 'crate' && pr.drop) {
          g.props.push({ kind: 'pickup', subType: pr.drop, x: pr.x, y: pr.y });
        } else if (pr.kind === 'server') {
          g.props.push({ kind: 'pickup', subType: 'blue_orb', x: pr.x, y: pr.y });
        }
        g.props.splice(i, 1);
      }
    }

    // Balas enemigas
    for (let i = g.enemyBullets.length - 1; i >= 0; i--) {
      const b = g.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += (b.vy || 0) * dt;
      b.z = Math.max(0, (b.z || 20) + (b.vz || 0) * dt);
      b.life -= dt;
      if (b.life <= 0 || b.x < -30 || b.x > ARENA_W + 30) {
        g.enemyBullets.splice(i, 1);
        continue;
      }
      if (Math.abs(b.x - p.x) < 16 && Math.abs(b.y - p.y) < 16 && Math.abs((b.z || 18) - p.z) < 34) {
        g.enemyBullets.splice(i, 1);
        damagePlayer(b.damage || 14);
      }
    }

    // Partículas y casquillos
    for (let i = g.particles.length - 1; i >= 0; i--) {
      const pt = g.particles[i];
      pt.x += (pt.vx || 0) * dt;
      pt.y += (pt.vy || 0) * dt;
      if (pt.casing) pt.vy += 260 * dt;
      pt.life -= dt;
      if (pt.life <= 0) g.particles.splice(i, 1);
    }

    updateHudDom();
  }

  function renderCanvas() {
    const canvas = container.querySelector('#freedom-canvas');
    if (!canvas || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = ARENA_W * dpr;
    const targetH = ARENA_H * dpr;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const c = canvas.getContext('2d');
    c.save();
    c.scale(dpr, dpr);

    // Screen shake
    if (g.screenShake > 0) {
      c.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
    }

    const stage = FREEDOM_STAGES[g.stageIdx];
    drawStageBackdrop(c, stage, g.camX, gameTime, g.escapeMode);

    // Painter's algorithm (ordena por Y en profundidad 2.5D)
    const drawList = [{ type: 'hero', y: g.player.y }];
    g.props.forEach((pr, idx) => drawList.push({ type: 'prop', y: pr.y, item: pr, idx }));
    g.enemies.forEach((e, idx) => drawList.push({ type: 'enemy', y: e.y, item: e, idx }));
    if (g.boss) drawList.push({ type: 'boss', y: g.boss.y, item: g.boss });

    drawList.sort((a, b) => a.y - b.y);
    drawList.forEach((entry) => {
      if (entry.type === 'hero') drawHero(c, g.player, g.hero, gameTime);
      else if (entry.type === 'enemy') drawEnemy(c, entry.item, gameTime);
      else if (entry.type === 'prop') {
        if (entry.item.kind === 'pickup' && entry.item.subType === 'mount') {
          drawMountPickup(c, entry.item, g.hero, gameTime);
        } else if (entry.item.kind === 'rubble') {
          drawRubble(c, entry.item);
        } else {
          drawPowAndProps(c, entry.item, gameTime);
        }
      } else if (entry.type === 'boss') {
        drawBoss(c, entry.item, gameTime);
      }
    });

    drawBulletsAndParticles(c, g.enemyBullets, g.particles, g.heroBullets, g.specialFx, g.hero, gameTime);

    // Barra de Jefe en parte superior del Canvas cuando hay Jefe
    if (g.boss) {
      const bPct = Math.max(0, g.boss.hp / g.boss.maxHp);
      c.fillStyle = 'rgba(8, 10, 18, 0.85)';
      c.fillRect(14, 10, ARENA_W - 28, 18);
      c.fillStyle = g.boss.phase === 2 ? '#EF4444' : '#F59E0B';
      c.fillRect(16, 12, (ARENA_W - 32) * bPct, 14);
      c.strokeStyle = 'rgba(255,255,255,0.28)';
      c.strokeRect(14, 10, ARENA_W - 28, 18);
      c.fillStyle = '#FFFFFF';
      c.font = '900 9px Inter, sans-serif';
      c.textAlign = 'center';
      c.fillText(`⚠️ ${g.boss.name.toUpperCase()} · ${Math.max(0, Math.round(g.boss.hp))} HP`, ARENA_W / 2, 22);
    }

    // Banner cinematográfico de inicio de Distrito (Stage 1..5)
    if (g.stageBannerTimer > 0 && !g.boss && !g.escapeMode) {
      const alpha = Math.min(1, g.stageBannerTimer * 1.4);
      c.save();
      c.globalAlpha = alpha;
      c.fillStyle = 'rgba(9, 13, 22, 0.84)';
      c.strokeStyle = stage.curbColor;
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(30, 44, ARENA_W - 60, 44, 10);
      c.fill();
      c.stroke();
      c.fillStyle = stage.curbColor;
      c.font = '900 10px Inter, sans-serif';
      c.textAlign = 'center';
      c.fillText(`DISTRITO ${stage.id} DE 5 · ¡ADELANTE!`, ARENA_W / 2, 60);
      c.fillStyle = '#FFFFFF';
      c.font = '900 13px "Plus Jakarta Sans", Inter, sans-serif';
      c.fillText(stage.name.toUpperCase(), ARENA_W / 2, 77);
      c.restore();
    }

    // Reloj Escape Final de 20s
    if (g.escapeMode) {
      c.fillStyle = 'rgba(127, 29, 29, 0.9)';
      c.beginPath();
      c.roundRect(ARENA_W / 2 - 74, 10, 148, 22, 6);
      c.fill();
      c.fillStyle = '#FEF08A';
      c.font = '900 11px Inter, sans-serif';
      c.textAlign = 'center';
      c.fillText(`⏱️ ESCAPE LIBRE: ${Math.max(0, g.escapeTimer).toFixed(1)}s`, ARENA_W / 2, 25);
    }

    c.restore();
  }

  function drawMountPickup(c, item, hero, time) {
    const bob = Math.sin(time * 5) * 2.5;
    c.save();
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.beginPath();
    c.ellipse(item.x, item.y + 4, 24, 7, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = hero.mountColor;
    c.strokeStyle = '#FEF08A';
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(item.x - 22, item.y - 26 + bob, 44, 22, 6);
    c.fill();
    c.stroke();
    c.fillStyle = '#090D16';
    c.font = '900 8px Inter, sans-serif';
    c.textAlign = 'center';
    c.fillText('SUBIR ▶', item.x, item.y - 12 + bob);
    c.restore();
  }

  function drawRubble(c, item) {
    c.save();
    c.fillStyle = 'rgba(239, 68, 68, 0.45)';
    c.beginPath();
    c.ellipse(item.x, item.y, 16, 6, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#78350F';
    c.strokeStyle = '#EF4444';
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(item.x - 10, item.y - item.z - 16, 20, 16, 3);
    c.fill();
    c.stroke();
    c.restore();
  }

  function updateHudDom() {
    if (!g) return;
    const p = g.player;
    const hpEl = container.querySelector('#fr-hud-hp');
    const hpBar = container.querySelector('#fr-hud-hp-bar');
    const specBar = container.querySelector('#fr-hud-spec-bar');
    const specBtn = container.querySelector('#fr-btn-special');
    const weapEl = container.querySelector('#fr-hud-weap');
    const scoreEl = container.querySelector('#fr-hud-score');
    const stgEl = container.querySelector('#fr-hud-stage');

    if (hpEl) {
      hpEl.textContent = p.mountHp > 0 ? `🛡️ ${Math.ceil(p.mountHp)}` : `${Math.ceil(p.hp)} HP`;
    }
    if (hpBar) {
      const pct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
      hpBar.style.width = `${pct}%`;
    }
    if (specBar) specBar.style.width = `${Math.round(p.special)}%`;
    if (specBtn) {
      const ready = p.special >= 100;
      specBtn.classList.toggle('animate-pulse', ready);
      specBtn.classList.toggle('ring-2', ready);
      specBtn.classList.toggle('ring-sky-300', ready);
    }
    if (weapEl) {
      const sp = WEAPON_SPECS[p.weapon] || WEAPON_SPECS.P;
      weapEl.textContent = p.mountHp > 0 ? 'TANQUE' : `${sp.code} ${p.ammo === Infinity ? '∞' : '×' + p.ammo}`;
    }
    if (scoreEl) scoreEl.textContent = formatNum(g.score);
    if (stgEl) {
      const st = FREEDOM_STAGES[g.stageIdx];
      const prog = g.boss ? 'JEFE' : `${Math.min(99, Math.round((g.stageScroll / st.length) * 100))}%`;
      stgEl.textContent = `N${st.id}/5 · ${prog}`;
    }
  }

  function startLoop() {
    stopLoop();
    lastTs = performance.now();
    const tick = (now) => {
      if (unmounted || mode !== 'play') return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      stepGame(dt);
      renderCanvas();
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

  function startContinueCountdown() {
    mode = 'continue';
    continueLeft = 10;
    render();
    if (continueTimerId) clearInterval(continueTimerId);
    continueTimerId = setInterval(() => {
      continueLeft -= 1;
      const numEl = container.querySelector('#fr-continue-sec');
      if (numEl) numEl.textContent = String(Math.max(0, continueLeft));
      if (continueLeft <= 0) {
        clearInterval(continueTimerId);
        continueTimerId = null;
        finishGame(false);
      }
    }, 1000);
  }

  async function finishGame(victory) {
    stopLoop();
    if (continueTimerId) {
      clearInterval(continueTimerId);
      continueTimerId = null;
    }
    g.victory = Boolean(victory);
    mode = 'gameover';

    if (victory) {
      soundEngine.play('finish');
      launchConfetti({ count: 70 });
    } else {
      soundEngine.play('crash');
    }

    const pName = ctx.getPlayerName ? ctx.getPlayerName() : 'F3nix';
    epilogueData = buildEpilogueNewspaper({
      playerName: pName,
      hero: g.hero,
      score: g.score,
      powCount: g.powCount,
      kills: g.kills,
      victory,
    });

    render();

    try {
      const res = await api.submitArcadeRun('freedom', {
        score: g.score,
        waveOrLevel: g.stageIdx + 1,
        detail: `${g.hero.shortName} · ${g.powCount} POW${victory ? ' · VICTORIA' : ''}`,
        skinId: g.hero.id,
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
      const res = await api.getArcadeToday('freedom', ctx.state.tgCtx?.chatInstance);
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup);
      if (res.profile) ctx.updateProfile(res.profile);
      if (mode === 'menu' || mode === 'gameover') render();
    } catch {}
  }

  async function selectOrUnlockHero(hero) {
    soundEngine.play('click');
    triggerHaptic('selection');
    const unlocked = isHeroUnlocked(hero);
    if (!unlocked) {
      const coins = ctx.state.profile?.coins ?? 0;
      if (coins < hero.priceCoins) {
        showQuickCoinsPrompt(ctx, {
          itemName: hero.name,
          priceCoins: hero.priceCoins,
          onCoinsAdded: () => render(),
        });
        return;
      }
    }
    try {
      const res = await api.selectArcadeSkin('freedom', hero.id);
      ctx.updateProfile(res.profile);
      ctx.showToast(res.message || `${hero.shortName} equipado`, '🦅');
      render();
    } catch (err) {
      ctx.showToast(err?.message || 'No se pudo equipar', '⚠️');
    }
  }

  function renderLeaderboardSection() {
    const activeRows = lbScope === 'group' ? groupLeaderboard : leaderboard;
    return `
      <div class="glass-card rounded-2xl p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-display text-xs font-extrabold text-white">🏆 Top Liberadores Hoy</h3>
          ${renderLeaderboardScopeToggleHtml(lbScope)}
        </div>
        ${
          lbScope === 'group' && !hasGroup
            ? `<p class="text-[11px] text-slate-400 py-1.5">Abrí Golden Freedom desde un grupo de Telegram para competir en su ranking privado.</p>`
            : activeRows.length === 0
              ? `<p class="text-[11px] text-slate-400 py-1.5">Sin marcas cargadas hoy. ¡Sé el primero en liberar el Distrito 1!</p>`
              : `<div class="space-y-1.5">
                  ${activeRows
                    .slice(0, 6)
                    .map(
                      (r, idx) => `
                    <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/8 text-[11px]">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-4 text-center font-black ${idx === 0 ? 'text-amber-300' : 'text-slate-400'}">#${idx + 1}</span>
                        <span class="font-bold text-white truncate">${escapeHTML(r.player_name)}</span>
                        <span class="text-[9px] text-slate-400 truncate hidden xs:inline">${escapeHTML(r.detail || '')}</span>
                      </div>
                      <span class="font-black text-amber-300 shrink-0">${formatNum(r.score)}</span>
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
    const equipped = getFreedomHero(selectedHeroId());
    const refs = p.referrals?.count || 0;

    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        <!-- Hero Banner -->
        <div class="glass-freedom rounded-2xl p-4 relative overflow-hidden">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-black uppercase tracking-wider">
                🦅 2.5D · Metal Slug + Golden Axe
              </span>
              <h2 class="font-display text-xl font-black text-white mt-1 leading-tight">
                Golden Freedom 2086
              </h2>
              <p class="text-[11px] text-slate-300 mt-0.5 leading-snug">
                5 Distritos con Jefes, armas [H][S][R][L], vehículos blindados y rescate POW.
              </p>
            </div>
            <div class="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-right shrink-0">
              <p class="text-[9px] font-bold text-slate-400 uppercase">Equipado</p>
              <p class="text-[11px] font-extrabold text-amber-300">${escapeHTML(equipped.shortName)}</p>
            </div>
          </div>

          <div class="mt-3 p-2.5 rounded-xl bg-black/35 border border-white/10 space-y-1">
            <div class="flex items-center justify-between text-[11px]">
              <span class="font-extrabold text-white">${escapeHTML(equipped.name)}</span>
              <span class="text-[10px] font-bold text-sky-300">🔵 ${escapeHTML(equipped.specialName)}</span>
            </div>
            <p class="text-[10px] text-slate-300/90 leading-snug">${escapeHTML(equipped.perk)}</p>
            <p class="text-[10px] text-amber-300/90 font-semibold">🚙 Montura: ${escapeHTML(equipped.mountName)}</p>
          </div>

          <div class="mt-3 grid grid-cols-1 gap-2">
            <button id="fr-start-btn" type="button"
              class="btn-hero-freedom w-full py-3 px-4 rounded-xl text-slate-950 font-display font-black text-sm tracking-wide shadow-lg active:scale-[0.98] transition">
              🦅 JUGAR MISIÓN 2086 (PRÓLOGO + 5 NIVELES)
            </button>
            <div class="grid grid-cols-2 gap-2">
              <button id="fr-quick-btn" type="button"
                class="py-2 px-3 rounded-xl glass-subtle hover:bg-white/10 text-[11px] font-extrabold text-white whitespace-nowrap active:scale-95 transition">
                ⚡ Jugar Directo
              </button>
              <button id="fr-story-btn" type="button"
                class="py-2 px-3 rounded-xl glass-subtle hover:bg-white/10 text-[11px] font-extrabold text-sky-300 whitespace-nowrap active:scale-95 transition">
                📖 Ver Cómic / Guía
              </button>
            </div>
          </div>
        </div>

        <!-- Selección / Tienda de los 4 Héroes -->
        <div class="glass-card rounded-2xl p-3.5 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-display text-xs font-extrabold text-white">🦾 Elegí tu Héroe (4 Parodias)</h3>
            <span class="text-[10px] font-bold text-amber-300">${formatNum(p.coins ?? 0)} ⚡ · ${refs} ref</span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            ${FREEDOM_HEROES_LIST.map((h) => {
              const unlocked = isHeroUnlocked(h);
              const isEq = h.id === equipped.id;
              const statusTxt = isEq
                ? '✓ Equipado'
                : unlocked
                  ? 'Elegir'
                  : h.id === 'architect'
                    ? `🔒 ${h.priceCoins} ⚡ · 2 Ref`
                    : `🔒 ${h.priceCoins} ⚡`;
              return `
                <button type="button" data-pick-hero="${h.id}"
                  class="text-left p-2.5 rounded-xl border transition active:scale-[0.97] ${
                    isEq
                      ? 'bg-amber-500/15 border-amber-400/70 shadow-md shadow-amber-500/15'
                      : 'bg-white/5 border-white/10 hover:bg-white/10'
                  }">
                  <div class="flex items-center justify-between gap-1">
                    <span class="text-xs font-extrabold text-white">${escapeHTML(h.shortName)}</span>
                    <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${h.primary}"></span>
                  </div>
                  <p class="text-[10px] text-slate-300 mt-0.5 leading-tight">${escapeHTML(h.archetype)}</p>
                  <div class="mt-2 inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black ${
                    isEq
                      ? 'bg-amber-400 text-slate-950'
                      : unlocked
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                        : 'bg-white/10 text-amber-200'
                  }">
                    ${statusTxt}
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        ${
          !p.isPro
            ? renderProBannerHtml({
                headline: 'Los 4 Héroes + Continue Ilimitado · PRO',
                perk: 'Destrabá a El León, Arquitecto Azul, Magnate X y El Tycoon en las 21 apps.',
              })
            : ''
        }

        ${renderLeaderboardSection()}
      </div>
    `;

    bindShopTriggers(container, ctx);
    container.querySelector('#fr-start-btn').addEventListener('click', () => startMission({ showIntro: true }));
    container.querySelector('#fr-quick-btn').addEventListener('click', () => startMission({ showIntro: false }));
    container.querySelector('#fr-story-btn').addEventListener('click', () => {
      soundEngine.play('click');
      prologueIndex = 0;
      mode = 'prologue';
      render();
    });
    container.querySelectorAll('[data-pick-hero]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hero = getFreedomHero(btn.dataset.pickHero);
        selectOrUnlockHero(hero);
      });
    });
    container.querySelectorAll('[data-lb-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbScope = btn.dataset.lbScope;
        render();
      });
    });
  }

  function renderPrologue() {
    const panel = INTRO_COMIC_PANELS[prologueIndex] || INTRO_COMIC_PANELS[0];
    const isLast = prologueIndex >= INTRO_COMIC_PANELS.length - 1;
    const eq = getFreedomHero(selectedHeroId());

    container.innerHTML = `
      <div class="screen-enter flex-1 flex flex-col justify-center py-2 space-y-3">
        <div class="glass-freedom rounded-3xl p-5 border border-amber-400/40 space-y-4 shadow-2xl">
          <div class="flex items-center justify-between gap-2">
            <span class="px-2.5 py-1 rounded-full text-[10px] font-black tracking-wider uppercase"
              style="background:${panel.accent}24; color:${panel.accent}; border: 1px solid ${panel.accent}55;">
              ${escapeHTML(panel.badge)}
            </span>
            <span class="text-[11px] font-bold text-slate-400">${prologueIndex + 1} / ${INTRO_COMIC_PANELS.length}</span>
          </div>

          <div class="h-32 rounded-2xl bg-[#0B1020] border border-white/10 flex flex-col items-center justify-center p-4 text-center relative overflow-hidden">
            <div class="text-4xl mb-1.5">${panel.icon}</div>
            <h3 class="font-display text-base font-black text-white">${escapeHTML(panel.title)}</h3>
          </div>

          <p class="text-xs text-slate-200 leading-relaxed whitespace-pre-line">${escapeHTML(panel.body)}</p>

          <div class="flex items-center justify-between gap-2 pt-1">
            <button id="fr-skip-intro" type="button"
              class="px-3 py-2.5 rounded-xl glass-subtle text-[11px] font-bold text-slate-300 hover:text-white">
              Saltar
            </button>
            <button id="fr-next-intro" type="button"
              class="btn-hero-freedom flex-1 py-2.5 px-4 rounded-xl text-slate-950 font-display font-black text-xs active:scale-95 transition">
              ${isLast ? `🦅 ¡DESPLEGAR CON ${escapeHTML(eq.shortName.toUpperCase())}!` : 'SIGUIENTE VIÑETA ▶'}
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#fr-skip-intro').addEventListener('click', () => startMission({ showIntro: false }));
    container.querySelector('#fr-next-intro').addEventListener('click', () => {
      soundEngine.play('click');
      if (isLast) {
        startMission({ showIntro: false });
      } else {
        prologueIndex += 1;
        renderPrologue();
      }
    });
  }

  function renderPlayHudAndControls() {
    if (!g) return;
    const st = FREEDOM_STAGES[g.stageIdx];
    const hero = g.hero;
    const p = g.player;
    const sp = WEAPON_SPECS[p.weapon] || WEAPON_SPECS.P;

    container.innerHTML = `
      <div class="game-shell-playing flex-1 flex flex-col justify-between gap-2 select-none">
        <!-- HUD Compacto Superior -->
        <div class="glass-card rounded-xl px-2.5 py-2 space-y-1.5 shrink-0">
          <div class="flex items-center justify-between gap-2 text-[11px]">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="font-black text-amber-300 truncate">${escapeHTML(hero.shortName)}</span>
              <span id="fr-hud-hp" class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-black text-[10px]">${Math.ceil(p.hp)} HP</span>
              <span id="fr-hud-weap" class="px-1.5 py-0.5 rounded bg-white/10 text-amber-200 font-black text-[10px]">${sp.code} ∞</span>
            </div>
            <div class="flex items-center gap-2 shrink-0 font-black">
              <span id="fr-hud-stage" class="text-[10px] text-sky-300">N${st.id}/5</span>
              <span id="fr-hud-score" class="text-xs text-white">${formatNum(g.score)}</span>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-1.5">
            <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div id="fr-hud-hp-bar" class="h-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all" style="width:${(p.hp / p.maxHp) * 100}%"></div>
            </div>
            <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div id="fr-hud-spec-bar" class="h-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all" style="width:${p.special}%"></div>
            </div>
          </div>
        </div>

        <!-- Canvas 2.5D Ampliado -->
        <div class="flex-1 flex items-center justify-center min-h-0">
          <div class="w-full relative rounded-2xl overflow-hidden border border-white/12 bg-black shadow-2xl">
            <canvas id="freedom-canvas" class="w-full aspect-[36/39] block touch-none"></canvas>
          </div>
        </div>

        <!-- Controles Arcade Anclados Abajo (Zona Pulgar) -->
        <div class="game-controls-dock space-y-2.5 pt-1">
          <div class="flex items-center justify-between gap-2.5 px-0.5">
            <!-- Stick 360° -->
            <div id="fr-joystick"
              class="relative w-[104px] h-[104px] rounded-full bg-white/5 border-2 border-amber-400/40 shrink-0 touch-none flex items-center justify-center">
              <span class="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 text-[9px] text-amber-300/60 font-black">▲</span>
              <span class="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] text-amber-300/60 font-black">▼</span>
              <span class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[9px] text-amber-300/60 font-black">◀</span>
              <span class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-amber-300/60 font-black">▶</span>
              <div id="fr-joy-knob"
                class="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 border-2 border-white shadow-lg flex items-center justify-center text-[10px] font-black text-slate-950">
                ✚
              </div>
            </div>

            <!-- Botonera derecha 2x2 -->
            <div class="grid grid-cols-2 gap-2 flex-1 max-w-[230px]">
              <button id="fr-btn-jump" type="button"
                class="py-3.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-display font-black text-xs active:scale-90 transition touch-none">
                ⬆️ ${hero.doubleJump ? 'JETPACK' : 'SALTAR'}
              </button>
              <button id="fr-btn-fire" type="button"
                class="py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 border border-amber-300 text-slate-950 font-display font-black text-xs shadow-lg active:scale-90 transition touch-none">
                🔫 FUEGO
              </button>
              <button id="fr-btn-dash" type="button"
                class="py-3.5 rounded-xl bg-violet-500/20 border border-violet-400/45 text-violet-200 font-display font-black text-xs active:scale-90 transition touch-none">
                ⚡ DASH
              </button>
              <button id="fr-btn-special" type="button"
                class="py-3.5 rounded-xl bg-sky-500/25 border border-sky-400/60 text-sky-200 font-display font-black text-xs active:scale-90 transition touch-none">
                🔵 ESPECIAL
              </button>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2">
            <button id="fr-pause-btn" type="button"
              class="px-3.5 py-2 rounded-xl glass-subtle text-[11px] font-extrabold text-slate-200">
              ⏸ Pausa
            </button>
            <button id="fr-crate-ad-btn" type="button"
              class="flex-1 py-2 px-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-black truncate active:scale-95 transition">
              🎬 Caja Rocket [R] Gratis
            </button>
            <button id="fr-exit-btn" type="button"
              class="px-3.5 py-2 rounded-xl glass-subtle text-[11px] font-extrabold text-slate-400 hover:text-white">
              Salir
            </button>
          </div>
        </div>
      </div>
    `;

    bindArcadeControls();
    renderCanvas();
  }

  function bindArcadeControls() {
    const joyEl = container.querySelector('#fr-joystick');
    const knobEl = container.querySelector('#fr-joy-knob');
    const maxR = 28;

    const updateStick = (clientX, clientY) => {
      const rect = joyEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joy.dx = dx / maxR;
      joy.dy = dy / maxR;
      if (knobEl) {
        knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      }
    };

    const resetStick = () => {
      joy.active = false;
      joy.pointerId = null;
      joy.dx = 0;
      joy.dy = 0;
      if (knobEl) knobEl.style.transform = 'translate(-50%, -50%)';
    };

    joyEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      joyEl.setPointerCapture(e.pointerId);
      joy.active = true;
      joy.pointerId = e.pointerId;
      updateStick(e.clientX, e.clientY);
    });
    joyEl.addEventListener('pointermove', (e) => {
      if (joy.active && e.pointerId === joy.pointerId) updateStick(e.clientX, e.clientY);
    });
    joyEl.addEventListener('pointerup', resetStick);
    joyEl.addEventListener('pointercancel', resetStick);

    const fireBtn = container.querySelector('#fr-btn-fire');
    fireBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      keys.fire = true;
      performAttack();
    });
    const stopFire = () => {
      keys.fire = false;
    };
    fireBtn.addEventListener('pointerup', stopFire);
    fireBtn.addEventListener('pointercancel', stopFire);
    fireBtn.addEventListener('pointerleave', stopFire);

    container.querySelector('#fr-btn-jump').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      triggerHeroJump();
    });
    container.querySelector('#fr-btn-dash').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      triggerHeroDashOrDismount();
    });
    container.querySelector('#fr-btn-special').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      triggerHeroSpecial();
    });

    container.querySelector('#fr-pause-btn').addEventListener('click', () => {
      soundEngine.play('click');
      stopLoop();
      mode = 'pause';
      render();
    });
    container.querySelector('#fr-exit-btn').addEventListener('click', () => {
      soundEngine.play('click');
      stopLoop();
      mode = 'menu';
      render();
    });

    const crateBtn = container.querySelector('#fr-crate-ad-btn');
    if (ctx.state.profile?.isPro) {
      crateBtn.textContent = '⭐ Caja Rocket [R] PRO Gratis';
    }
    crateBtn.addEventListener('click', async () => {
      if (!g) return;
      soundEngine.play('click');
      stopLoop();
      try {
        if (!ctx.state.profile?.isPro) {
          await ctx.watchRewardedAd('revive');
        }
        g.player.weapon = 'R';
        g.player.ammo = WEAPON_SPECS.R.ammo;
        spawnPopup(g.player.x, g.player.y - 54, '🚀 ROCKET [R] CARGADO!', '#EF4444', 11);
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
      if (!unmounted && g) {
        mode = 'play';
        startLoop();
      }
    });
  }

  function renderPauseOverlay() {
    const st = g ? FREEDOM_STAGES[g.stageIdx] : FREEDOM_STAGES[0];
    container.innerHTML = `
      <div class="screen-enter flex-1 flex flex-col justify-center py-6">
        <div class="glass-freedom rounded-3xl p-5 text-center space-y-4">
          <div class="text-3xl">⏸️</div>
          <div>
            <p class="text-[10px] font-black uppercase tracking-wider text-amber-300">Nivel ${st.id} / 5</p>
            <h3 class="font-display text-lg font-black text-white mt-0.5">${escapeHTML(st.name)}</h3>
            <p class="text-xs text-slate-300 mt-1">Puntaje actual: <strong class="text-amber-300">${formatNum(g?.score || 0)}</strong></p>
          </div>
          <div class="space-y-2">
            <button id="fr-resume-btn" type="button"
              class="btn-hero-freedom w-full py-3 rounded-xl text-slate-950 font-display font-black text-xs">
              ▶ CONTINUAR MISIÓN
            </button>
            <button id="fr-quit-menu-btn" type="button"
              class="w-full py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-300">
              Volver al Cuartel (Salir)
            </button>
          </div>
        </div>
      </div>
    `;
    container.querySelector('#fr-resume-btn').addEventListener('click', () => {
      soundEngine.play('click');
      mode = 'play';
      render();
      startLoop();
    });
    container.querySelector('#fr-quit-menu-btn').addEventListener('click', () => {
      soundEngine.play('click');
      mode = 'menu';
      render();
    });
  }

  function renderContinueScreen() {
    const st = FREEDOM_STAGES[g?.stageIdx || 0];
    container.innerHTML = `
      <div class="screen-enter flex-1 flex flex-col justify-center py-4">
        <div class="glass-freedom rounded-3xl p-5 text-center space-y-4 border border-amber-400/50">
          <p class="text-[11px] font-black uppercase tracking-widest text-rose-400">CAÍDA EN COMBATE · NIVEL ${st.id}</p>
          <div id="fr-continue-sec" class="font-display text-5xl font-black text-amber-300 tabular-nums drop-shadow">
            ${continueLeft}
          </div>
          <div>
            <h3 class="font-display text-lg font-black text-white">¿INSERT COIN?</h3>
            <p class="text-xs text-slate-300 mt-1">
              Seguí exactamente donde estabas con <strong>100% HP + Especial + Caja [R] Rocket</strong>.
            </p>
          </div>
          <div class="space-y-2">
            <button id="fr-insert-coin-btn" type="button"
              class="btn-hero-freedom w-full py-3.5 px-4 rounded-xl text-slate-950 font-display font-black text-xs shadow-xl active:scale-95 transition">
              ${ctx.state.profile?.isPro ? '⭐ INSERT COIN PRO (GRATIS SIN ANUNCIO)' : '🎬 INSERT COIN GRATIS (15s · Rescate)'}
            </button>
            <button id="fr-give-up-btn" type="button"
              class="w-full py-2.5 rounded-xl glass-subtle text-[11px] font-bold text-slate-300">
              Cerrar Partida y Ver Diario Final
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#fr-insert-coin-btn').addEventListener('click', async () => {
      soundEngine.play('coin');
      if (continueTimerId) {
        clearInterval(continueTimerId);
        continueTimerId = null;
      }
      try {
        if (!ctx.state.profile?.isPro) {
          await ctx.watchRewardedAd('revive');
        }
        continueUsed += 1;
        g.player.hp = g.player.maxHp;
        g.player.special = 100;
        g.player.weapon = 'R';
        g.player.ammo = WEAPON_SPECS.R.ammo;
        g.player.invuln = 2.2;
        mode = 'play';
        render();
        startLoop();
      } catch (err) {
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
        startContinueCountdown();
      }
    });
    container.querySelector('#fr-give-up-btn').addEventListener('click', () => finishGame(false));
  }

  function renderGameOverNewspaper() {
    const paper = epilogueData || buildEpilogueNewspaper({
      playerName: ctx.getPlayerName ? ctx.getPlayerName() : 'Jugador',
      hero: g?.hero,
      score: g?.score || 0,
      powCount: g?.powCount || 0,
      kills: g?.kills || 0,
      victory: Boolean(g?.victory),
    });
    const coinsAward = lastRunResult?.coinsAward || (g?.score > 0 ? Math.max(15, Math.min(95, Math.round(g.score / 140))) : 0);

    container.innerHTML = `
      <div class="screen-enter space-y-3 pb-4">
        <!-- Portada Diario de Época (Tabloide Clásico) -->
        <div class="newsprint-card rounded-2xl p-4 border-2 border-slate-900 text-slate-900 shadow-2xl space-y-2">
          <div class="border-b-2 border-slate-900 pb-1.5 flex items-center justify-between text-[9px] font-black tracking-wider uppercase">
            <span>📰 EL LIBERTARIO 2086</span>
            <span>${escapeHTML(paper.kicker)}</span>
          </div>
          <h2 class="font-serif-press text-xl font-black leading-tight text-slate-950">
            ${escapeHTML(paper.headline)}
          </h2>
          <p class="text-xs font-semibold leading-snug text-slate-800">
            ${escapeHTML(paper.subhead)}
          </p>
          <div class="pt-1.5 border-t border-slate-900/25 flex items-center justify-between text-[10px] font-extrabold text-slate-900">
            <span>${escapeHTML(paper.statLine)}</span>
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

        <button id="fr-double-btn" type="button"
          class="hidden w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
        </button>

        <div class="grid grid-cols-2 gap-2">
          <button id="fr-retry-btn" type="button"
            class="btn-hero-freedom py-3 px-3 rounded-xl text-slate-950 font-display font-black text-xs active:scale-95 transition">
            🔄 JUGAR DE NUEVO
          </button>
          <button id="fr-share-btn" type="button"
            class="py-3 px-3 rounded-xl bg-sky-500/20 border border-sky-400/50 text-sky-200 font-display font-black text-xs active:scale-95 transition">
            📣 RETAR AL GRUPO
          </button>
        </div>

        <button id="fr-back-menu-btn" type="button"
          class="w-full py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-300">
          🦾 Cambiar Héroe / Ver Ranking
        </button>

        ${renderLeaderboardSection()}
      </div>
    `;

    attachDoubleRewardButton(container.querySelector('#fr-double-btn'), ctx, {
      baseCoins: coinsAward || 35,
    });
    container.querySelector('#fr-retry-btn').addEventListener('click', () => startMission({ showIntro: false }));
    container.querySelector('#fr-back-menu-btn').addEventListener('click', () => {
      mode = 'menu';
      render();
    });
    container.querySelector('#fr-share-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      const shareUrl = buildAppShareUrl({
        startParam: 'freedom',
        botUsername: ctx.state.config?.botUsername,
        appShortName: ctx.state.config?.appShortName,
        fallbackQuery: { app: 'freedom' },
      });
      const text = `🦅 Metí ${formatNum(g?.score || 0)} pts en Golden Freedom 2086 con ${g?.hero?.shortName || 'El León'} (${g?.powCount || 0} Pymes rescatadas). ¿Me superás en el grupo? 👇`;
      await copyToClipboard(`${text}\n${shareUrl}`);
      shareViaTelegram({ shareUrl, text });
      ctx.showToast('¡Tarjeta copiada y lista para Telegram!', '📣');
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
    if (mode === 'prologue') renderPrologue();
    else if (mode === 'play') renderPlayHudAndControls();
    else if (mode === 'pause') renderPauseOverlay();
    else if (mode === 'continue') renderContinueScreen();
    else if (mode === 'gameover') renderGameOverNewspaper();
    else renderMenu();
  }

  function onKeyDown(e) {
    if (mode !== 'play') return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = true;
    else if (k === 'arrowright' || k === 'd') keys.right = true;
    else if (k === 'arrowup' || k === 'w') keys.up = true;
    else if (k === 'arrowdown' || k === 's') keys.down = true;
    else if (k === ' ' || k === 'j' || k === 'z') {
      e.preventDefault();
      keys.fire = true;
      performAttack();
    } else if (k === 'k' || k === 'x') triggerHeroJump();
    else if (k === 'shift' || k === 'c') triggerHeroDashOrDismount();
    else if (k === 'e' || k === 'v') triggerHeroSpecial();
    else if (k === 'p') {
      stopLoop();
      mode = 'pause';
      render();
    }
  }

  function onKeyUp(e) {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    else if (k === 'arrowright' || k === 'd') keys.right = false;
    else if (k === 'arrowup' || k === 'w') keys.up = false;
    else if (k === 'arrowdown' || k === 's') keys.down = false;
    else if (k === ' ' || k === 'j' || k === 'z') keys.fire = false;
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
      if (continueTimerId) {
        clearInterval(continueTimerId);
        continueTimerId = null;
      }
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    },
  };
}
