/**
 * Validación criptográfica oficial de Telegram WebApp initData (HMAC-SHA256)
 * Compatible 100% con Web Crypto API (Cloudflare Workers / Pages Functions / Node 20+).
 */

const encoder = new TextEncoder();

async function hmacSha256(keyData, messageData) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, messageData);
  return new Uint8Array(signature);
}

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function timingSafeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Valida initData enviado por Telegram WebApp.
 * Retorna { ok: true, user, chatInstance, chatType, startParam, isMock } o { ok: false, error }.
 */
export async function authenticateRequest(request, env) {
  const initData = request.headers.get('X-Telegram-Init-Data') || '';
  const botToken = (env.TELEGRAM_BOT_TOKEN || '').trim();
  const allowMock = env.DEV_ALLOW_MOCK_AUTH === 'true';

  // 1. Si hay initData real de Telegram y tenemos BOT_TOKEN -> validar firma HMAC-SHA256
  if (initData && botToken) {
    try {
      const params = new URLSearchParams(initData);
      const hash = params.get('hash');
      if (!hash) {
        return { ok: false, error: 'Firma de Telegram ausente.' };
      }

      // Verificar frescura de auth_date (máx 24 horas)
      const authDate = Number(params.get('auth_date') || 0);
      const nowSec = Math.floor(Date.now() / 1000);
      if (!authDate || Math.abs(nowSec - authDate) > 86400) {
        return { ok: false, error: 'Sesión de Telegram expirada. Reabre la Mini App.' };
      }

      const pairs = [];
      for (const [key, value] of params.entries()) {
        if (key === 'hash') continue;
        pairs.push(`${key}=${value}`);
      }
      pairs.sort();
      const dataCheckString = pairs.join('\n');

      const secretKey = await hmacSha256(
        encoder.encode('WebAppData'),
        encoder.encode(botToken)
      );
      const computedBytes = await hmacSha256(secretKey, encoder.encode(dataCheckString));
      const computedHex = bytesToHex(computedBytes);

      if (!timingSafeEqualHex(computedHex, hash.toLowerCase())) {
        return { ok: false, error: 'Firma de Telegram inválida.' };
      }

      const rawUser = params.get('user');
      const parsedUser = rawUser ? JSON.parse(rawUser) : null;
      if (!parsedUser || !parsedUser.id) {
        return { ok: false, error: 'Usuario de Telegram no encontrado en initData.' };
      }

      return {
        ok: true,
        isMock: false,
        user: {
          id: String(parsedUser.id),
          firstName: Array.from(String(parsedUser.first_name || 'Jugador')).slice(0, 32).join(''),
          username: parsedUser.username ? String(parsedUser.username).slice(0, 32) : null,
          photoUrl: parsedUser.photo_url ? String(parsedUser.photo_url) : null,
        },
        chatInstance: params.get('chat_instance') || null,
        chatType: params.get('chat_type') || null,
        startParam: params.get('start_param') || null,
      };
    } catch (err) {
      return { ok: false, error: 'Error validando sesión de Telegram.' };
    }
  }

  // 2. Modo desarrollo local o prueba en navegador sin Telegram
  if (allowMock || !botToken) {
    const mockId = (request.headers.get('X-Dev-User-Id') || 'dev_local_1').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    const mockName = decodeURIComponent(request.headers.get('X-Dev-User-Name') || 'Jugador').slice(0, 24) || 'Jugador';
    const mockChat = (request.headers.get('X-Dev-Chat-Instance') || 'grupo_demo_local').slice(0, 64);

    return {
      ok: true,
      isMock: true,
      user: {
        id: mockId || 'dev_local_1',
        firstName: mockName,
        username: null,
        photoUrl: null,
      },
      chatInstance: mockChat,
      chatType: 'group',
      startParam: null,
    };
  }

  return {
    ok: false,
    error: 'Abre esta Mini App desde tu bot de Telegram para jugar.',
  };
}
