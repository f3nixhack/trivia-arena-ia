/**
 * Router principal modular de F3nix Hub (Cloudflare Pages Functions + Vite Dev local).
 * Módulos: Hub/Comunidad · Trivia Arena IA · Escudo Chat · Quórum Express · Roof Runner · Telegram Webhook.
 */

import { authenticateRequest } from './telegramAuth.js';
import { generateTriviaWithGemini, sanitizeTopic, normalizeTopicKey } from './gemini.js';
import { analyzeMessageWithEscudo } from './modules/escudo.js';
import {
  generateChamuyoEdition,
  generateMandoEdition,
  generateEdicionAyerQuestions,
  getIsoWeekKey,
} from './modules/news.js';
import {
  generateBunkerDailyBrief,
  analyzeClickbaitSinHumo,
  normalizeScamPattern,
} from './modules/bunker.js';
import {
  searchRadioStations,
  getRadioStationByUuid,
  listRadioCountries,
} from './modules/radio.js';
import {
  createStore,
  formatPublicProfile,
  generateRoomCode,
  getTodayDateKey,
  getYesterdayDateKey,
  CHECKIN_REWARDS,
  MAX_DAILY_ADS,
  RUNNER_SKINS,
  TURBO_CARS,
  APEX_CARS,
  PHOENIX_SHIPS,
  MAZE_SKINS,
  BJJ_GIS,
  OUTRUN_CARS,
  FREEDOM_HEROES,
  SNAKE_SKINS,
  BLAST_SKINS,
  SURVIVOR_SKINS,
  MERGE_SKINS,
  EMPIRE_SKINS,
} from './store.js';

export const STARS_CATALOG = {
  streak_save: {
    id: 'streak_save',
    title: 'Escudo de Racha + Escaneos',
    description: '+2 Trivias IA hoy, +5 análisis en Escudo Chat y +100 F3nix Coins ⚡.',
    stars: 15,
  },
  arena_pro_7d: {
    id: 'arena_pro_7d',
    title: 'Pase F3nix PRO (7 días)',
    description: 'Probá PRO 1 semana: cero anuncios, Trivias IA, Escudo, Kimonos, naves y autos + 150 Coins ⚡.',
    stars: 35,
  },
  powerup_pack: {
    id: 'powerup_pack',
    title: 'Pack Energía F3nix',
    description: '5× 50/50 + 5× +5s + 3× x2 en Trivia + 250 F3nix Coins ⚡ para todo el Hub.',
    stars: 35,
  },
  vip_coins_pack: {
    id: 'vip_coins_pack',
    title: 'Cofre VIP · 1.000 F3nix Coins',
    description: 'Desbloqueá héroes, skins, autos, naves y kimonos en las 21 apps del Hub.',
    stars: 50,
  },
  arena_pro_30d: {
    id: 'arena_pro_30d',
    title: 'Pase F3nix PRO (30 días)',
    description: 'Trivias IA, Escudo, Radio Favoritas, Kimonos BJJ, héroes, naves y skins PRO sin anuncios en las 21 apps.',
    stars: 120,
  },
};

const DAILY_THEMES = [
  'Cultura General y Curiosidades del Mundo',
  'Ciencia, Espacio y Tecnología Moderna',
  'Cine Clásico y Series de Culto',
  'Geografía Sorprendente y Capitales',
  'Historia Universal y Grandes Inventos',
  'Música Internacional y Rock Histórico',
  'Deportes Mundiales y Récords Olímpicos',
];

function safeSlice(str, maxChars) {
  return Array.from(String(str ?? '').trim()).slice(0, maxChars).join('');
}

function safeInitial(str, fallback = 'J') {
  const first = Array.from(String(str ?? '').trim())[0];
  return first ? first.toUpperCase() : fallback;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function getStreakMultiplier(streak) {
  if (streak >= 5) return 2.0;
  if (streak >= 3) return 1.5;
  if (streak >= 2) return 1.2;
  return 1.0;
}

function verifyAndComputeScore(questions, submittedAnswers, duration = 15) {
  let totalScore = 0;
  let correctCount = 0;
  let currentStreak = 0;
  let maxStreak = 0;
  let totalResponseTime = 0;
  let x2UsedCount = 0;

  const safeAnswers = Array.isArray(submittedAnswers) ? submittedAnswers : [];

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const ans = safeAnswers[i] || {};
    const selectedIndex = typeof ans.selectedIndex === 'number' ? ans.selectedIndex : -1;
    const remaining = Math.max(0, Math.min(duration + 5, Number(ans.timeRemaining || 0)));
    const timeTaken = Math.max(
      0.2,
      Math.min(duration + 5, Number(ans.timeTaken ?? duration - Math.min(duration, remaining)))
    );
    totalResponseTime += timeTaken;

    const usedX2 = Boolean(ans.usedX2) && x2UsedCount < 2;
    if (usedX2) x2UsedCount += 1;

    if (selectedIndex === q.correctIndex) {
      correctCount += 1;
      currentStreak += 1;
      if (currentStreak > maxStreak) maxStreak = currentStreak;

      const speedRatio = Math.max(0, Math.min(1, remaining / duration));
      const basePts = Math.round(500 + 500 * speedRatio);
      const streakMult = getStreakMultiplier(currentStreak);
      const powerMult = usedX2 ? 2 : 1;
      totalScore += Math.round(basePts * streakMult * powerMult);
    } else {
      currentStreak = 0;
    }
  }

  const avgTime = questions.length > 0 ? Number((totalResponseTime / questions.length).toFixed(2)) : 0;

  return {
    score: totalScore,
    correctCount,
    totalQuestions: questions.length,
    avgTime,
    maxStreak,
  };
}

function formatQuorumState(event, members) {
  const confirmed = members.filter((m) => m.status === 'confirmed');
  const waitlist = members.filter((m) => m.status === 'waitlist');
  const declined = members.filter((m) => m.status === 'declined');
  const totalCost = Math.max(0, Number(event.total_cost || 0));
  const perPerson = confirmed.length > 0 && totalCost > 0 ? Math.ceil(totalCost / confirmed.length) : 0;
  const paidCount = confirmed.filter((m) => m.has_paid).length;
  const collectedAmount = paidCount * perPerson;

  return {
    event: {
      code: event.code,
      title: event.title,
      category: event.category,
      eventDate: event.event_date,
      location: event.location,
      maxSpots: Number(event.max_spots || 10),
      totalCost,
      currency: event.currency || '$',
      paymentAlias: event.payment_alias || '',
      creatorId: event.creator_id,
      creatorName: event.creator_name,
      expiresAt: event.expires_at || null,
      createdAt: event.created_at,
    },
    members: members.map((m) => ({
      userId: m.user_id,
      name: m.member_name,
      initial: m.avatar_initial || safeInitial(m.member_name, 'J'),
      status: m.status,
      hasPaid: Boolean(m.has_paid),
      joinedAt: m.joined_at,
    })),
    summary: {
      confirmedCount: confirmed.length,
      waitlistCount: waitlist.length,
      declinedCount: declined.length,
      spotsLeft: Math.max(0, Number(event.max_spots || 10) - confirmed.length),
      perPerson,
      paidCount,
      collectedAmount,
      pendingAmount: Math.max(0, totalCost - collectedAmount),
    },
  };
}

async function applyProductToUser(store, user, productId) {
  if (productId === 'powerup_pack') {
    return store.updateUser(user.telegram_id, {
      powerup_5050: (user.powerup_5050 || 0) + 5,
      powerup_time: (user.powerup_time || 0) + 5,
      powerup_x2: (user.powerup_x2 || 0) + 3,
      coins: (user.coins ?? 50) + 250,
    });
  }
  if (productId === 'streak_save') {
    return store.updateUser(user.telegram_id, {
      daily_creations_limit: (user.daily_creations_limit || 3) + 2,
      escudo_scans_limit: (user.escudo_scans_limit || 3) + 5,
      powerup_5050: (user.powerup_5050 || 0) + 1,
      powerup_time: (user.powerup_time || 0) + 1,
      coins: (user.coins ?? 50) + 100,
    });
  }
  if (productId === 'vip_coins_pack') {
    return store.updateUser(user.telegram_id, {
      coins: (user.coins ?? 50) + 1000,
    });
  }
  if (productId === 'arena_pro_7d') {
    const baseMs =
      user.pro_until && new Date(user.pro_until).getTime() > Date.now()
        ? new Date(user.pro_until).getTime()
        : Date.now();
    const proUntil = new Date(baseMs + 7 * 86400 * 1000).toISOString();
    return store.updateUser(user.telegram_id, {
      pro_until: proUntil,
      title_badge: 'F3nix PRO',
      coins: (user.coins ?? 50) + 150,
      powerup_5050: Math.max((user.powerup_5050 || 0) + 2, 3),
      powerup_time: Math.max((user.powerup_time || 0) + 2, 3),
      powerup_x2: Math.max((user.powerup_x2 || 0) + 1, 2),
    });
  }
  if (productId === 'arena_pro_30d') {
    const baseMs =
      user.pro_until && new Date(user.pro_until).getTime() > Date.now()
        ? new Date(user.pro_until).getTime()
        : Date.now();
    const proUntil = new Date(baseMs + 30 * 86400 * 1000).toISOString();
    return store.updateUser(user.telegram_id, {
      pro_until: proUntil,
      title_badge: 'F3nix PRO',
      coins: (user.coins ?? 50) + 500,
      powerup_5050: Math.max((user.powerup_5050 || 0) + 3, 5),
      powerup_time: Math.max((user.powerup_time || 0) + 3, 5),
      powerup_x2: Math.max((user.powerup_x2 || 0) + 2, 3),
    });
  }
  return user;
}

