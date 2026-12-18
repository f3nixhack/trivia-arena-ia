/**
 * F3nix Hub — Controlador central del Shell, Router SPA (?startapp=), App Switcher (⊞) y Tienda.
 * Carga cada aplicación bajo demanda mediante import() dinámico de Vite para mantener un peso mínimo.
 */
import { soundEngine } from './audio.js';
import { api } from './apiClient.js';
import { launchConfetti } from './confetti.js';
import { HUB_APPS, getAppMeta } from './hub/registry.js';
import { escapeHTML, formatNum } from './core/utils.js';
import { radioEngine, countryFlag } from './core/radioEngine.js';
import {
  initTelegramApp,
  setBackButtonVisible,
  setTelegramThemeColor,
  triggerHaptic,
  getTelegramContext,
  openStarsInvoice,
} from './telegram.js';

const $ = (id) => document.getElementById(id);

const appState = {
  tgCtx: null,
  profile: null,
  dailyInfo: null,
  weeklyLeague: [],
  hub: {
    globalRanking: [],
    labIdeas: [],
    runnerSkins: [],
    community: { channelUrl: '', groupUrl: '' },
  },
  config: {
    botUsername: '',
    appShortName: 'jugar',
    storage: 'memory-dev',
    geminiConfigured: false,
    starsEnabled: false,
    adsgramBlockId: '',
    starsCatalog: [],
  },
  currentAppId: 'hub',
  hubTab: 'explore',
  playerName: 'Jugador',
  activeInstance: null,
};

let toastTimer = null;
function showToast(message, icon = '⚡') {
  const box = $('toast-box');
  $('toast-message').textContent = message;
  $('toast-icon').textContent = icon;
  box.classList.remove('opacity-0', '-translate-y-2');
  box.classList.add('opacity-100', 'translate-y-0');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    box.classList.remove('opacity-100', 'translate-y-0');
    box.classList.add('opacity-0', '-translate-y-2');
  }, 3200);
}

function getPlayerName() {
  return (
    appState.playerName ||
    appState.profile?.firstName ||
    appState.tgCtx?.user?.firstName ||
    localStorage.getItem('trivia_player_name') ||
    'Jugador'
  );
}

function setPlayerName(name) {
  const clean = String(name || '').trim();
  if (!clean) return;
  appState.playerName = clean;
  localStorage.setItem('trivia_player_name', clean);
}

function getRecentApps() {
  try {
    const raw = JSON.parse(localStorage.getItem('f3nix_recent_apps') || '[]');
    return Array.isArray(raw) ? raw.filter((id) => Boolean(getAppMeta(id))).slice(0, 5) : [];
  } catch {
    return [];
  }
}

function recordRecentApp(appId) {
  if (!appId || appId === 'hub' || !getAppMeta(appId)) return;
  try {
    const prev = getRecentApps().filter((id) => id !== appId);
    const next = [appId, ...prev].slice(0, 5);
    localStorage.setItem('f3nix_recent_apps', JSON.stringify(next));
  } catch {}
}

function updateHeaderUI() {
  const meta = getAppMeta(appState.currentAppId);
  if (meta) {
    $('header-brand-title').textContent = meta.name.length > 16 && meta.shortName ? meta.shortName : meta.name;
    $('header-brand-tag').classList.add('hidden');
    $('header-subtitle-text').textContent = meta.categoryLabel;
    document.body.dataset.app = meta.id;
    setTelegramThemeColor(meta.themeHex);
  } else {
    $('header-brand-title').textContent = 'F3nix Hub';
    $('header-brand-tag').textContent = 'HUB';
    $('header-brand-tag').classList.remove('hidden');
    $('header-subtitle-text').textContent = appState.tgCtx?.chatTitle
      ? appState.tgCtx.chatTitle
      : appState.tgCtx?.isInsideTelegram
        ? 'Conectado a Telegram'
        : 'Modo local · Telegram OK';
    document.body.dataset.app = 'hub';
    setTelegramThemeColor('#070B14');
  }

  $('hub-bottom-nav').classList.toggle('hidden', appState.currentAppId !== 'hub');
  setBackButtonVisible(appState.currentAppId !== 'hub');
  syncGlobalRadioBar();

  const p = appState.profile;
  if (p) {
    $('header-coins-label').textContent = p.isPro ? `${formatNum(p.coins)} · PRO` : formatNum(p.coins);
    const adsLeft = Math.max(0, (p.maxDailyAds || 10) - (p.adsWatchedToday || 0));
    $('shop-ads-left').textContent = `${adsLeft}/${p.maxDailyAds || 10} hoy`;
  }
}

