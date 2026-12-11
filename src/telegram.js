/**
 * Integración nativa con Telegram Mini Apps SDK + fallback inteligente para probar en navegador PC.
 */

const tg = window.Telegram?.WebApp || null;

// ID único por pestaña en modo desarrollo para poder abrir 2 pestañas y probar multijugador real en localhost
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
      tg.setHeaderColor('#0B0F19');
    }
    if (typeof tg.setBackgroundColor === 'function') {
      tg.setBackgroundColor('#0B0F19');
    }
    if (onBack && tg.BackButton) {
      tg.BackButton.onClick(onBack);
    }
  } catch (err) {
    console.debug('Telegram SDK init notice:', err);
  }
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

export function getTelegramContext() {
  const initData = tg?.initData || '';
  const unsafe = tg?.initDataUnsafe || {};
  const urlParams = new URLSearchParams(window.location.search);

  // Soporta tanto `?startapp=room_ABCDEF` de Telegram como `?room=ABCDEF` en navegador
  const rawStartParam = unsafe.start_param || urlParams.get('tgWebAppStartParam') || urlParams.get('startapp') || '';
  let initialRoomCode = urlParams.get('room') || '';
  if (!initialRoomCode && rawStartParam) {
    if (rawStartParam.toLowerCase().startsWith('room_')) {
      initialRoomCode = rawStartParam.slice(5);
    } else if (/^[a-zA-Z0-9_-]{4,16}$/.test(rawStartParam)) {
      initialRoomCode = rawStartParam;
    }
  }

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
    initialRoomCode: initialRoomCode ? initialRoomCode.toUpperCase() : null,
  };
}

export function buildRoomShareUrl({ roomCode, botUsername, appShortName }) {
  if (botUsername) {
    const cleanBot = botUsername.replace(/^@/, '');
    const shortName = appShortName || 'jugar';
    return `https://t.me/${cleanBot}/${shortName}?startapp=room_${roomCode}`;
  }
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('room', roomCode);
  return url.toString();
}

export function shareViaTelegram({ shareUrl, text }) {
  const tgShareLink = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`;
  if (tg && typeof tg.openTelegramLink === 'function') {
    try {
      tg.openTelegramLink(tgShareLink);
      return true;
    } catch {}
  }
  window.open(tgShareLink, '_blank', 'noopener');
  return false;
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
