/**
 * Integración nativa con Telegram Mini Apps SDK + enrutamiento de deep links (?startapp=) de F3nix Hub.
 */

const tg = window.Telegram?.WebApp || null;

function getOrCreateDevUserId() {
  let id = sessionStorage.getItem('trivia_dev_uid');
  if (!id) {
    id = 'dev_' + Math.random().toString(36).slice(2, 8);
    sessionStorage.setItem('trivia_dev_uid', id);
  }
  return id;
}

export function initTelegramApp({ onBack } = {}) {
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    if (typeof tg.disableVerticalSwipes === 'function') {
      tg.disableVerticalSwipes();
    }
    if (typeof tg.setHeaderColor === 'function') {
      tg.setHeaderColor('#070B14');
    }
    if (typeof tg.setBackgroundColor === 'function') {
      tg.setBackgroundColor('#070B14');
    }
    if (onBack && tg.BackButton) {
      tg.BackButton.onClick(onBack);
    }
  } catch (err) {
    console.debug('Telegram SDK init notice:', err);
  }
}

export function setTelegramThemeColor(hex = '#070B14') {
  try {
    if (tg && typeof tg.setHeaderColor === 'function') tg.setHeaderColor(hex);
    if (tg && typeof tg.setBackgroundColor === 'function') tg.setBackgroundColor(hex);
  } catch {}
}

export function setBackButtonVisible(visible) {
  try {
    if (!tg?.BackButton) return;
    if (visible) tg.BackButton.show();
    else tg.BackButton.hide();
  } catch {}
}

export function triggerHaptic(style = 'light') {
  try {
    if (!tg?.HapticFeedback) return;
    if (style === 'success' || style === 'error' || style === 'warning') {
      tg.HapticFeedback.notificationOccurred(style);
    } else if (style === 'selection') {
      tg.HapticFeedback.selectionChanged();
    } else {
      tg.HapticFeedback.impactOccurred(style);
    }
  } catch {}
}

/**
 * Parsea ?startapp= de Telegram y query params de navegador para abrir directo la app/sala correcta.
 * Soporta 100% compatibilidad retroactiva con room_XXXXXX de Trivia Arena IA.
 */
export function parseInitialRoute() {
  const unsafe = tg?.initDataUnsafe || {};
  const urlParams = new URLSearchParams(window.location.search);

  const rawStart =
    unsafe.start_param ||
    urlParams.get('tgWebAppStartParam') ||
    urlParams.get('startapp') ||
    '';

  if (urlParams.get('room')) {
    return { app: 'trivia', param: urlParams.get('room').toUpperCase() };
  }
  if (urlParams.get('quorum')) {
    return { app: 'quorum', param: urlParams.get('quorum').toUpperCase() };
  }
  if (urlParams.get('app')) {
    const a = urlParams.get('app').toLowerCase();
    if (['hub', 'blast', 'survivor', 'merge', 'empire', 'snake', 'freedom', 'bunker', 'outrun', 'brawl', 'radio', 'bjj', 'phoenix', 'maze', 'turbo', 'apex', 'trivia', 'chamuyo', 'mando', 'runner', 'quorum', 'escudo'].includes(a)) {
      return { app: a, param: urlParams.get('station') || urlParams.get('tab') || urlParams.get('code') || null };
    }
    if (a === 'ayer') {
      return { app: 'trivia', param: '__AYER__' };
    }
  }

  if (rawStart) {
    const lower = rawStart.toLowerCase();
    if (lower.startsWith('room_')) {
      return { app: 'trivia', param: rawStart.slice(5).toUpperCase() };
    }
    if (lower.startsWith('trivia_')) {
      return { app: 'trivia', param: rawStart.slice(7).toUpperCase() };
    }
    if (lower === 'bunker') return { app: 'bunker', param: null };
    if (lower.startsWith('bunker_')) {
      return { app: 'bunker', param: lower.slice(7) };
    }
    if (lower === 'radio') return { app: 'radio', param: null };
    if (lower.startsWith('radio_')) {
      return { app: 'radio', param: rawStart.slice(6) };
    }
    if (lower === 'blast' || lower.startsWith('blast_')) return { app: 'blast', param: null };
    if (lower === 'survivor' || lower.startsWith('survivor_')) return { app: 'survivor', param: null };
    if (lower === 'merge' || lower.startsWith('merge_')) return { app: 'merge', param: null };
    if (lower === 'empire' || lower.startsWith('empire_')) return { app: 'empire', param: null };
    if (lower === 'snake' || lower.startsWith('snake_')) return { app: 'snake', param: null };
    if (lower === 'freedom' || lower.startsWith('freedom_')) return { app: 'freedom', param: null };
    if (lower === 'outrun' || lower.startsWith('outrun_')) return { app: 'outrun', param: null };
    if (lower === 'brawl' || lower.startsWith('brawl_')) return { app: 'brawl', param: null };
    if (lower === 'turbo' || lower.startsWith('turbo_')) return { app: 'turbo', param: null };
    if (lower === 'apex' || lower.startsWith('apex_')) return { app: 'apex', param: null };
    if (lower === 'phoenix' || lower.startsWith('phoenix_')) return { app: 'phoenix', param: null };
    if (lower === 'maze' || lower.startsWith('maze_')) return { app: 'maze', param: null };
    if (lower === 'bjj') return { app: 'bjj', param: null };
    if (lower.startsWith('bjj_')) return { app: 'bjj', param: lower.slice(4) };
    if (lower === 'trivia') return { app: 'trivia', param: null };
    if (lower === 'ayer' || lower.startsWith('ayer_')) return { app: 'trivia', param: '__AYER__' };
    if (lower === 'chamuyo' || lower.startsWith('chamuyo_')) return { app: 'chamuyo', param: null };
    if (lower === 'mando' || lower.startsWith('mando_')) return { app: 'mando', param: null };
    if (lower === 'runner' || lower.startsWith('runner_')) return { app: 'runner', param: null };
    if (lower.startsWith('quorum_')) {
      return { app: 'quorum', param: rawStart.slice(7).toUpperCase() };
    }
    if (lower === 'quorum') return { app: 'quorum', param: null };
    if (lower === 'escudo') return { app: 'escudo', param: null };
    if (lower === 'hub') return { app: 'hub', param: null };
    if (lower.startsWith('ref_')) return { app: 'hub', param: null };
    // Compatibilidad con códigos cortos directos de salas Trivia
    if (/^[a-zA-Z0-9_-]{4,16}$/.test(rawStart)) {
      return { app: 'trivia', param: rawStart.toUpperCase() };
    }
  }

  return { app: 'hub', param: null };
}