function setHubTabActive(tab) {
  appState.hubTab = tab;
  document.querySelectorAll('.hub-tab-btn').forEach((btn) => {
    const active = btn.dataset.hubTab === tab;
    btn.className = active
      ? 'hub-tab-btn py-2 px-2 rounded-xl text-[11px] font-extrabold transition flex flex-col items-center justify-center gap-0.5 bg-tg-primary/20 text-tg-primary border border-tg-primary/35'
      : 'hub-tab-btn py-2 px-2 rounded-xl text-[11px] font-bold transition flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-white border border-transparent';
  });
}

function applyBootstrap(res) {
  if (!res) return;
  if (res.profile) appState.profile = res.profile;
  if (res.daily) appState.dailyInfo = res.daily;
  if (res.weeklyLeague) appState.weeklyLeague = res.weeklyLeague;
  if (res.hub) appState.hub = { ...appState.hub, ...res.hub };
  if (res.config) appState.config = { ...appState.config, ...res.config };
  if (res.profile?.firstName && (!appState.playerName || appState.playerName === 'Jugador')) {
    appState.playerName = res.profile.firstName;
  }
  updateHeaderUI();
  renderShopCatalog();
}

function updateProfile(profile) {
  if (!profile) return;
  appState.profile = profile;
  updateHeaderUI();
  if (appState.activeInstance?.onProfileUpdated) {
    appState.activeInstance.onProfileUpdated(profile);
  }
}

async function watchRewardedAdFlow(rewardType = null, extra = {}) {
  const adsgramBlockId = appState.config.adsgramBlockId || import.meta.env.VITE_ADSGRAM_BLOCK_ID;
  let moderationFallback = false;

  if (adsgramBlockId && window.Adsgram) {
    const adController = window.Adsgram.init({ blockId: String(adsgramBlockId) });
    try {
      await adController.show();
    } catch (adErr) {
      const rawMsg = String(adErr?.description || adErr?.message || '');
      // Mientras Adsgram aprueba el bloque (4–6 hs en moderación), no bloqueamos al usuario ni mostramos URLs técnicas en inglés
      if (/not active|moderation/i.test(rawMsg)) {
        moderationFallback = true;
      } else if (/no fill|no ad|empty|not available/i.test(rawMsg)) {
        throw new Error('No hay anuncios disponibles ahora. Probá de nuevo en unos minutos.');
      } else if (/close|cancel|skip|abort/i.test(rawMsg)) {
        throw new Error('Cerraste el anuncio antes de terminar.');
      } else {
        throw new Error('No se pudo cargar el anuncio en este momento.');
      }
    }
  } else {
    showToast('Mostrando anuncio de prueba (2s)...', '🎬');
    await new Promise((r) => setTimeout(r, 2000));
  }

  if (rewardType) {
    const res = await api.claimAdReward(rewardType, extra);
    updateProfile(res.profile);
    soundEngine.play('powerup');
    triggerHaptic('success');
    showToast(
      moderationFallback
        ? `Anuncios en revisión · ${res.message || '¡Recompensa acreditada!'}`
        : res.message || '¡Recompensa acreditada!',
      '🎁'
    );
    return res;
  }
  return { ok: true };
}

const sharedCtx = {
  state: appState,
  hubTab: 'explore',
  showToast,
  getPlayerName,
  setPlayerName,
  applyBootstrap,
  updateProfile,
  setHubTabActive,
  openShop: openShopModal,
  openSwitcher: openSwitcherModal,
  watchRewardedAd: watchRewardedAdFlow,
  getRecentApps,
  openApp: (appId, param = null) => openApp(appId, param),
  refreshBootstrap: async () => {
    const res = await api.bootstrap(getPlayerName(), appState.tgCtx?.chatInstance);
    applyBootstrap(res);
    return res;
  },
};