async function callTelegramBotApi(botToken, method, body) {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

export async function handleApiRequest(request, env = {}) {
  try {
    return await routeApiRequest(request, env);
  } catch (err) {
    console.error('[F3nix Hub API Error]', err);
    return json(
      {
        ok: false,
        error: 'Ocurrió un error temporal en el servidor. Intentá de nuevo en unos segundos.',
      },
      500
    );
  }
}

async function routeApiRequest(request, env = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  const store = createStore(env);

  // 1. Health check público
  if (method === 'GET' && path === '/api/health') {
    return json({
      ok: true,
      hub: 'F3nix Hub',
      apps: ['blast', 'survivor', 'merge', 'empire', 'snake', 'freedom', 'bunker', 'outrun', 'brawl', 'radio', 'bjj', 'phoenix', 'maze', 'turbo', 'apex', 'trivia', 'chamuyo', 'mando', 'runner', 'quorum', 'escudo'],
      storage: store.isSupabase ? 'supabase' : 'memory-dev',
      geminiConfigured: Boolean((env.GEMINI_API_KEY || '').trim()),
      botConfigured: Boolean((env.TELEGRAM_BOT_TOKEN || '').trim()),
      botUsername: env.TELEGRAM_BOT_USERNAME || '',
      appShortName: env.TELEGRAM_APP_SHORT_NAME || 'jugar',
      adsgramConfigured: Boolean((env.ADSGRAM_BLOCK_ID || env.VITE_ADSGRAM_BLOCK_ID || '').trim()),
      starsCatalog: Object.values(STARS_CATALOG),
    });
  }

  // 2. Webhook de Telegram Bot (/start, Telegram Stars y reenvío rápido a Escudo Chat)
  if (method === 'POST' && path === '/api/telegram/webhook') {
    const expectedSecret = (env.TELEGRAM_WEBHOOK_SECRET || '').trim();
    if (expectedSecret) {
      const provided = request.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
      if (provided !== expectedSecret) {
        return json({ ok: false, error: 'Unauthorized webhook' }, 401);
      }
    }

    const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
    if (!botToken) {
      return json({ ok: false, error: 'TELEGRAM_BOT_TOKEN no configurado.' }, 500);
    }

    const update = await readJsonBody(request);

    // A. Pre-checkout de Telegram Stars
    if (update.pre_checkout_query) {
      const q = update.pre_checkout_query;
      let valid = false;
      try {
        const parsed = JSON.parse(q.invoice_payload || '{}');
        valid = Boolean(STARS_CATALOG[parsed.productId]);
      } catch {
        valid = false;
      }
      await callTelegramBotApi(botToken, 'answerPreCheckoutQuery', {
        pre_checkout_query_id: q.id,
        ok: valid,
        error_message: valid ? undefined : 'Producto no disponible.',
      });
      return json({ ok: true });
    }

    // B. Pago completado con Telegram Stars
    if (update.message?.successful_payment) {
      const msg = update.message;
      const payment = msg.successful_payment;
      try {
        const parsed = JSON.parse(payment.invoice_payload || '{}');
        const product = STARS_CATALOG[parsed.productId];
        if (product && msg.from?.id) {
          const user = await store.getOrCreateUser({
            id: String(msg.from.id),
            firstName: safeSlice(msg.from.first_name || 'Jugador', 24) || 'Jugador',
            username: msg.from.username || null,
            photoUrl: null,
          });
          await applyProductToUser(store, user, product.id);
          await store.recordStarsPayment({
            telegramId: String(msg.from.id),
            chargeId: payment.telegram_payment_charge_id,
            productId: product.id,
            starsAmount: payment.total_amount,
            payload: parsed,
          });
          await callTelegramBotApi(botToken, 'sendMessage', {
            chat_id: msg.chat.id,
            text: `⚡ ¡Pago confirmado! Ya acreditamos "${product.title}" en tu cuenta de F3nix Hub.`,
          });
        }
      } catch (err) {
        console.error('Error acreditando pago Stars:', err);
      }
      return json({ ok: true });
    }

    const msg = update.message;
    const msgText = String(msg?.text || msg?.caption || '').trim();

    // C. Comando /start -> abrir F3nix Hub con accesos rápidos
    if (msg && msgText.startsWith('/start')) {
      const botUser = env.TELEGRAM_BOT_USERNAME || 'F3nixBot';
      const shortName = env.TELEGRAM_APP_SHORT_NAME || 'jugar';
      const isPrivate = msg.chat?.type === 'private';
      const mkBtn = (text, startParam, webPath) =>
        isPrivate
          ? { text, web_app: { url: webPath ? `${url.origin}${webPath}` : url.origin } }
          : {
              text,
              url: startParam
                ? `https://t.me/${botUser}/${shortName}?startapp=${startParam}`
                : `https://t.me/${botUser}/${shortName}`,
            };

      await callTelegramBotApi(botToken, 'sendMessage', {
        chat_id: msg.chat.id,
        text:
          '🔥 ¡Bienvenido a *F3nix Hub* (21 apps en 1)!\n\n' +
          '💎 *F3nix Blast 2.5D* · ⚔️ *Cyber Survivor 2099* · 🪐 *Cosmos Merge 2.5D* · ☕ *F3nix Empire 2.5D*\n' +
          '🐍 *Viper Neo 2.5D* · 🦅 *Golden Freedom 2086* · 🏎️ *OutRun 86* · 🥋 *Dojo Brawl* · 👻 *Pac-Man 256*\n' +
          '🛰️ *Búnker IA* · 📻 *F3nix Radio* · 🥋 *BJJ Arena* · 🚀 *Phoenix 88* · ⚡ *Trivia IA* y 7 apps más.\n\n' +
          '📢 Canal oficial: @f3nixtech\n' +
          '💬 Comunidad: @Comunidad_De_Trading_y_Holding\n\n' +
          '💡 *Tip:* En este chat privado también podés **reenviarme cualquier mensaje o link sospechoso** y *Escudo Chat* te dice al instante si es estafa. Usá /reto para lanzar desafíos en grupos.',
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [mkBtn('🚀 Abrir F3nix Hub (21 Apps)', '', '')],
            [mkBtn('💎 F3nix Blast 2.5D', 'blast', '/?app=blast'), mkBtn('⚔️ Cyber Survivor', 'survivor', '/?app=survivor')],
            [mkBtn('🪐 Cosmos Merge 2.5D', 'merge', '/?app=merge'), mkBtn('☕ F3nix Empire 2.5D', 'empire', '/?app=empire')],
            [mkBtn('🛰️ Búnker IA', 'bunker', '/?app=bunker'), mkBtn('📻 F3nix Radio', 'radio', '/?app=radio')],
          ],
        },
      });
      return json({ ok: true });
    }

    // C2. Comando /reto -> tarjeta lista para reenviar a cualquier grupo
    if (msg && msgText.startsWith('/reto')) {
      const botUser = env.TELEGRAM_BOT_USERNAME || 'F3nixBot';
      const shortName = env.TELEGRAM_APP_SHORT_NAME || 'jugar';
      await callTelegramBotApi(botToken, 'sendMessage', {
        chat_id: msg.chat.id,
        text:
          '🏆 *¡DESAFÍO DIARIO DE F3NIX HUB!*\n\n' +
          '¿Quién manda hoy en el grupo? Elegí un reto y competí en vivo sin salir de Telegram 👇',
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '💎 F3nix Blast 2.5D', url: `https://t.me/${botUser}/${shortName}?startapp=blast` },
              { text: '⚔️ Cyber Survivor', url: `https://t.me/${botUser}/${shortName}?startapp=survivor` },
            ],
            [
              { text: '🪐 Cosmos Merge 2.5D', url: `https://t.me/${botUser}/${shortName}?startapp=merge` },
              { text: '☕ F3nix Empire 2.5D', url: `https://t.me/${botUser}/${shortName}?startapp=empire` },
            ],
            [
              { text: '🐍 Viper Neo 2.5D', url: `https://t.me/${botUser}/${shortName}?startapp=snake` },
              { text: '👻 Pac-Man 256', url: `https://t.me/${botUser}/${shortName}?startapp=maze` },
            ],
          ],
        },
      });
      return json({ ok: true });
    }

    // D. Reenvío directo o /escudo en chat privado -> diagnóstico instantáneo de Escudo Chat
    if (msg && msg.chat?.type === 'private' && msgText.length >= 6 && !msgText.startsWith('/')) {
      const textToScan = msgText.replace(/^\/escudo\s*/i, '').trim();
      const result = await analyzeMessageWithEscudo({ text: textToScan, env });
      const icon = result.verdict === 'danger' ? '🔴 PELIGRO' : result.verdict === 'warning' ? '🟡 DUDOSO' : '🟢 BAJO RIESGO';
      const flagsList = result.redFlags.slice(0, 3).map((f) => `• ${f}`).join('\n');

      await callTelegramBotApi(botToken, 'sendMessage', {
        chat_id: msg.chat.id,
        text:
          `🛡️ Escudo Chat — ${icon} (${result.riskScore}/100)\n\n` +
          `${result.headline}\n${result.summary}\n\n` +
          `Señales:\n${flagsList}\n\n` +
          `Recomendación: ${result.recommendation}`,
        reply_markup: {
          inline_keyboard: [[{ text: '🛡️ Abrir Escudo Chat completo', web_app: { url: `${url.origin}/?app=escudo` } }]],
        },
      });
      return json({ ok: true });
    }

    return json({ ok: true });
  }

  // 2B. Rutas públicas de F3nix Radio (permiten usar el Modo Auto PWA en Chrome/Safari sin initData de Telegram)
  if (method === 'GET' && path === '/api/radio/countries') {
    const info = await listRadioCountries();
    return json({ ok: true, ...info });
  }

  if (method === 'GET' && path === '/api/radio/stations') {
    const country = url.searchParams.get('country') || 'AR';
    const tag = url.searchParams.get('tag') || '';
    const q = url.searchParams.get('q') || '';
    const limit = Number(url.searchParams.get('limit') || 28);
    const res = await searchRadioStations({ country, tag, q, limit });
    return json({ ok: true, ...res });
  }

  const radioStationMatch = path.match(/^\/api\/radio\/station\/([^/]+)$/);
  if (method === 'GET' && radioStationMatch) {
    const station = await getRadioStationByUuid(decodeURIComponent(radioStationMatch[1]));
    if (!station) return json({ ok: false, error: 'Emisora no encontrada.' }, 404);
    return json({ ok: true, station });
  }

  // Autenticación obligatoria a partir de acá
  const auth = await authenticateRequest(request, env);
  if (!auth.ok) {
    return json({ ok: false, error: auth.error }, 401);
  }

  const user = await store.getOrCreateUser(auth.user);

  // ============================================================================
  // 3. BOOTSTRAP UNIFICADO (F3nix Hub + Trivia)
  // ============================================================================
  if (method === 'POST' && path === '/api/profile/bootstrap') {
    const body = await readJsonBody(request);
    if (body.customName && typeof body.customName === 'string') {
      const cleanName = safeSlice(body.customName, 24);
      if (cleanName && cleanName !== user.first_name) {
        await store.updateUser(user.telegram_id, { first_name: cleanName });
        user.first_name = cleanName;
      }
    }

    // Atribución de referido real (?startapp=ref_<telegramId>) una sola vez por usuario
    let referralReward = null;
    const rawRef = String(body.refCode || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    if (rawRef && rawRef !== user.telegram_id && !user.referred_by) {
      try {
        const referrer = await store.getUserById(rawRef);
        if (referrer && referrer.telegram_id !== user.telegram_id) {
          const updatedMe = await store.updateUser(user.telegram_id, {
            referred_by: referrer.telegram_id,
            coins: (user.coins ?? 50) + 100,
          });
          Object.assign(user, updatedMe || { referred_by: referrer.telegram_id, coins: (user.coins ?? 50) + 100 });

          const nextRefCount = Number(referrer.referral_count || 0) + 1;
          const refPatch = {
            coins: (referrer.coins ?? 50) + 150,
            referral_count: nextRefCount,
          };
          let grantedPro = false;
          if (nextRefCount >= 5 && !referrer.referral_pro_claimed) {
            const baseMs =
              referrer.pro_until && new Date(referrer.pro_until).getTime() > Date.now()
                ? new Date(referrer.pro_until).getTime()
                : Date.now();
            refPatch.pro_until = new Date(baseMs + 3 * 86400 * 1000).toISOString();
            refPatch.referral_pro_claimed = true;
            refPatch.title_badge = 'F3nix PRO';
            grantedPro = true;
          }
          await store.updateUser(referrer.telegram_id, refPatch);

          const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
          if (botToken && /^\d+$/.test(referrer.telegram_id)) {
            callTelegramBotApi(botToken, 'sendMessage', {
              chat_id: referrer.telegram_id,
              text:
                `🎉 ¡${user.first_name} se sumó a F3nix Hub con tu invitación!\n` +
                `Ganaste +150 ⚡ F3nix Coins (Invitados: ${nextRefCount}/5).` +
                (grantedPro ? '\n⭐ ¡META COMPLETADA! Activamos 3 días de F3nix PRO gratis en tu cuenta.' : ''),
            }).catch(() => {});
          }

          referralReward = {
            coins: 100,
            referrerName: referrer.first_name || 'tu amigo',
          };
        }
      } catch (err) {
        console.debug('Referral attribution notice:', err?.message || err);
      }
    }

    const todayKey = getTodayDateKey();
    const dailyCode = `DAILY_${todayKey.replace(/-/g, '')}`;
    const [dailyScore, weeklyLeague, globalRanking, labIdeas] = await Promise.all([
      store.getUserRoomScore(dailyCode, user.telegram_id),
      (body.chatInstance || auth.chatInstance)
        ? store.getGroupWeeklyLeague(body.chatInstance || auth.chatInstance)
        : Promise.resolve([]),
      store.getGlobalRanking(15),
      store.getLabVotesSummary(user.telegram_id),
    ]);

    return json({
      ok: true,
      referralReward,
      profile: formatPublicProfile(user),
      daily: {
        dateKey: todayKey,
        roomCode: dailyCode,
        alreadyPlayed: Boolean(dailyScore),
      },
      weeklyLeague,
      hub: {
        globalRanking,
        labIdeas,
        runnerSkins: Object.values(RUNNER_SKINS),
        community: {
          channelUrl: (env.COMMUNITY_CHANNEL_URL || 'https://t.me/f3nixtech').trim(),
          groupUrl: (env.COMMUNITY_GROUP_URL || 'https://t.me/Comunidad_De_Trading_y_Holding').trim(),
        },
      },
      config: {
        botUsername: env.TELEGRAM_BOT_USERNAME || '',
        appShortName: env.TELEGRAM_APP_SHORT_NAME || 'jugar',
        storage: store.isSupabase ? 'supabase' : 'memory-dev',
        geminiConfigured: Boolean((env.GEMINI_API_KEY || '').trim()),
        starsEnabled: Boolean((env.TELEGRAM_BOT_TOKEN || '').trim()),
        adsgramBlockId: (env.ADSGRAM_BLOCK_ID || env.VITE_ADSGRAM_BLOCK_ID || '').trim(),
        starsCatalog: Object.values(STARS_CATALOG),
      },
    });
  }

  // ============================================================================
  // 4. HUB: BONO DIARIO 7D, MISIONES CRUZADAS, LABORATORIO, COMUNIDAD Y SKINS
  // ============================================================================
  if (method === 'POST' && path === '/api/hub/checkin') {
    const today = getTodayDateKey();
    const yesterday = getYesterdayDateKey();
    if (user.checkin_last_date === today) {
      return json({ ok: false, error: 'Ya cobraste tu Bono Diario de hoy. ¡Volvé mañana!' }, 400);
    }
    const consecutive = user.checkin_last_date === yesterday;
    const prevDay = consecutive ? Number(user.checkin_day || 0) : 0;
    const nextDay = prevDay >= 7 ? 1 : prevDay + 1;
    const reward = CHECKIN_REWARDS[nextDay - 1] || CHECKIN_REWARDS[0];
    const nextStreak = consecutive ? Number(user.daily_streak || 0) + 1 : Math.max(1, Number(user.daily_streak || 0));

    const patch = {
      coins: (user.coins ?? 50) + reward.coins,
      xp: (user.xp || 0) + 25,
      checkin_day: nextDay,
      checkin_last_date: today,
      daily_streak: nextStreak,
      last_daily_date: today,
    };
    if (reward.powerups) {
      patch.powerup_5050 = (user.powerup_5050 || 0) + reward.powerups;
      patch.powerup_time = (user.powerup_time || 0) + reward.powerups;
    }

    const updated = await store.updateUser(user.telegram_id, patch);
    Object.assign(user, updated || patch);

    return json({
      ok: true,
      day: nextDay,
      coinsAward: reward.coins,
      extraPowerups: Boolean(reward.powerups),
      message: reward.powerups
        ? `🎉 ¡Día 7 completado! +${reward.coins} ⚡ Coins y +1 comodín 50/50 y +5s`
        : `🎁 Día ${nextDay}/7 cobrado: +${reward.coins} ⚡ F3nix Coins`,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/hub/mission/claim') {
    const profile = formatPublicProfile(user);
    if (!profile.dailyMission.triviaDone || !profile.dailyMission.runnerDone) {
      return json(
        { ok: false, error: 'Jugá 1 reto (Trivia, Búnker, BJJ o Cyber Maze) + 1 partida Arcade/Runner/Radio hoy.' },
        400
      );
    }
    if (profile.dailyMission.claimed) {
      return json({ ok: false, error: 'Ya reclamaste la misión diaria de hoy.' }, 400);
    }
    const updated = await store.updateUser(user.telegram_id, {
      coins: (user.coins ?? 50) + profile.dailyMission.reward,
      xp: (user.xp || 0) + 120,
      daily_mission_claimed: true,
      daily_mission_date: getTodayDateKey(),
    });
    Object.assign(user, updated || {});
    return json({
      ok: true,
      message: `+${profile.dailyMission.reward} F3nix Coins ⚡ y +120 XP reclamados`,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/hub/lab/vote') {
    const body = await readJsonBody(request);
    const res = await store.toggleLabVote(user.telegram_id, String(body.ideaId || ''));
    if (!res) {
      return json({ ok: false, error: 'Idea de laboratorio inválida.' }, 400);
    }
    return json({
      ok: true,
      voted: res.voted,
      labIdeas: res.ideas,
    });
  }

  if (method === 'POST' && path === '/api/hub/community/claim') {
    const body = await readJsonBody(request);
    const target = body.target === 'group' ? 'group' : 'channel';
    const field = target === 'group' ? 'claimed_community_group' : 'claimed_community_channel';
    if (user[field]) {
      return json({ ok: true, alreadyClaimed: true, profile: formatPublicProfile(user) });
    }
    const updated = await store.updateUser(user.telegram_id, {
      [field]: true,
      coins: (user.coins ?? 50) + 75,
    });
    Object.assign(user, updated || {});
    return json({
      ok: true,
      alreadyClaimed: false,
      message: '+75 F3nix Coins ⚡ por sumarte a la comunidad',
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/hub/skin') {
    const body = await readJsonBody(request);
    const skin = RUNNER_SKINS[String(body.skinId || '')];
    if (!skin) {
      return json({ ok: false, error: 'Skin no encontrada.' }, 404);
    }
    const profile = formatPublicProfile(user);
    const unlocked = new Set([...(profile.runnerUnlocked || ['cyan']), profile.runnerSkin || 'cyan', 'cyan']);
    const alreadyOwned = unlocked.has(skin.id) || skin.priceCoins === 0 || profile.isPro;

    let nextCoins = user.coins ?? 50;
    if (!alreadyOwned) {
      if (nextCoins < skin.priceCoins) {
        return json({ ok: false, error: `Necesitás ${skin.priceCoins} ⚡ F3nix Coins (o F3nix PRO).` }, 400);
      }
      nextCoins -= skin.priceCoins;
    }
    unlocked.add(skin.id);

    const updated = await store.updateUser(user.telegram_id, {
      coins: nextCoins,
      runner_skin: skin.id,
      runner_unlocked: [...unlocked],
    });
    Object.assign(user, updated || {});
    return json({
      ok: true,
      message: alreadyOwned
        ? `Skin "${skin.name}" equipada en Roof Runner`
        : `¡Skin "${skin.name}" desbloqueada y equipada!`,
      profile: formatPublicProfile(user),
    });
  }

  // ============================================================================
  // 5. TRIVIA ARENA IA (100% compatible con producción)
  // ============================================================================
  if (method === 'POST' && path === '/api/rooms') {
    const body = await readJsonBody(request);
    const topic = sanitizeTopic(body.topic);
    if (!topic || topic.length < 2) {
      return json({ ok: false, error: 'Escribí un tema válido de al menos 2 caracteres.' }, 400);
    }

    const difficulty = ['facil', 'normal', 'experto'].includes(body.difficulty) ? body.difficulty : 'normal';
    const questionCount = Number(body.questionCount) === 5 ? 5 : 10;
    const mode = body.mode === 'practice' ? 'practice' : 'group';
    const chatInstance = body.chatInstance || auth.chatInstance || null;
    const customName =
      typeof body.playerName === 'string' && body.playerName.trim()
        ? safeSlice(body.playerName, 24)
        : user.first_name;

    if (customName !== user.first_name) {
      await store.updateUser(user.telegram_id, { first_name: customName });
      user.first_name = customName;
    }

    const profile = formatPublicProfile(user);
    if (!profile.isPro && profile.dailyCreationsRemaining <= 0) {
      return json(
        {
          ok: false,
          code: 'DAILY_LIMIT_REACHED',
          error: 'Alcanzaste tus 3 trivias IA gratis de hoy. Mirá un anuncio corto o activá F3nix PRO.',
          profile,
        },
        429
      );
    }

    const topicKey = normalizeTopicKey(topic);
    let questions = null;
    let source = 'cache';

    if (!body.forceFresh && topicKey) {
      questions = await store.getCachedTopic(topicKey, difficulty, questionCount);
    }

    if (!questions) {
      try {
        const generated = await generateTriviaWithGemini({ topic, difficulty, questionCount, env });
        questions = generated.questions;
        source = generated.source;
        if (source === 'ai' && topicKey) {
          await store.saveCachedTopic(topicKey, difficulty, questionCount, topic, questions);
        }
      } catch (err) {
        console.error('Error llamando a Gemini:', err);
        return json(
          {
            ok: false,
            error: 'No pudimos generar la trivia con la IA ahora. Probá de nuevo en unos segundos.',
          },
          502
        );
      }
    }

    const roomCode = generateRoomCode(6);
    const room = await store.createRoom({
      code: roomCode,
      topic,
      difficulty,
      mode,
      questions,
      creatorId: user.telegram_id,
      creatorName: user.first_name,
      chatInstance,
      source,
    });

    if (!profile.isPro) {
      const updated = await store.updateUser(user.telegram_id, {
        daily_creations_used: (user.daily_creations_used || 0) + 1,
      });
      Object.assign(user, updated || {});
    }

    return json({
      ok: true,
      room: {
        code: room.code,
        topic: room.topic,
        difficulty: room.difficulty,
        mode: room.mode,
        source: room.source,
        creatorName: room.creator_name,
        isDaily: false,
        questions: room.questions,
      },
      leaderboard: [],
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'GET' && path === '/api/daily') {
    const todayKey = getTodayDateKey();
    const dailyCode = `DAILY_${todayKey.replace(/-/g, '')}`;
    let room = await store.getRoomByCode(dailyCode);

    if (!room) {
      const dayIndex = Math.floor(Date.now() / 86400000) % DAILY_THEMES.length;
      const dailyTopic = `${DAILY_THEMES[dayIndex]} (Reto ${todayKey})`;
      const generated = await generateTriviaWithGemini({
        topic: dailyTopic,
        difficulty: 'normal',
        questionCount: 10,
        env,
      });

      room = await store.createRoom({
        code: dailyCode,
        topic: DAILY_THEMES[dayIndex],
        difficulty: 'normal',
        mode: 'daily',
        questions: generated.questions,
        creatorId: 'system',
        creatorName: 'F3nix Hub',
        chatInstance: null,
        isDaily: true,
        dailyDate: todayKey,
        source: generated.source,
      });
    }

    const leaderboard = await store.getRoomLeaderboard(dailyCode);
    const myPreviousScore = await store.getUserRoomScore(dailyCode, user.telegram_id);

    return json({
      ok: true,
      room: {
        code: room.code,
        topic: room.topic,
        difficulty: room.difficulty,
        mode: 'daily',
        source: room.source,
        creatorName: room.creator_name,
        isDaily: true,
        dailyDate: todayKey,
        questions: room.questions,
      },
      leaderboard,
      myPreviousScore,
      profile: formatPublicProfile(user),
    });
  }

  const roomGetMatch = path.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)$/);
  if (method === 'GET' && roomGetMatch) {
    const code = roomGetMatch[1].toUpperCase();
    const room = await store.getRoomByCode(code);
    if (!room) {
      return json({ ok: false, error: 'Sala no encontrada. Verificá el código o creá una nueva.' }, 404);
    }

    const leaderboard = await store.getRoomLeaderboard(room.code);
    const myPreviousScore = await store.getUserRoomScore(room.code, user.telegram_id);

    return json({
      ok: true,
      room: {
        code: room.code,
        topic: room.topic,
        difficulty: room.difficulty,
        mode: room.mode,
        source: room.source,
        creatorName: room.creator_name,
        isDaily: Boolean(room.is_daily),
        questions: room.questions,
      },
      leaderboard,
      myPreviousScore,
      profile: formatPublicProfile(user),
    });
  }

  const scorePostMatch = path.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/score$/);
  if (method === 'POST' && scorePostMatch) {
    const code = scorePostMatch[1].toUpperCase();
    const room = await store.getRoomByCode(code);
    if (!room) {
      return json({ ok: false, error: 'Sala no encontrada.' }, 404);
    }

    const body = await readJsonBody(request);
    const playerName =
      safeSlice(
        typeof body.playerName === 'string' && body.playerName.trim() ? body.playerName : user.first_name,
        24
      ) || 'Jugador';
    const chatInstance = body.chatInstance || room.chat_instance || auth.chatInstance || null;

    const verified = verifyAndComputeScore(room.questions, body.answers, 15);
    const existing = await store.getUserRoomScore(room.code, user.telegram_id);
    const profile = formatPublicProfile(user);

    let savedScore = existing;
    let isOfficialNewRecord = false;
    let coinsEarned = 0;

    if (!existing) {
      isOfficialNewRecord = true;
      savedScore = await store.saveRoomScore({
        room_code: room.code,
        user_id: user.telegram_id,
        player_name: playerName,
        avatar_initial: safeInitial(playerName, 'J'),
        score: verified.score,
        correct_count: verified.correctCount,
        total_questions: verified.totalQuestions,
        avg_time: verified.avgTime,
        max_streak: verified.maxStreak,
        chat_instance: chatInstance,
        is_pro: profile.isPro,
        created_at: new Date().toISOString(),
      });

      const xpGain = Math.max(25, Math.round(verified.score / 40));
      coinsEarned = Math.max(15, Math.round(verified.correctCount * 8));
      const todayKey = getTodayDateKey();
      const userPatch = {
        xp: (user.xp || 0) + xpGain,
        coins: (user.coins ?? 50) + coinsEarned,
        first_name: playerName,
        daily_mission_date: todayKey,
        daily_mission_trivia: true,
      };

      if (room.is_daily) {
        const yesterdayKey = new Date(Date.now() - 27 * 60 * 60 * 1000).toISOString().slice(0, 10);
        if (user.last_daily_date !== todayKey) {
          userPatch.daily_streak = user.last_daily_date === yesterdayKey ? (user.daily_streak || 0) + 1 : 1;
          userPatch.last_daily_date = todayKey;
        }
      }

      const updated = await store.updateUser(user.telegram_id, userPatch);
      Object.assign(user, updated || userPatch);
    }

    const leaderboard = await store.getRoomLeaderboard(room.code);
    const rankIndex = leaderboard.findIndex((entry) => entry.user_id === user.telegram_id);

    return json({
      ok: true,
      verified,
      savedScore,
      coinsEarned,
      isOfficialNewRecord,
      alreadyPlayedBefore: Boolean(existing),
      userRank: rankIndex >= 0 ? rankIndex + 1 : null,
      leaderboard,
      profile: formatPublicProfile(user),
    });
  }

  // ============================================================================
  // 6. ESCUDO CHAT — DETECTOR DE ESTAFAS Y PHISHING IA
  // ============================================================================
  if (method === 'GET' && path === '/api/escudo/history') {
    const history = await store.getUserEscudoHistory(user.telegram_id, 6);
    return json({ ok: true, history, profile: formatPublicProfile(user) });
  }

  if (method === 'POST' && path === '/api/escudo/analyze') {
    const body = await readJsonBody(request);
    const text = String(body.text || '').trim();
    if (text.length < 6) {
      return json({ ok: false, error: 'Pegá un mensaje o enlace más largo para analizar.' }, 400);
    }

    const profile = formatPublicProfile(user);
    if (!profile.isPro && profile.escudoScansRemaining <= 0) {
      return json(
        {
          ok: false,
          code: 'ESCUDO_LIMIT_REACHED',
          error: 'Usaste tus 3 análisis gratis de hoy. Mirá un anuncio corto para sumar +2 o activá F3nix PRO.',
          profile,
        },
        429
      );
    }

    const result = await analyzeMessageWithEscudo({ text, env });
    await store.saveEscudoScan({
      userId: user.telegram_id,
      inputPreview: safeSlice(text.replace(/\s+/g, ' '), 110),
      verdict: result.verdict,
      riskScore: result.riskScore,
      summary: result.summary,
      redFlags: result.redFlags,
    });

    const patch = {
      xp: (user.xp || 0) + 15,
    };
    if (!profile.isPro) {
      patch.escudo_scans_used = (user.escudo_scans_used || 0) + 1;
    }
    const updated = await store.updateUser(user.telegram_id, patch);
    Object.assign(user, updated || patch);

    const history = await store.getUserEscudoHistory(user.telegram_id, 6);
    return json({
      ok: true,
      result,
      history,
      profile: formatPublicProfile(user),
    });
  }

  // ============================================================================
  // 7. QUÓRUM EXPRESS — PARTIDOS, ASADOS, CUPOS Y DIVISIÓN DE GASTOS
  // ============================================================================
  if (method === 'GET' && path === '/api/quorum/recent') {
    const events = await store.listRecentQuorumEvents(auth.chatInstance, user.telegram_id);
    return json({ ok: true, events });
  }

  if (method === 'POST' && path === '/api/quorum/events') {
    const body = await readJsonBody(request);
    const title = safeSlice(body.title, 60);
    if (!title || title.length < 3) {
      return json({ ok: false, error: 'Escribí un título para el partido o salida (mín. 3 letras).' }, 400);
    }
    const category = ['futbol', 'asado', 'salida', 'viaje'].includes(body.category) ? body.category : 'futbol';
    const maxSpots = Math.max(2, Math.min(60, Math.round(Number(body.maxSpots || 10))));
    const totalCost = Math.max(0, Math.min(100000000, Math.round(Number(body.totalCost || 0))));
    const creatorName = safeSlice(body.creatorName || user.first_name, 24) || 'Organizador';

    // Expiración real al finalizar el día calendario elegido en la zona horaria del organizador
    let expiresAt = null;
    const rawDateStr = String(body.dateStr || '').trim();
    const tzOffsetMin = Number.isFinite(Number(body.tzOffsetMin))
      ? Math.max(-720, Math.min(840, Number(body.tzOffsetMin)))
      : 180; // default UTC-3 ART
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDateStr)) {
      const [yy, mm, dd] = rawDateStr.split('-').map(Number);
      const endOfDayMs = Date.UTC(yy, mm - 1, dd, 23, 59, 59, 999) + tzOffsetMin * 60000;
      if (endOfDayMs <= Date.now()) {
        return json({ ok: false, error: 'Esa fecha ya pasó. Elegí hoy o un día próximo.' }, 400);
      }
      expiresAt = new Date(endOfDayMs).toISOString();
    } else {
      const fallbackMs = Date.now() + 36 * 3600 * 1000;
      expiresAt = new Date(fallbackMs).toISOString();
    }

    const code = 'Q' + generateRoomCode(5);
    const event = await store.createQuorumEvent({
      code,
      title,
      category,
      eventDate: safeSlice(body.eventDate || '', 40),
      location: safeSlice(body.location || '', 60),
      maxSpots,
      totalCost,
      currency: safeSlice(body.currency || '$', 4) || '$',
      paymentAlias: safeSlice(body.paymentAlias || '', 48),
      creatorId: user.telegram_id,
      creatorName,
      chatInstance: body.chatInstance || auth.chatInstance || null,
      expiresAt,
    });

    // Anotar automáticamente al creador como 1er titular confirmado
    await store.upsertQuorumMember({
      event_code: event.code,
      user_id: user.telegram_id,
      member_name: creatorName,
      avatar_initial: safeInitial(creatorName, 'J'),
      status: 'confirmed',
      has_paid: false,
      joined_at: new Date().toISOString(),
    });

    const members = await store.getQuorumMembers(event.code);
    const updatedUser = await store.updateUser(user.telegram_id, {
      xp: (user.xp || 0) + 20,
      coins: (user.coins ?? 50) + 15,
    });
    Object.assign(user, updatedUser || {});

    return json({
      ok: true,
      ...formatQuorumState(event, members),
      profile: formatPublicProfile(user),
    });
  }

  const quorumGetMatch = path.match(/^\/api\/quorum\/events\/([a-zA-Z0-9_-]+)$/);
  if (method === 'GET' && quorumGetMatch) {
    const code = quorumGetMatch[1].toUpperCase();
    const event = await store.getQuorumEvent(code);
    if (!event) {
      return json({ ok: false, error: 'Evento de Quórum no encontrado. Verificá el código.' }, 404);
    }
    if (event._expired) {
      return json(
        {
          ok: false,
          code: 'QUORUM_EXPIRED',
          error: 'Este evento ya pasó y se cerró automáticamente al terminar su fecha.',
        },
        410
      );
    }
    const members = await store.getQuorumMembers(event.code);
    return json({
      ok: true,
      ...formatQuorumState(event, members),
    });
  }

  if (method === 'DELETE' && quorumGetMatch) {
    const code = quorumGetMatch[1].toUpperCase();
    const event = await store.getQuorumEvent(code);
    if (!event || event._expired) {
      return json({ ok: true, deleted: true });
    }
    if (event.creator_id !== user.telegram_id) {
      return json({ ok: false, error: 'Solo quien creó la lista puede borrarla antes de su fecha.' }, 403);
    }
    await store.deleteQuorumEvent(code);
    return json({ ok: true, deleted: true });
  }

  const quorumRsvpMatch = path.match(/^\/api\/quorum\/events\/([a-zA-Z0-9_-]+)\/rsvp$/);
  if (method === 'POST' && quorumRsvpMatch) {
    const code = quorumRsvpMatch[1].toUpperCase();
    const event = await store.getQuorumEvent(code);
    if (!event) return json({ ok: false, error: 'Evento no encontrado.' }, 404);
    if (event._expired) {
      return json(
        {
          ok: false,
          code: 'QUORUM_EXPIRED',
          error: 'Este evento ya pasó y cerró automáticamente.',
        },
        410
      );
    }

    const body = await readJsonBody(request);
    const desired = ['confirmed', 'waitlist', 'declined'].includes(body.status) ? body.status : 'confirmed';
    const memberName = safeSlice(body.memberName || user.first_name, 24) || 'Jugador';
    const existingMembers = await store.getQuorumMembers(event.code);
    const prevSelf = existingMembers.find((m) => m.user_id === user.telegram_id);
    const confirmedOthers = existingMembers.filter(
      (m) => m.status === 'confirmed' && m.user_id !== user.telegram_id
    );

    let finalStatus = desired;
    if (desired === 'confirmed' && confirmedOthers.length >= Number(event.max_spots || 10)) {
      finalStatus = 'waitlist';
    }

    await store.upsertQuorumMember({
      event_code: event.code,
      user_id: user.telegram_id,
      member_name: memberName,
      avatar_initial: safeInitial(memberName, 'J'),
      status: finalStatus,
      has_paid: finalStatus === 'declined' ? false : Boolean(prevSelf?.has_paid),
      joined_at: prevSelf?.joined_at || new Date().toISOString(),
    });

    // Si alguien que estaba confirmado se baja, subir automáticamente al 1er suplente
    let promotedName = null;
    if (prevSelf?.status === 'confirmed' && finalStatus !== 'confirmed') {
      const nextWaitlist = existingMembers.find(
        (m) => m.status === 'waitlist' && m.user_id !== user.telegram_id
      );
      if (nextWaitlist) {
        await store.upsertQuorumMember({
          event_code: event.code,
          user_id: nextWaitlist.user_id,
          member_name: nextWaitlist.member_name,
          avatar_initial: nextWaitlist.avatar_initial,
          status: 'confirmed',
          has_paid: Boolean(nextWaitlist.has_paid),
          joined_at: nextWaitlist.joined_at,
        });
        promotedName = nextWaitlist.member_name;
      }
    }

    const updatedMembers = await store.getQuorumMembers(event.code);
    return json({
      ok: true,
      finalStatus,
      promotedName,
      ...formatQuorumState(event, updatedMembers),
    });
  }

  const quorumPaidMatch = path.match(/^\/api\/quorum\/events\/([a-zA-Z0-9_-]+)\/paid$/);
  if (method === 'POST' && quorumPaidMatch) {
    const code = quorumPaidMatch[1].toUpperCase();
    const event = await store.getQuorumEvent(code);
    if (!event || event._expired) {
      return json({ ok: false, error: 'Este evento ya cerró o no existe.' }, 410);
    }

    const body = await readJsonBody(request);
    const targetUserId = String(body.targetUserId || user.telegram_id);
    if (targetUserId !== user.telegram_id && event.creator_id !== user.telegram_id) {
      return json({ ok: false, error: 'Solo vos o el organizador pueden marcar este pago.' }, 403);
    }

    const members = await store.getQuorumMembers(event.code);
    const target = members.find((m) => m.user_id === targetUserId);
    if (!target) return json({ ok: false, error: 'Participante no encontrado.' }, 404);

    await store.upsertQuorumMember({
      event_code: event.code,
      user_id: target.user_id,
      member_name: target.member_name,
      avatar_initial: target.avatar_initial,
      status: target.status,
      has_paid: !Boolean(target.has_paid),
      joined_at: target.joined_at,
    });

    const updatedMembers = await store.getQuorumMembers(event.code);
    return json({
      ok: true,
      ...formatQuorumState(event, updatedMembers),
    });
  }

  // ============================================================================
  // 8. ROOF RUNNER — PISTA DIARIA DETERMINÍSTICA + FANTASMAS DE AMIGOS
  // ============================================================================
  if (method === 'GET' && path === '/api/runner/today') {
    const dayKey = getTodayDateKey();
    const data = await store.getRunnerRuns(dayKey, auth.chatInstance);
    const myRun = await store.getUserRunnerRun(dayKey, user.telegram_id);

    return json({
      ok: true,
      dayKey,
      leaderboard: data.leaderboard,
      ghosts: data.ghosts.filter((g) => g.userId !== user.telegram_id).slice(0, 4),
      myBestToday: myRun ? Number(myRun.distance || 0) : 0,
      skins: Object.values(RUNNER_SKINS),
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/runner/run') {
    const body = await readJsonBody(request);
    const dayKey = getTodayDateKey();
    const distance = Math.max(0, Math.min(25000, Math.round(Number(body.distance || 0))));
    const coinsCollected = Math.max(0, Math.min(120, Math.round(Number(body.coinsCollected || 0))));
    const playerName = safeSlice(body.playerName || user.first_name, 24) || 'Runner';

    // Compactar y validar eventos fantasma: [[ms, 'J'|'S'], ...] máx 160 eventos (<2KB)
    const rawEvents = Array.isArray(body.ghostEvents) ? body.ghostEvents : [];
    const cleanEvents = [];
    let lastMs = -1;
    for (let i = 0; i < Math.min(rawEvents.length, 160); i++) {
      const ev = rawEvents[i];
      if (!Array.isArray(ev) || ev.length < 2) continue;
      const ms = Math.max(0, Math.min(300000, Math.round(Number(ev[0] || 0))));
      const act = ev[1] === 'S' ? 'S' : 'J';
      if (ms >= lastMs) {
        cleanEvents.push([ms, act]);
        lastMs = ms;
      }
    }

    const prevRun = await store.getUserRunnerRun(dayKey, user.telegram_id);
    const isNewDailyBest = !prevRun || distance > Number(prevRun.distance || 0);
    const profile = formatPublicProfile(user);

    if (isNewDailyBest && distance >= 20) {
      await store.saveRunnerRun({
        day_key: dayKey,
        user_id: user.telegram_id,
        player_name: playerName,
        avatar_initial: safeInitial(playerName, 'R'),
        skin: profile.runnerSkin || 'cyan',
        distance,
        coins_collected: coinsCollected,
        ghost_events: cleanEvents,
        chat_instance: body.chatInstance || auth.chatInstance || null,
        is_pro: profile.isPro,
        created_at: new Date().toISOString(),
      });
    }

    const coinsAward = Math.min(80, Math.max(5, Math.round(distance / 25) + coinsCollected));
    const xpAward = Math.min(120, Math.max(10, Math.round(distance / 15)));
    const newAllTimeBest = Math.max(user.runner_best_distance || 0, distance);

    const updated = await store.updateUser(user.telegram_id, {
      coins: (user.coins ?? 50) + coinsAward,
      xp: (user.xp || 0) + xpAward,
      runner_best_distance: newAllTimeBest,
      daily_mission_date: dayKey,
      daily_mission_runner: true,
    });
    Object.assign(user, updated || {});

    const todayData = await store.getRunnerRuns(dayKey, auth.chatInstance);
    const rank = todayData.leaderboard.findIndex((r) => r.userId === user.telegram_id) + 1;

    return json({
      ok: true,
      distance,
      isNewDailyBest,
      coinsAward,
      xpAward,
      rank: rank > 0 ? rank : null,
      leaderboard: todayData.leaderboard,
      ghosts: todayData.ghosts.filter((g) => g.userId !== user.telegram_id).slice(0, 4),
      profile: formatPublicProfile(user),
    });
  }

  // ============================================================================
  // 8B. JUEGOS DE NOTICIAS REALES: ¿REAL O CHAMUYO?, AL MANDO Y EDICIÓN AYER
  // ============================================================================
  if (method === 'GET' && path === '/api/news/chamuyo/today') {
    const dateKey = getTodayDateKey();
    const editionKey = `CHAMUYO_${dateKey}`;
    let edition = await store.getNewsEdition(editionKey);

    if (!edition) {
      const generated = await generateChamuyoEdition({ dateKey, env });
      edition = await store.saveNewsEdition({
        editionKey,
        gameType: 'chamuyo',
        title: generated.title,
        payload: { cards: generated.cards },
        source: generated.source,
      });
    }

    const cards = edition.payload?.cards || [];
    const [myPlay, stats] = await Promise.all([
      store.getUserChamuyoPlay(editionKey, user.telegram_id),
      store.getChamuyoStats(editionKey, auth.chatInstance, cards),
    ]);

    return json({
      ok: true,
      editionKey,
      dateKey,
      source: edition.source,
      cards,
      myPlay,
      stats,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/news/chamuyo/submit') {
    const body = await readJsonBody(request);
    const dateKey = getTodayDateKey();
    const editionKey = `CHAMUYO_${dateKey}`;
    const edition = await store.getNewsEdition(editionKey);
    if (!edition) {
      return json({ ok: false, error: 'Edición diaria no encontrada. Recargá el juego.' }, 404);
    }

    const cards = edition.payload?.cards || [];
    const submitted = Array.isArray(body.answers) ? body.answers : [];
    let score = 0;
    let correctCount = 0;
    const verifiedAnswers = [];

    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      const sub = submitted[i] || {};
      const guessedReal = typeof sub.guessedReal === 'boolean' ? sub.guessedReal : null;
      const rem = Math.max(0, Math.min(10, Number(sub.timeRemaining || 0)));
      const correct = guessedReal !== null && guessedReal === Boolean(c.isReal);
      if (correct) {
        correctCount += 1;
        score += Math.round(500 + 500 * (rem / 10));
      }
      verifiedAnswers.push({ index: i, guessedReal, correct });
    }

    const playerName = safeSlice(body.playerName || user.first_name, 24) || 'Lector';
    const profile = formatPublicProfile(user);
    const existing = await store.getUserChamuyoPlay(editionKey, user.telegram_id);
    let coinsAward = 0;

    if (!existing) {
      await store.saveChamuyoPlay({
        edition_key: editionKey,
        user_id: user.telegram_id,
        player_name: playerName,
        avatar_initial: safeInitial(playerName, 'L'),
        score,
        correct_count: correctCount,
        total_cards: cards.length,
        answers: verifiedAnswers,
        chat_instance: body.chatInstance || auth.chatInstance || null,
        is_pro: profile.isPro,
        created_at: new Date().toISOString(),
      });

      coinsAward = Math.max(15, correctCount * 10);
      const updated = await store.updateUser(user.telegram_id, {
        coins: (user.coins ?? 50) + coinsAward,
        xp: (user.xp || 0) + Math.max(25, Math.round(score / 45)),
        daily_mission_date: dateKey,
        daily_mission_trivia: true,
      });
      Object.assign(user, updated || {});
    }

    const stats = await store.getChamuyoStats(editionKey, body.chatInstance || auth.chatInstance, cards);
    return json({
      ok: true,
      verified: { score, correctCount, totalCards: cards.length, answers: verifiedAnswers },
      coinsAward,
      alreadyPlayedBefore: Boolean(existing),
      stats,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'GET' && path === '/api/news/mando/week') {
    const weekKey = getIsoWeekKey();
    const editionKey = `MANDO_${weekKey}`;
    let edition = await store.getNewsEdition(editionKey);

    if (!edition) {
      const generated = await generateMandoEdition({ weekKey, env });
      edition = await store.saveNewsEdition({
        editionKey,
        gameType: 'mando',
        title: generated.themeTitle,
        payload: generated,
        source: generated.source,
      });
    }

    const [myRun, leaderboard] = await Promise.all([
      store.getUserMandoRun(editionKey, user.telegram_id),
      store.getMandoLeaderboard(editionKey),
    ]);

    return json({
      ok: true,
      editionKey,
      weekKey,
      source: edition.source,
      edition: edition.payload,
      myRun,
      leaderboard,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/news/mando/submit') {
    const body = await readJsonBody(request);
    const weekKey = getIsoWeekKey();
    const editionKey = `MANDO_${weekKey}`;
    const edition = await store.getNewsEdition(editionKey);
    if (!edition) return json({ ok: false, error: 'Edición semanal no encontrada.' }, 404);

    const cards = edition.payload?.cards || [];
    const choices = Array.isArray(body.choices) ? body.choices : [];
    const stats = { econ: 50, mood: 50, tech: 50, pop: 50 };
    let survived = 0;
    let fallenStat = null;

    for (let i = 0; i < Math.min(cards.length, choices.length); i++) {
      const card = cards[i];
      const dir = choices[i] === 'right' ? 'right' : 'left';
      const eff = dir === 'right' ? card.rightEffects : card.leftEffects;
      stats.econ = Math.max(0, Math.min(100, stats.econ + Number(eff?.econ || 0)));
      stats.mood = Math.max(0, Math.min(100, stats.mood + Number(eff?.mood || 0)));
      stats.tech = Math.max(0, Math.min(100, stats.tech + Number(eff?.tech || 0)));
      stats.pop = Math.max(0, Math.min(100, stats.pop + Number(eff?.pop || 0)));
      survived = i + 1;

      if (stats.econ <= 0) { fallenStat = 'econ'; break; }
      if (stats.mood <= 0) { fallenStat = 'mood'; break; }
      if (stats.tech <= 0) { fallenStat = 'tech'; break; }
      if (stats.pop <= 0) { fallenStat = 'pop'; break; }
    }

    const playerName = safeSlice(body.playerName || user.first_name, 24) || 'Mandatario';
    const avg = Math.round((stats.econ + stats.mood + stats.tech + stats.pop) / 4);
    const grade = fallenStat
      ? 'CAOS'
      : avg >= 62
        ? 'S'
        : avg >= 52
          ? 'A'
          : avg >= 42
            ? 'B'
            : 'C';

    // Generar portada de diario personalizada con su nombre real de Telegram
    let headline = '';
    if (fallenStat === 'econ') {
      headline = `${playerName} vació las arcas en el turno ${survived}, pero la fiesta fue inolvidable`;
    } else if (fallenStat === 'mood') {
      headline = `Cacerolazo histórico: ${playerName} agotó la paciencia social en ${survived} decisiones`;
    } else if (fallenStat === 'tech') {
      headline = `${playerName} dejó al país sin Wi-Fi ni servidores en pleno turno ${survived}`;
    } else if (fallenStat === 'pop') {
      headline = `Caída récord en encuestas: ${playerName} gobernó ${survived} cartas contra la corriente`;
    } else {
      const bestKey = Object.entries(stats).sort((a, b) => b[1] - a[1])[0][0];
      const worstKey = Object.entries(stats).sort((a, b) => a[1] - b[1])[0][0];
      const winMap = {
        econ: 'logró ordenar la economía',
        mood: 'conquistó el buen humor de la calle',
        tech: 'lideró la revolución tecnológica',
        pop: 'rompió récords de popularidad',
      };
      const weakMap = {
        econ: 'pero dejó la billetera temblando',
        mood: 'pero hizo refunfuñar a medio país',
        tech: 'pero dejó a varios barrios sin internet',
        pop: 'pero dividió a las redes sociales',
      };
      headline =
        bestKey === worstKey
          ? `Gestión legendaria: ${playerName} superó las 6 crisis con equilibrio perfecto`
          : `${playerName} ${winMap[bestKey]}, ${weakMap[worstKey]}`;
    }

    const existing = await store.getUserMandoRun(editionKey, user.telegram_id);
    await store.saveMandoRun({
      edition_key: editionKey,
      user_id: user.telegram_id,
      player_name: playerName,
      avatar_initial: safeInitial(playerName, 'M'),
      survived_cards: fallenStat ? survived - 1 : survived,
      grade,
      final_stats: stats,
      newspaper_headline: headline,
      chat_instance: body.chatInstance || auth.chatInstance || null,
      created_at: new Date().toISOString(),
    });

    let coinsAward = 0;
    if (!existing) {
      coinsAward = fallenStat ? 20 : 65;
      const updated = await store.updateUser(user.telegram_id, {
        coins: (user.coins ?? 50) + coinsAward,
        xp: (user.xp || 0) + (fallenStat ? 30 : 85),
        daily_mission_date: getTodayDateKey(),
        daily_mission_runner: true,
      });
      Object.assign(user, updated || {});
    }

    const leaderboard = await store.getMandoLeaderboard(editionKey);
    return json({
      ok: true,
      survived: fallenStat ? survived - 1 : survived,
      totalCards: cards.length,
      fallenStat,
      grade,
      finalStats: stats,
      headline,
      coinsAward,
      leaderboard,
      profile: formatPublicProfile(user),
    });
  }

  // Edición Ayer — 7 preguntas rápidas de actualidad con etiquetas de sección (reutiliza motor Trivia)
  if (method === 'GET' && path === '/api/news/ayer') {
    const dateKey = getTodayDateKey();
    const roomCode = `AYER_${dateKey.replace(/-/g, '')}`;
    let room = await store.getRoomByCode(roomCode);

    if (!room) {
      const generated = await generateEdicionAyerQuestions({ dateKey, env });
      room = await store.createRoom({
        code: roomCode,
        topic: `Edición Ayer (${dateKey})`,
        difficulty: 'normal',
        mode: 'ayer',
        questions: generated.questions,
        creatorId: 'system',
        creatorName: 'Redacción F3nix',
        chatInstance: null,
        isDaily: true,
        dailyDate: dateKey,
        source: generated.source,
      });
    }

    const leaderboard = await store.getRoomLeaderboard(roomCode);
    const myPreviousScore = await store.getUserRoomScore(roomCode, user.telegram_id);

    return json({
      ok: true,
      room: {
        code: room.code,
        topic: room.topic,
        difficulty: 'normal',
        mode: 'ayer',
        source: room.source,
        creatorName: room.creator_name,
        isDaily: true,
        dailyDate: dateKey,
        questions: room.questions,
      },
      leaderboard,
      myPreviousScore,
      profile: formatPublicProfile(user),
    });
  }

  // ============================================================================
  // 8C. BÚNKER IA — CENTRO DE INTELIGENCIA DIARIO (HOY, SIN HUMO, ARENA Y MURO)
  // ============================================================================
  if (method === 'GET' && path === '/api/bunker/today') {
    const dateKey = getTodayDateKey();
    const editionKey = `BUNKER_${dateKey}`;
    let edition = await store.getNewsEdition(editionKey);

    if (!edition) {
      const generated = await generateBunkerDailyBrief({ dateKey, env });
      edition = await store.saveNewsEdition({
        editionKey,
        gameType: 'bunker',
        title: `Búnker IA · ${dateKey}`,
        payload: generated,
        source: generated.source,
      });
    }

    const [reportsWall, hunterBoard] = await Promise.all([
      store.getBunkerReportsWall(),
      store.getBunkerLeaderboard(editionKey, 'hunter'),
    ]);

    return json({
      ok: true,
      editionKey,
      dateKey,
      source: edition.source,
      data: edition.payload,
      reportsWall,
      hunterBoard,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/bunker/clickbait') {
    const body = await readJsonBody(request);
    const text = String(body.text || '').trim();
    if (text.length < 8) {
      return json({ ok: false, error: 'Pegá un titular o texto un poco más largo.' }, 400);
    }

    const profile = formatPublicProfile(user);
    if (!profile.isPro && profile.escudoScansRemaining <= 0) {
      return json(
        {
          ok: false,
          code: 'ESCUDO_LIMIT_REACHED',
          error: 'Usaste tus análisis IA gratis de hoy. Mirá un anuncio corto (+2) o activá F3nix PRO.',
          profile,
        },
        429
      );
    }

    const result = await analyzeClickbaitSinHumo({ text, env });
    const patch = { xp: (user.xp || 0) + 15 };
    if (!profile.isPro) {
      patch.escudo_scans_used = (user.escudo_scans_used || 0) + 1;
    }
    const updated = await store.updateUser(user.telegram_id, patch);
    Object.assign(user, updated || patch);

    return json({
      ok: true,
      result,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/bunker/report') {
    const body = await readJsonBody(request);
    const target = safeSlice(body.target, 90);
    const description = safeSlice(body.description, 180);
    const category = ['phishing', 'whatsapp', 'banco', 'correo', 'otro'].includes(body.category)
      ? body.category
      : 'phishing';

    if (target.length < 4 || description.length < 8) {
      return json({ ok: false, error: 'Indicá el enlace/número y una breve descripción de la estafa.' }, 400);
    }

    const patternKey = normalizeScamPattern(target);
    const reporterName = safeSlice(body.reporterName || user.first_name, 24) || 'Agente';
    const res = await store.addBunkerReport({
      patternKey,
      displayTarget: target,
      category,
      description,
      reporterId: user.telegram_id,
      reporterName,
    });

    let coinsAward = 0;
    if (!res.duplicated) {
      coinsAward = 25;
      const updated = await store.updateUser(user.telegram_id, {
        coins: (user.coins ?? 50) + coinsAward,
        xp: (user.xp || 0) + 30,
      });
      Object.assign(user, updated || {});
    }

    return json({
      ok: true,
      duplicated: res.duplicated,
      coinsAward,
      reportsWall: res.wall,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/bunker/score') {
    const body = await readJsonBody(request);
    const minigame = ['hunter', 'wordle', 'timeline', 'scam_quiz'].includes(body.minigame)
      ? body.minigame
      : 'hunter';
    const dateKey = getTodayDateKey();
    const editionKey = `BUNKER_${dateKey}`;
    const score = Math.max(0, Math.min(10000, Math.round(Number(body.score || 0))));
    const detail = safeSlice(body.detail || '', 60);
    const playerName = safeSlice(body.playerName || user.first_name, 24) || 'Agente';
    const profile = formatPublicProfile(user);

    const saved = await store.saveBunkerScore({
      edition_key: editionKey,
      minigame,
      user_id: user.telegram_id,
      player_name: playerName,
      avatar_initial: safeInitial(playerName, 'A'),
      score,
      detail,
      chat_instance: body.chatInstance || auth.chatInstance || null,
      is_pro: profile.isPro,
      created_at: new Date().toISOString(),
    });

    let coinsAward = 0;
    if (saved.isNew && score > 0) {
      coinsAward = Math.max(20, Math.min(80, Math.round(score / 60)));
      const updated = await store.updateUser(user.telegram_id, {
        coins: (user.coins ?? 50) + coinsAward,
        xp: (user.xp || 0) + Math.max(25, Math.round(score / 40)),
        daily_mission_date: dateKey,
        daily_mission_trivia: true,
      });
      Object.assign(user, updated || {});
    }

    const leaderboard = await store.getBunkerLeaderboard(editionKey, minigame);
    return json({
      ok: true,
      coinsAward,
      leaderboard,
      profile: formatPublicProfile(user),
    });
  }

  // ============================================================================
  // 8D. F3NIX RADIO — FAVORITAS SINCRONIZADAS Y BONO DE ESCUCHA
  // ============================================================================
  if (method === 'GET' && path === '/api/radio/favorites') {
    const favorites = await store.getRadioFavorites(user.telegram_id);
    return json({
      ok: true,
      favorites,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/radio/favorites/toggle') {
    const body = await readJsonBody(request);
    const station = body.station || {};
    if (!station.uuid || !station.streamUrl || !/^https:\/\//i.test(String(station.streamUrl))) {
      return json({ ok: false, error: 'Emisora inválida.' }, 400);
    }

    const profile = formatPublicProfile(user);
    const maxAllowed = profile.isPro ? 999 : profile.radioFavLimit;
    const res = await store.toggleRadioFavorite(user.telegram_id, station, maxAllowed);

    if (res.limitReached) {
      return json(
        {
          ok: false,
          code: 'RADIO_FAV_LIMIT',
          error: `Alcanzaste tu límite de ${maxAllowed} favoritas. Mirá 1 anuncio (+5 espacios) o activá F3nix PRO.`,
          favorites: res.favorites,
          profile,
        },
        429
      );
    }

    return json({
      ok: true,
      added: res.added,
      favorites: res.favorites,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/radio/listen-bonus') {
    const todayKey = getTodayDateKey();
    if (user.radio_bonus_date === todayKey) {
      return json({
        ok: true,
        alreadyClaimed: true,
        coinsAward: 0,
        profile: formatPublicProfile(user),
      });
    }

    const coinsAward = 40;
    const updated = await store.updateUser(user.telegram_id, {
      coins: (user.coins ?? 50) + coinsAward,
      xp: (user.xp || 0) + 35,
      radio_bonus_date: todayKey,
      daily_mission_date: todayKey,
      daily_mission_runner: true,
    });
    Object.assign(user, updated || {});

    return json({
      ok: true,
      alreadyClaimed: false,
      coinsAward,
      message: '+40 ⚡ F3nix Coins y +35 XP por escuchar F3nix Radio hoy',
      profile: formatPublicProfile(user),
    });
  }

  // ============================================================================
  // 8E. TURBO RUSH 84 — AUTOPISTA NEO-ARCADE & GARAJE
  // ============================================================================
  if (method === 'GET' && path === '/api/turbo/today') {
    const dayKey = getTodayDateKey();
    const chatInstance = url.searchParams.get('chatInstance') || auth.chatInstance || null;
    const [leaderboard, groupLeaderboard] = await Promise.all([
      store.getTurboLeaderboard(dayKey, 15),
      chatInstance ? store.getTurboLeaderboard(dayKey, 15, chatInstance) : Promise.resolve([]),
    ]);
    const myBest = leaderboard.find((r) => r.user_id === user.telegram_id) || null;
    return json({
      ok: true,
      dayKey,
      leaderboard,
      groupLeaderboard,
      hasGroup: Boolean(chatInstance),
      myBest,
      cars: Object.values(TURBO_CARS),
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/turbo/run') {
    const body = await readJsonBody(request);
    const dayKey = getTodayDateKey();
    const score = Math.max(0, Math.min(250000, Math.round(Number(body.score || 0))));
    const distance = Math.max(0, Math.min(50000, Math.round(Number(body.distance || 0))));
    const nearMisses = Math.max(0, Math.min(500, Math.round(Number(body.nearMisses || 0))));
    const carId = TURBO_CARS[body.carId] ? body.carId : (user.turbo_car || 'gt84');
    const playerName = safeSlice(body.playerName || user.first_name, 24) || 'Piloto';
    const profile = formatPublicProfile(user);

    const saved = await store.saveTurboRun({
      day_key: dayKey,
      user_id: user.telegram_id,
      player_name: playerName,
      avatar_initial: safeInitial(playerName, 'P'),
      score,
      distance,
      near_misses: nearMisses,
      car_id: carId,
      chat_instance: body.chatInstance || auth.chatInstance || null,
      is_pro: profile.isPro,
      created_at: new Date().toISOString(),
    });

    const coinsAward = score > 0 ? Math.max(12, Math.min(85, Math.round(score / 180) + nearMisses * 2)) : 0;
    const xpAward = Math.max(15, Math.min(180, Math.round(score / 120)));
    const updated = await store.updateUser(user.telegram_id, {
      coins: (user.coins ?? 50) + coinsAward,
      xp: (user.xp || 0) + xpAward,
      first_name: playerName,
      daily_mission_date: dayKey,
      daily_mission_runner: true,
    });
    Object.assign(user, updated || {});

    const chatInstance = body.chatInstance || auth.chatInstance || null;
    const [leaderboard, groupLeaderboard] = await Promise.all([
      store.getTurboLeaderboard(dayKey, 15),
      chatInstance ? store.getTurboLeaderboard(dayKey, 15, chatInstance) : Promise.resolve([]),
    ]);
    return json({
      ok: true,
      isRecord: saved.isRecord,
      coinsAward,
      leaderboard,
      groupLeaderboard,
      hasGroup: Boolean(chatInstance),
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/turbo/car') {
    const body = await readJsonBody(request);
    const car = TURBO_CARS[body.carId];
    if (!car) return json({ ok: false, error: 'Auto no encontrado.' }, 404);
    const profile = formatPublicProfile(user);
    const unlocked = new Set(profile.turboUnlocked || ['gt84']);
    const alreadyOwned = unlocked.has(car.id) || car.priceCoins === 0 || (profile.isPro && car.proFree);

    let nextCoins = user.coins ?? 50;
    if (!alreadyOwned) {
      if (nextCoins < car.priceCoins) {
        return json({ ok: false, error: `Necesitás ${car.priceCoins} ⚡ F3nix Coins (o F3nix PRO).` }, 400);
      }
      nextCoins -= car.priceCoins;
    }
    unlocked.add(car.id);

    const updated = await store.updateUser(user.telegram_id, {
      coins: nextCoins,
      turbo_car: car.id,
      turbo_unlocked: [...unlocked],
    });
    Object.assign(user, updated || {});

    return json({
      ok: true,
      message: alreadyOwned ? `${car.name} equipado` : `¡${car.name} desbloqueado y equipado!`,
      profile: formatPublicProfile(user),
    });
  }

  // ============================================================================
  // 8F. APEX GP 90 — CIRCUITO DIARIO, DRIFT & FANTASMAS
  // ============================================================================
  if (method === 'GET' && path === '/api/apex/today') {
    const dayKey = getTodayDateKey();
    const chatInstance = url.searchParams.get('chatInstance') || auth.chatInstance || null;
    const [leaderboard, groupLeaderboardRaw] = await Promise.all([
      store.getApexLeaderboard(dayKey, 15),
      chatInstance ? store.getApexLeaderboard(dayKey, 15, chatInstance) : Promise.resolve([]),
    ]);
    const myBest = leaderboard.find((r) => r.user_id === user.telegram_id) || null;
    const ghosts = leaderboard
      .filter((r) => Array.isArray(r.ghost_frames) && r.ghost_frames.length >= 6)
      .slice(0, 3)
      .map((r) => ({
        userId: r.user_id,
        name: r.player_name,
        carId: r.car_id,
        bestTimeMs: r.best_time_ms,
        frames: r.ghost_frames,
      }));

    return json({
      ok: true,
      dayKey,
      leaderboard: leaderboard.map(({ ghost_frames, ...rest }) => rest),
      groupLeaderboard: groupLeaderboardRaw.map(({ ghost_frames, ...rest }) => rest),
      hasGroup: Boolean(chatInstance),
      ghosts,
      myBest: myBest ? { bestTimeMs: myBest.best_time_ms, bestLapMs: myBest.best_lap_ms } : null,
      cars: Object.values(APEX_CARS),
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/apex/run') {
    const body = await readJsonBody(request);
    const dayKey = getTodayDateKey();
    const bestTimeMs = Math.max(12000, Math.min(600000, Math.round(Number(body.totalTimeMs || 0))));
    const bestLapMs = Math.max(4000, Math.min(bestTimeMs, Math.round(Number(body.bestLapMs || bestTimeMs / 3))));
    const carId = APEX_CARS[body.carId] ? body.carId : (user.apex_car || 'red90');
    const playerName = safeSlice(body.playerName || user.first_name, 24) || 'Piloto';
    const profile = formatPublicProfile(user);

    const rawFrames = Array.isArray(body.ghostFrames) ? body.ghostFrames.slice(0, 220) : [];
    const ghostFrames = rawFrames
      .filter((f) => Array.isArray(f) && f.length >= 4)
      .map((f) => [
        Math.max(0, Math.round(Number(f[0]) || 0)),
        Math.round((Number(f[1]) || 0) * 10) / 10,
        Math.round((Number(f[2]) || 0) * 10) / 10,
        Math.round((Number(f[3]) || 0) * 100) / 100,
      ]);

    const saved = await store.saveApexRun({
      day_key: dayKey,
      user_id: user.telegram_id,
      player_name: playerName,
      avatar_initial: safeInitial(playerName, 'P'),
      best_time_ms: bestTimeMs,
      best_lap_ms: bestLapMs,
      car_id: carId,
      ghost_frames: ghostFrames,
      chat_instance: body.chatInstance || auth.chatInstance || null,
      is_pro: profile.isPro,
      created_at: new Date().toISOString(),
    });

    const coinsAward = saved.isRecord ? 55 : 25;
    const xpAward = saved.isRecord ? 75 : 35;
    const updated = await store.updateUser(user.telegram_id, {
      coins: (user.coins ?? 50) + coinsAward,
      xp: (user.xp || 0) + xpAward,
      first_name: playerName,
      daily_mission_date: dayKey,
      daily_mission_runner: true,
    });
    Object.assign(user, updated || {});

    const chatInstance = body.chatInstance || auth.chatInstance || null;
    const [fullBoard, groupBoardRaw] = await Promise.all([
      store.getApexLeaderboard(dayKey, 15),
      chatInstance ? store.getApexLeaderboard(dayKey, 15, chatInstance) : Promise.resolve([]),
    ]);
    const ghosts = fullBoard
      .filter((r) => Array.isArray(r.ghost_frames) && r.ghost_frames.length >= 6)
      .slice(0, 3)
      .map((r) => ({
        userId: r.user_id,
        name: r.player_name,
        carId: r.car_id,
        bestTimeMs: r.best_time_ms,
        frames: r.ghost_frames,
      }));

    return json({
      ok: true,
      isRecord: saved.isRecord,
      coinsAward,
      leaderboard: fullBoard.map(({ ghost_frames, ...rest }) => rest),
      groupLeaderboard: groupBoardRaw.map(({ ghost_frames, ...rest }) => rest),
      hasGroup: Boolean(chatInstance),
      ghosts,
      profile: formatPublicProfile(user),
    });
  }

  if (method === 'POST' && path === '/api/apex/car') {
    const body = await readJsonBody(request);
    const car = APEX_CARS[body.carId];
    if (!car) return json({ ok: false, error: 'Escudería no encontrada.' }, 404);
    const profile = formatPublicProfile(user);
    const unlocked = new Set(profile.apexUnlocked || ['red90']);
    const alreadyOwned = unlocked.has(car.id) || car.priceCoins === 0 || (profile.isPro && car.proFree);

    let nextCoins = user.coins ?? 50;
    if (!alreadyOwned) {
      if (nextCoins < car.priceCoins) {
        return json({ ok: false, error: `Necesitás ${car.priceCoins} ⚡ F3nix Coins (o F3nix PRO).` }, 400);
      }
      nextCoins -= car.priceCoins;
    }
    unlocked.add(car.id);

    const updated = await store.updateUser(user.telegram_id, {
      coins: nextCoins,
      apex_car: car.id,
      apex_unlocked: [...unlocked],
    });
    Object.assign(user, updated || {});

    return json({
      ok: true,
      message: alreadyOwned ? `${car.name} equipada` : `¡${car.name} desbloqueada y equipada!`,
      profile: formatPublicProfile(user),
    });
  }

  // ============================================================================
  // 8G. CLÁSICOS ARCADE, 2.5D, TATAMI Y PACK 4 HITS (11 JUEGOS UNIFICADOS)
  // ============================================================================
  const ARCADE_META = {
    phoenix: { dict: PHOENIX_SHIPS, ownedKey: 'phoenixUnlocked', def: 'mk88', colSkin: 'phoenix_ship', colUnl: 'phoenix_unlocked', mission: 'daily_mission_runner' },
    maze: { dict: MAZE_SKINS, ownedKey: 'mazeUnlocked', def: 'cyber', colSkin: 'maze_skin', colUnl: 'maze_unlocked', mission: 'daily_mission_trivia' },
    bjj: { dict: BJJ_GIS, ownedKey: 'bjjUnlocked', def: 'classic_white', colSkin: 'bjj_gi', colUnl: 'bjj_unlocked', mission: 'daily_mission_trivia' },
    brawl: { dict: BJJ_GIS, ownedKey: 'bjjUnlocked', def: 'classic_white', colSkin: 'bjj_gi', colUnl: 'bjj_unlocked', mission: 'daily_mission_trivia' },
    outrun: { dict: OUTRUN_CARS, ownedKey: 'outrunUnlocked', def: 'testa86', colSkin: 'outrun_car', colUnl: 'outrun_unlocked', mission: 'daily_mission_runner' },
    freedom: { dict: FREEDOM_HEROES, ownedKey: 'freedomUnlocked', def: 'lion', colSkin: 'freedom_hero', colUnl: 'freedom_unlocked', mission: 'daily_mission_runner' },
    snake: { dict: SNAKE_SKINS, ownedKey: 'snakeUnlocked', def: 'emerald_cyber', colSkin: 'snake_skin', colUnl: 'snake_unlocked', mission: 'daily_mission_runner' },
    blast: { dict: BLAST_SKINS, ownedKey: 'blastUnlocked', def: 'crystal', colSkin: 'blast_skin', colUnl: 'blast_unlocked', mission: 'daily_mission_trivia' },
    survivor: { dict: SURVIVOR_SKINS, ownedKey: 'survivorUnlocked', def: 'vanguard', colSkin: 'survivor_skin', colUnl: 'survivor_unlocked', mission: 'daily_mission_runner' },
    merge: { dict: MERGE_SKINS, ownedKey: 'mergeUnlocked', def: 'cosmos', colSkin: 'merge_skin', colUnl: 'merge_unlocked', mission: 'daily_mission_trivia' },
    empire: { dict: EMPIRE_SKINS, ownedKey: 'empireUnlocked', def: 'cyber_cafe', colSkin: 'empire_skin', colUnl: 'empire_unlocked', mission: 'daily_mission_runner' },
  };

  if (method === 'POST' && path === '/api/arcade/empire/state') {
    const body = await readJsonBody(request);
    const raw = body?.state && typeof body.state === 'object' ? body.state : {};
    const safeState = {
      cash: Math.max(0, Math.min(999999999, Math.round(Number(raw.cash || 0)))),
      totalEarned: Math.max(0, Math.min(999999999, Math.round(Number(raw.totalEarned || 0)))),
      shopLevel: Math.max(1, Math.min(99, Math.round(Number(raw.shopLevel || 1)))),
      robots: Math.max(0, Math.min(6, Math.round(Number(raw.robots || 0)))),
      stations: Math.max(1, Math.min(4, Math.round(Number(raw.stations || 1)))),
      speedLvl: Math.max(1, Math.min(10, Math.round(Number(raw.speedLvl || 1)))),
      capacityLvl: Math.max(1, Math.min(10, Math.round(Number(raw.capacityLvl || 1)))),
      priceLvl: Math.max(1, Math.min(10, Math.round(Number(raw.priceLvl || 1)))),
      served: Math.max(0, Math.min(9999999, Math.round(Number(raw.served || 0)))),
      lastSavedAt: Date.now(),
    };
    const updated = await store.updateUser(user.telegram_id, { empire_state: safeState });
    Object.assign(user, updated || {});
    return json({ ok: true, empireState: safeState, profile: formatPublicProfile(user) });
  }

  const arcadeTodayMatch = path.match(/^\/api\/arcade\/(phoenix|maze|bjj|outrun|brawl|freedom|snake|blast|survivor|merge|empire)\/today$/);
  if (method === 'GET' && arcadeTodayMatch) {
    const gameId = arcadeTodayMatch[1];
    const meta = ARCADE_META[gameId];
    const dayKey = getTodayDateKey();
    const chatInstance = url.searchParams.get('chatInstance') || auth.chatInstance || null;
    const [leaderboard, groupLeaderboard] = await Promise.all([
      store.getArcadeLeaderboard(dayKey, gameId, 15),
      chatInstance ? store.getArcadeLeaderboard(dayKey, gameId, 15, chatInstance) : Promise.resolve([]),
    ]);
    const myBest = leaderboard.find((r) => r.user_id === user.telegram_id) || null;
    return json({
      ok: true,
      gameId,
      dayKey,
      leaderboard,
      groupLeaderboard,
      hasGroup: Boolean(chatInstance),
      myBest,
      catalog: Object.values(meta.dict),
      profile: formatPublicProfile(user),
    });
  }

  const arcadeRunMatch = path.match(/^\/api\/arcade\/(phoenix|maze|bjj|outrun|brawl|freedom|snake|blast|survivor|merge|empire)\/run$/);
  if (method === 'POST' && arcadeRunMatch) {
    const gameId = arcadeRunMatch[1];
    const meta = ARCADE_META[gameId];
    const body = await readJsonBody(request);
    const dayKey = getTodayDateKey();
    const score = Math.max(0, Math.min(5000000, Math.round(Number(body.score || 0))));
    const waveOrLevel = Math.max(1, Math.min(9999, Math.round(Number(body.waveOrLevel || 1))));
    const detail = safeSlice(body.detail || '', 48);
    const skinId = safeSlice(body.skinId || '', 24);
    const playerName = safeSlice(body.playerName || user.first_name, 24) || 'Jugador';
    const profile = formatPublicProfile(user);

    const saved = await store.saveArcadeScore({
      day_key: dayKey,
      game_id: gameId,
      user_id: user.telegram_id,
      player_name: playerName,
      avatar_initial: safeInitial(playerName, 'J'),
      score,
      wave_or_level: waveOrLevel,
      detail,
      skin_id: skinId,
      chat_instance: body.chatInstance || auth.chatInstance || null,
      is_pro: profile.isPro,
      created_at: new Date().toISOString(),
    });

    const coinsAward = score > 0 ? Math.max(15, Math.min(95, Math.round(score / 140))) : 0;
    const xpAward = Math.max(15, Math.min(180, Math.round(score / 100)));
    const userPatch = {
      coins: (user.coins ?? 50) + coinsAward,
      xp: (user.xp || 0) + xpAward,
      first_name: playerName,
      daily_mission_date: dayKey,
      [meta.mission]: true,
    };
    if (gameId === 'bjj' || gameId === 'brawl') {
      userPatch.bjj_xp = (user.bjj_xp || 0) + Math.max(30, Math.min(240, Math.round(score / 28)));
    }
    const updated = await store.updateUser(user.telegram_id, userPatch);
    Object.assign(user, updated || {});

    const chatInstance = body.chatInstance || auth.chatInstance || null;
    const [leaderboard, groupLeaderboard] = await Promise.all([
      store.getArcadeLeaderboard(dayKey, gameId, 15),
      chatInstance ? store.getArcadeLeaderboard(dayKey, gameId, 15, chatInstance) : Promise.resolve([]),
    ]);
    return json({
      ok: true,
      isRecord: saved.isRecord,
      coinsAward,
      leaderboard,
      groupLeaderboard,
      hasGroup: Boolean(chatInstance),
      profile: formatPublicProfile(user),
    });
  }

  const arcadeSkinMatch = path.match(/^\/api\/arcade\/(phoenix|maze|bjj|outrun|brawl|freedom|snake|blast|survivor|merge|empire)\/skin$/);
  if (method === 'POST' && arcadeSkinMatch) {
    const gameId = arcadeSkinMatch[1];
    const meta = ARCADE_META[gameId];
    const body = await readJsonBody(request);
    const item = meta.dict[body.skinId];
    if (!item) return json({ ok: false, error: 'Elemento no encontrado.' }, 404);

    const profile = formatPublicProfile(user);
    const unlocked = new Set(profile[meta.ownedKey] || [meta.def]);
    const refFree =
      Boolean(item.referralsFree) && (profile.referrals?.count || 0) >= Number(item.referralsFree);
    const alreadyOwned =
      unlocked.has(item.id) || item.priceCoins === 0 || (profile.isPro && item.proFree) || refFree;

    let nextCoins = user.coins ?? 50;
    if (!alreadyOwned) {
      if (nextCoins < item.priceCoins) {
        return json({ ok: false, error: `Necesitás ${item.priceCoins} ⚡ F3nix Coins (o F3nix PRO).` }, 400);
      }
      nextCoins -= item.priceCoins;
    }
    unlocked.add(item.id);

    const patch = {
      coins: nextCoins,
      [meta.colSkin]: item.id,
      [meta.colUnl]: [...unlocked],
    };

    const updated = await store.updateUser(user.telegram_id, patch);
    Object.assign(user, updated || {});

    return json({
      ok: true,
      message: alreadyOwned ? `${item.name} equipado` : `¡${item.name} desbloqueado y equipado!`,
      profile: formatPublicProfile(user),
    });
  }

  // ============================================================================
  // 9. COMODINES, ANUNCIOS RECOMPENSADOS (ADSGRAM) Y TELEGRAM STARS
  // ============================================================================
  if (method === 'POST' && path === '/api/powerups/use') {
    const body = await readJsonBody(request);
    const fieldMap = {
      fiftyFifty: 'powerup_5050',
      extraTime: 'powerup_time',
      doublePoints: 'powerup_x2',
    };
    const field = fieldMap[body.type];
    if (!field) return json({ ok: false, error: 'Tipo de comodín inválido.' }, 400);

    const currentQty = Number(user[field] || 0);
    if (currentQty <= 0) return json({ ok: false, error: 'No te quedan comodines de este tipo.' }, 400);

    const updated = await store.updateUser(user.telegram_id, { [field]: currentQty - 1 });
    Object.assign(user, updated || {});
    return json({ ok: true, profile: formatPublicProfile(user) });
  }

  if (method === 'POST' && path === '/api/rewards/ad') {
    const body = await readJsonBody(request);
    const rewardType = body.rewardType || 'creation';

    if ((user.ads_watched_today || 0) >= MAX_DAILY_ADS) {
      return json({ ok: false, error: 'Ya alcanzaste el límite de recompensas por anuncios de hoy.' }, 429);
    }

    const patch = { ads_watched_today: (user.ads_watched_today || 0) + 1 };
    let message = '¡Recompensa acreditada!';

    if (rewardType === 'creation') {
      patch.daily_creations_limit = (user.daily_creations_limit || 3) + 1;
      message = '+1 Trivia IA extra desbloqueada por hoy';
    } else if (rewardType === 'fiftyFifty') {
      patch.powerup_5050 = (user.powerup_5050 || 0) + 1;
      message = '+1 comodín 50/50 acreditado';
    } else if (rewardType === 'extraTime') {
      patch.powerup_time = (user.powerup_time || 0) + 1;
      message = '+1 comodín +5s acreditado';
    } else if (rewardType === 'doublePoints') {
      patch.powerup_x2 = (user.powerup_x2 || 0) + 1;
      message = '+1 comodín x2 acreditado';
    } else if (rewardType === 'escudo') {
      patch.escudo_scans_limit = (user.escudo_scans_limit || 3) + 2;
      message = '+2 análisis profundos en Escudo Chat acreditados';
    } else if (rewardType === 'coins') {
      patch.coins = (user.coins ?? 50) + 75;
      message = '+75 F3nix Coins ⚡ acreditados';
    } else if (rewardType === 'double_reward') {
      const extra = Math.max(25, Math.min(120, Math.round(Number(body.amount || 50))));
      patch.coins = (user.coins ?? 50) + extra;
      patch.xp = (user.xp || 0) + 25;
      message = `¡Recompensa duplicada! +${extra} F3nix Coins ⚡ extra`;
    } else if (rewardType === 'revive') {
      patch.xp = (user.xp || 0) + 15;
      message = '¡Rescate activado! Seguí jugando';
    } else if (rewardType === 'radio_slots') {
      patch.radio_fav_limit = (user.radio_fav_limit || 5) + 5;
      message = '+5 espacios para radios favoritas desbloqueados';
    }

    const updated = await store.updateUser(user.telegram_id, patch);
    Object.assign(user, updated || {});
    return json({ ok: true, message, profile: formatPublicProfile(user) });
  }

  if (method === 'POST' && path === '/api/stars/invoice') {
    const body = await readJsonBody(request);
    const product = STARS_CATALOG[body.productId];
    if (!product) return json({ ok: false, error: 'Producto no encontrado.' }, 404);

    const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
    if (!botToken) {
      return json(
        {
          ok: false,
          code: 'BOT_NOT_CONFIGURED',
          error: 'Configura TELEGRAM_BOT_TOKEN para activar pagos reales con Telegram Stars.',
        },
        501
      );
    }

    const invoiceRes = await callTelegramBotApi(botToken, 'createInvoiceLink', {
      title: product.title,
      description: product.description,
      payload: JSON.stringify({
        productId: product.id,
        userId: user.telegram_id,
        ts: Date.now(),
      }),
      currency: 'XTR',
      prices: [{ label: product.title, amount: product.stars }],
    });

    if (!invoiceRes?.ok || !invoiceRes.result) {
      return json({ ok: false, error: 'Telegram no pudo crear el enlace de pago.' }, 502);
    }

    return json({ ok: true, invoiceUrl: invoiceRes.result, product });
  }

  const leagueMatch = path.match(/^\/api\/leagues\/([^/]+)$/);
  if (method === 'GET' && leagueMatch) {
    const chatInstance = decodeURIComponent(leagueMatch[1]);
    const league = await store.getGroupWeeklyLeague(chatInstance);
    return json({ ok: true, weeklyLeague: league });
  }

  return json({ ok: false, error: 'Ruta API no encontrada.' }, 404);
}