export function parseReferralCode() {
  const unsafe = tg?.initDataUnsafe || {};
  const urlParams = new URLSearchParams(window.location.search);
  const rawStart =
    unsafe.start_param ||
    urlParams.get('tgWebAppStartParam') ||
    urlParams.get('startapp') ||
    '';

  if (rawStart && rawStart.toLowerCase().startsWith('ref_')) {
    return rawStart.slice(4).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || null;
  }
  const qRef = urlParams.get('ref');
  if (qRef) {
    return qRef.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || null;
  }
  return null;
}

export function getTelegramContext() {
  const initData = tg?.initData || '';
  const unsafe = tg?.initDataUnsafe || {};
  const urlParams = new URLSearchParams(window.location.search);
  const initialRoute = parseInitialRoute();
  const refCode = parseReferralCode();

  return {
    isInsideTelegram: Boolean(initData),
    initData,
    user: unsafe.user
      ? {
          id: String(unsafe.user.id),
          firstName: unsafe.user.first_name || 'Jugador',
          username: unsafe.user.username || null,
        }
      : {
          id: getOrCreateDevUserId(),
          firstName: localStorage.getItem('trivia_player_name') || '',
          username: null,
        },
    chatTitle: unsafe.chat?.title || null,
    chatInstance: unsafe.chat_instance || urlParams.get('chat') || null,
    initialRoute,
    refCode,
  };
}

export function buildAppShareUrl({ startParam = '', botUsername = '', appShortName = 'jugar', fallbackQuery = null }) {
  if (botUsername) {
    const cleanBot = botUsername.replace(/^@/, '');
    const shortName = appShortName || 'jugar';
    const base = `https://t.me/${cleanBot}/${shortName}`;
    return startParam ? `${base}?startapp=${encodeURIComponent(startParam)}` : base;
  }
  const url = new URL(window.location.href);
  url.search = '';
  if (fallbackQuery) {
    Object.entries(fallbackQuery).forEach(([k, v]) => {
      if (v) url.searchParams.set(k, v);
    });
  } else if (startParam) {
    url.searchParams.set('startapp', startParam);
  }
  return url.toString();
}

export function buildRoomShareUrl({ roomCode, botUsername, appShortName }) {
  return buildAppShareUrl({
    startParam: `room_${roomCode}`,
    botUsername,
    appShortName,
    fallbackQuery: { room: roomCode },
  });
}

export function openExternalTelegramLink(url) {
  if (tg && typeof tg.openTelegramLink === 'function' && /^https:\/\/t\.me\//i.test(url)) {
    try {
      tg.openTelegramLink(url);
      return true;
    } catch {}
  }
  window.open(url, '_blank', 'noopener');
  return false;
}

/**
 * Abre una URL HTTPS en el navegador externo del teléfono (Chrome/Safari) para soporte real de segundo plano y MediaSession en el auto.
 */
export function openExternalBrowserUrl(url) {
  if (tg && typeof tg.openLink === 'function') {
    try {
      tg.openLink(url);
      return true;
    } catch {}
  }
  window.open(url, '_blank', 'noopener');
  return false;
}

export function shareViaTelegram({ shareUrl, text }) {
  const tgShareLink = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`;
  return openExternalTelegramLink(tgShareLink);
}

export function openStarsInvoice(invoiceUrl) {
  return new Promise((resolve) => {
    if (tg && typeof tg.openInvoice === 'function') {
      tg.openInvoice(invoiceUrl, (status) => resolve(status));
    } else {
      window.open(invoiceUrl, '_blank', 'noopener');
      resolve('external');
    }
  });
}

export async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}

  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {}
  document.body.removeChild(ta);
  return ok;
}