async function openApp(appId, param = null) {
  const valid = ['hub', 'blast', 'survivor', 'merge', 'empire', 'snake', 'freedom', 'bunker', 'outrun', 'brawl', 'radio', 'bjj', 'phoenix', 'maze', 'turbo', 'apex', 'trivia', 'chamuyo', 'mando', 'runner', 'quorum', 'escudo'].includes(appId)
    ? appId
    : 'hub';

  if (appState.activeInstance?.unmount) {
    try {
      appState.activeInstance.unmount();
    } catch {}
  }
  soundEngine.stopSynthwaveLoop();
  soundEngine.stopEngineSound();
  appState.activeInstance = null;
  appState.currentAppId = valid;
  if (valid !== 'hub') recordRecentApp(valid);
  updateHeaderUI();

  const viewport = $('app-viewport');
  viewport.innerHTML = `
    <div class="flex-1 flex flex-col items-center justify-center py-16 text-center">
      <div class="w-10 h-10 rounded-full border-2 border-tg-primary/25 border-t-tg-primary animate-spin mb-3"></div>
      <p class="text-xs font-bold text-slate-400">Cargando módulo...</p>
    </div>
  `;

  try {
    if (valid === 'hub') {
      const mod = await import('./hub/hubApp.js');
      appState.activeInstance = mod.mountHubApp(viewport, sharedCtx);
    } else if (valid === 'bunker') {
      const mod = await import('./apps/bunker/index.js');
      appState.activeInstance = mod.mountBunkerApp(viewport, sharedCtx, { initialTab: param });
    } else if (valid === 'radio') {
      const mod = await import('./apps/radio/index.js');
      appState.activeInstance = mod.mountRadioApp(viewport, sharedCtx, { initialStationId: param });
    } else if (valid === 'blast') {
      const mod = await import('./apps/blast/index.js');
      appState.activeInstance = mod.mountBlastApp(viewport, sharedCtx);
    } else if (valid === 'survivor') {
      const mod = await import('./apps/survivor/index.js');
      appState.activeInstance = mod.mountSurvivorApp(viewport, sharedCtx);
    } else if (valid === 'merge') {
      const mod = await import('./apps/merge/index.js');
      appState.activeInstance = mod.mountMergeApp(viewport, sharedCtx);
    } else if (valid === 'empire') {
      const mod = await import('./apps/empire/index.js');
      appState.activeInstance = mod.mountEmpireApp(viewport, sharedCtx);
    } else if (valid === 'snake') {
      const mod = await import('./apps/snake/index.js');
      appState.activeInstance = mod.mountSnakeApp(viewport, sharedCtx);
    } else if (valid === 'freedom') {
      const mod = await import('./apps/freedom/index.js');
      appState.activeInstance = mod.mountFreedomApp(viewport, sharedCtx);
    } else if (valid === 'outrun') {
      const mod = await import('./apps/outrun/index.js');
      appState.activeInstance = mod.mountOutrunApp(viewport, sharedCtx);
    } else if (valid === 'brawl') {
      const mod = await import('./apps/brawl/index.js');
      appState.activeInstance = mod.mountBrawlApp(viewport, sharedCtx);
    } else if (valid === 'turbo') {
      const mod = await import('./apps/turbo/index.js');
      appState.activeInstance = mod.mountTurboApp(viewport, sharedCtx);
    } else if (valid === 'apex') {
      const mod = await import('./apps/apex/index.js');
      appState.activeInstance = mod.mountApexApp(viewport, sharedCtx);
    } else if (valid === 'phoenix') {
      const mod = await import('./apps/phoenix/index.js');
      appState.activeInstance = mod.mountPhoenixApp(viewport, sharedCtx);
    } else if (valid === 'maze') {
      const mod = await import('./apps/maze/index.js');
      appState.activeInstance = mod.mountMazeApp(viewport, sharedCtx);
    } else if (valid === 'bjj') {
      const mod = await import('./apps/bjj/index.js');
      appState.activeInstance = mod.mountBjjApp(viewport, sharedCtx, { initialMode: param });
    } else if (valid === 'trivia') {
      const mod = await import('./apps/trivia/index.js');
      appState.activeInstance = mod.mountTriviaApp(viewport, sharedCtx, { initialRoomCode: param });
    } else if (valid === 'chamuyo') {
      const mod = await import('./apps/chamuyo/index.js');
      appState.activeInstance = mod.mountChamuyoApp(viewport, sharedCtx);
    } else if (valid === 'mando') {
      const mod = await import('./apps/mando/index.js');
      appState.activeInstance = mod.mountMandoApp(viewport, sharedCtx);
    } else if (valid === 'escudo') {
      const mod = await import('./apps/escudo/index.js');
      appState.activeInstance = mod.mountEscudoApp(viewport, sharedCtx);
    } else if (valid === 'quorum') {
      const mod = await import('./apps/quorum/index.js');
      appState.activeInstance = mod.mountQuorumApp(viewport, sharedCtx, { initialCode: param });
    } else if (valid === 'runner') {
      const mod = await import('./apps/runner/index.js');
      appState.activeInstance = mod.mountRunnerApp(viewport, sharedCtx);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    try {
      sessionStorage.removeItem(`f3nix_chunk_reload_${valid}`);
    } catch {}
  } catch (err) {
    console.error('[Error cargando app]', valid, err);
    const errMsg = String(err?.message || err || '');
    const isStaleChunk =
      /dynamically imported module|module script failed|ChunkLoadError|Failed to fetch|Load failed/i.test(errMsg);
    const reloadKey = `f3nix_chunk_reload_${valid}`;
    let alreadyReloaded = false;
    try {
      alreadyReloaded = Boolean(sessionStorage.getItem(reloadKey));
    } catch {}

    if (isStaleChunk && !alreadyReloaded) {
      try {
        sessionStorage.setItem(reloadKey, '1');
      } catch {}
      showToast('Actualizando a la última versión...', '🔄');
      const u = new URL(window.location.href);
      u.searchParams.set('app', valid);
      u.searchParams.set('_v', String(Date.now()));
      window.location.replace(u.toString());
      return;
    }
    showToast('Error cargando la aplicación.', '⚠️');
    if (valid !== 'hub') openApp('hub');
  }
}

// ============================================================================
// APP SWITCHER (⊞) Y TIENDA UNIFICADA
// ============================================================================
function renderSwitcherGrid() {
  $('switcher-apps-grid').innerHTML = HUB_APPS.map((app) => {
    const active = app.id === appState.currentAppId;
    return `
      <button type="button" data-switch-app="${app.id}"
        class="p-3 rounded-2xl ${active ? `${app.cardClass} ring-1 ring-white/25` : 'glass-subtle hover:bg-tg-card-hover'} text-left transition active:scale-95 space-y-1">
        <div class="flex items-center justify-between">
          <span class="text-xl">${app.icon}</span>
          <span class="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full border ${app.badgeClass}">${active ? 'Activa' : app.shortName}</span>
        </div>
        <p class="text-xs font-extrabold text-white pt-0.5">${escapeHTML(app.name)}</p>
        <p class="text-[10px] text-slate-400 leading-tight line-clamp-2">${escapeHTML(app.categoryLabel)}</p>
      </button>
    `;
  }).join('');

  document.querySelectorAll('[data-switch-app]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('light');
      closeSwitcherModal();
      openApp(btn.dataset.switchApp);
    });
  });
}

function openSwitcherModal() {
  soundEngine.play('click');
  triggerHaptic('light');
  renderSwitcherGrid();
  $('switcher-modal').classList.remove('hidden');
}

function closeSwitcherModal() {
  $('switcher-modal').classList.add('hidden');
}

function openShopModal() {
  soundEngine.play('click');
  triggerHaptic('light');
  renderShopCatalog();
  $('shop-modal').classList.remove('hidden');
}

function closeShopModal() {
  $('shop-modal').classList.add('hidden');
}

function renderShopCatalog() {
  const container = $('stars-catalog-list');
  const items = appState.config.starsCatalog || [];
  if (!items.length) {
    container.innerHTML = '<p class="text-xs text-slate-400">Cargando catálogo de Telegram Stars...</p>';
    return;
  }

  container.innerHTML = items
    .map((item) => {
      const isProCard = item.id === 'arena_pro_30d' || item.id === 'arena_pro_7d';
      const badgeText = item.id === 'arena_pro_7d' ? '🔥 POPULAR' : item.id === 'arena_pro_30d' ? 'PRO · MEJOR VALOR' : '';
      return `
      <div class="p-3.5 rounded-2xl ${isProCard ? 'glass-featured border-amber-400/45' : 'glass-subtle'} flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap">
            <p class="text-xs font-extrabold text-white">${escapeHTML(item.title)}</p>
            ${badgeText ? `<span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/40">${badgeText}</span>` : ''}
          </div>
          <p class="text-[11px] text-slate-300/80 mt-0.5 leading-snug">${escapeHTML(item.description)}</p>
        </div>
        <button type="button" data-star-product="${escapeHTML(item.id)}"
          class="buy-star-btn shrink-0 px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500/25 to-orange-500/25 hover:from-amber-500/35 hover:to-orange-500/35 border border-amber-400/50 text-amber-300 text-xs font-black transition active:scale-95">
          ⭐ ${item.stars}
        </button>
      </div>
    `;
    })
    .join('');

  document.querySelectorAll('.buy-star-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleBuyWithStars(btn.dataset.starProduct));
  });
}

async function handleBuyWithStars(productId) {
  soundEngine.play('click');
  triggerHaptic('medium');
  try {
    const res = await api.createStarsInvoice(productId);
    const status = await openStarsInvoice(res.invoiceUrl);
    if (status === 'paid') {
      soundEngine.play('finish');
      triggerHaptic('success');
      showToast('¡Pago confirmado con Telegram Stars!', '⭐');
      await sharedCtx.refreshBootstrap();
      closeShopModal();
    } else if (status === 'cancelled') {
      showToast('Compra cancelada', 'ℹ️');
    }
  } catch (err) {
    triggerHaptic('warning');
    showToast(err.message || 'No se pudo iniciar el pago con Stars', '⭐');
  }
}

// ============================================================================
// MINI-REPRODUCTOR GLOBAL DE F3NIX RADIO
// ============================================================================
function syncGlobalRadioBar() {
  const bar = $('global-radio-bar');
  if (!bar) return;
  const st = radioEngine.getState();
  const shouldShow =
    Boolean(st.station) &&
    st.status !== 'idle' &&
    appState.currentAppId !== 'radio';

  bar.classList.toggle('hidden', !shouldShow);
  bar.classList.toggle('bottom-[80px]', appState.currentAppId === 'hub');
  bar.classList.toggle('bottom-2', appState.currentAppId !== 'hub');
  if (!shouldShow) return;

  $('grb-name').textContent = st.station.name;
  $('grb-sub').textContent =
    st.status === 'loading'
      ? 'Conectando señal...'
      : st.status === 'reconnecting'
        ? st.errorText || 'Reconectando...'
        : st.status === 'paused'
          ? 'En pausa · Tocá para reanudar'
          : `${countryFlag(st.station.countryCode)} ${st.station.country || 'En vivo'}`;
  $('grb-play-btn').textContent = st.isPlaying ? '⏸' : '▶';
  $('grb-eq').classList.toggle('eq-playing', st.status === 'playing');
}

// ============================================================================
// ARRANQUE GLOBAL
// ============================================================================
function bindShellEvents() {
  document.addEventListener('pointerdown', () => soundEngine.unlock(), { once: true });

  radioEngine.subscribe(syncGlobalRadioBar);
  $('grb-open-btn')?.addEventListener('click', () => {
    soundEngine.play('click');
    openApp('radio');
  });
  $('grb-play-btn')?.addEventListener('click', () => {
    soundEngine.play('click');
    radioEngine.togglePlayPause();
  });
  $('grb-next-btn')?.addEventListener('click', () => {
    soundEngine.play('click');
    radioEngine.next();
  });
  $('grb-close-btn')?.addEventListener('click', () => {
    soundEngine.play('click');
    radioEngine.stop();
  });

  $('header-home-btn').addEventListener('click', () => {
    if (appState.currentAppId !== 'hub') {
      soundEngine.play('click');
      openApp('hub');
    }
  });

  $('open-switcher-btn').addEventListener('click', openSwitcherModal);
  $('close-switcher-btn').addEventListener('click', closeSwitcherModal);
  $('switcher-modal').addEventListener('click', (e) => {
    if (e.target === $('switcher-modal')) closeSwitcherModal();
  });
  $('switcher-go-hub-btn').addEventListener('click', () => {
    soundEngine.play('click');
    closeSwitcherModal();
    openApp('hub');
  });

  $('open-shop-btn').addEventListener('click', openShopModal);
  $('close-shop-btn').addEventListener('click', closeShopModal);
  $('shop-modal').addEventListener('click', (e) => {
    if (e.target === $('shop-modal')) closeShopModal();
  });

  $('sound-toggle-btn').addEventListener('click', () => {
    const enabled = soundEngine.toggle();
    $('sound-on-icon').classList.toggle('hidden', !enabled);
    $('sound-off-icon').classList.toggle('hidden', enabled);
  });

  document.querySelectorAll('.hub-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('selection');
      const tab = btn.dataset.hubTab;
      if (appState.currentAppId === 'hub' && appState.activeInstance?.setTab) {
        appState.activeInstance.setTab(tab);
      } else {
        appState.hubTab = tab;
        openApp('hub');
      }
    });
  });

  document.querySelectorAll('.ad-reward-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      soundEngine.play('click');
      triggerHaptic('light');
      try {
        await watchRewardedAdFlow(btn.dataset.adReward);
      } catch (err) {
        triggerHaptic('warning');
        const reason = err?.message || err?.description || 'Anuncio no disponible o cancelado';
        showToast(reason, '⚠️');
      }
    });
  });
}

async function boot() {
  appState.tgCtx = getTelegramContext();
  appState.playerName =
    appState.tgCtx.user.firstName || localStorage.getItem('trivia_player_name') || 'Jugador';

  initTelegramApp({
    onBack: () => {
      if (!$('shop-modal').classList.contains('hidden')) {
        closeShopModal();
        return;
      }
      if (!$('switcher-modal').classList.contains('hidden')) {
        closeSwitcherModal();
        return;
      }
      if (appState.activeInstance?.handleBack && appState.activeInstance.handleBack()) {
        return;
      }
      if (appState.currentAppId !== 'hub') {
        openApp('hub');
      }
    },
  });

  bindShellEvents();
  updateHeaderUI();

  if (appState.tgCtx.refCode) {
    try {
      sessionStorage.setItem('f3nix_pending_ref', appState.tgCtx.refCode);
    } catch {}
  }
  const pendingRef = (() => {
    try {
      return appState.tgCtx.refCode || sessionStorage.getItem('f3nix_pending_ref') || null;
    } catch {
      return appState.tgCtx.refCode || null;
    }
  })();

  try {
    const res = await api.bootstrap(appState.playerName, appState.tgCtx.chatInstance, pendingRef);
    applyBootstrap(res);
    try {
      sessionStorage.removeItem('f3nix_pending_ref');
    } catch {}
    if (res.referralReward) {
      soundEngine.play('finish');
      launchConfetti({ particleCount: 45 });
      showToast(
        `¡Bienvenido! +${res.referralReward.coins} ⚡ Coins por la invitación de ${res.referralReward.referrerName}`,
        '🎁'
      );
    }
  } catch (err) {
    console.error('Bootstrap error:', err);
    showToast(err.message || 'No se pudo conectar al servidor.', '⚠️');
  }

  const route = appState.tgCtx.initialRoute || { app: 'hub', param: null };
  await openApp(route.app, route.param);
}

window.addEventListener('DOMContentLoaded', boot);
