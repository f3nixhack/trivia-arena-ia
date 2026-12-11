/**
 * F3nix Radio — Motor de Emisoras Mundiales ($0 costo) vía Radio Browser API:
 * - Multi-mirror automático (de1 / nl1 / at1.api.radio-browser.info)
 * - Filtra exclusivamente streams HTTPS activos y compatibles con Chrome/Safari/Android/iOS
 * - Caché en memoria de 10 minutos para respuestas instantáneas
 * - Emisoras de respaldo HTTPS verificadas por si los mirrors están temporalmente lentos
 */

const MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

const CACHE_TTL_MS = 10 * 60 * 1000;
const responseCache = new Map();

export const FEATURED_COUNTRIES = [
  { code: 'AR', flag: '🇦🇷', name: 'Argentina' },
  { code: 'UY', flag: '🇺🇾', name: 'Uruguay' },
  { code: 'CL', flag: '🇨🇱', name: 'Chile' },
  { code: 'MX', flag: '🇲🇽', name: 'México' },
  { code: 'ES', flag: '🇪🇸', name: 'España' },
  { code: 'CO', flag: '🇨🇴', name: 'Colombia' },
  { code: 'PE', flag: '🇵🇪', name: 'Perú' },
  { code: 'BR', flag: '🇧🇷', name: 'Brasil' },
  { code: 'US', flag: '🇺🇸', name: 'EE.UU.' },
  { code: 'GB', flag: '🇬🇧', name: 'Reino Unido' },
  { code: 'IT', flag: '🇮🇹', name: 'Italia' },
  { code: 'FR', flag: '🇫🇷', name: 'Francia' },
  { code: 'DE', flag: '🇩🇪', name: 'Alemania' },
  { code: 'JP', flag: '🇯🇵', name: 'Japón' },
];

export const FEATURED_GENRES = [
  { id: '', label: '🔥 Top' },
  { id: 'rock', label: '🎸 Rock' },
  { id: 'pop', label: '🎵 Pop' },
  { id: 'news', label: '📰 Noticias' },
  { id: 'cumbia', label: '💃 Cumbia' },
  { id: '80s', label: '📼 80s/90s' },
  { id: 'electronic', label: '🎧 Electro' },
  { id: 'jazz', label: '🎷 Chill/Jazz' },
  { id: 'sport', label: '⚽ Deportes' },
];

export const FALLBACK_STATIONS = [
  {
    uuid: 'fallback-ar-la100',
    name: 'La 100 · 99.9 FM',
    streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/FM999_56.mp3',
    countryCode: 'AR',
    country: 'Argentina',
    favicon: '',
    tags: 'pop, rock, hits, buenos aires',
    bitrate: 128,
    codec: 'MP3',
  },
  {
    uuid: 'fallback-ar-mitre',
    name: 'Radio Mitre · AM 790',
    streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/AM790_56.mp3',
    countryCode: 'AR',
    country: 'Argentina',
    favicon: '',
    tags: 'noticias, actualidad, deportes',
    bitrate: 64,
    codec: 'MP3',
  },
  {
    uuid: 'fallback-ar-aspen',
    name: 'FM Aspen 102.3',
    streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/ASPENAAC.aac',
    countryCode: 'AR',
    country: 'Argentina',
    favicon: '',
    tags: '80s, 90s, classic rock, pop',
    bitrate: 128,
    codec: 'AAC',
  },
  {
    uuid: 'fallback-es-los40',
    name: 'LOS40 España',
    streamUrl: 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40.mp3',
    countryCode: 'ES',
    country: 'España',
    favicon: '',
    tags: 'pop, hits, español',
    bitrate: 128,
    codec: 'MP3',
  },
  {
    uuid: 'fallback-us-soma-groove',
    name: 'SomaFM Groove Salad',
    streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    countryCode: 'US',
    country: 'EE.UU.',
    favicon: '',
    tags: 'chill, electronic, lofi, ambient',
    bitrate: 128,
    codec: 'MP3',
  },
  {
    uuid: 'fallback-fr-fip',
    name: 'FIP Radio France',
    streamUrl: 'https://icecast.radiofrance.fr/fip-midfi.mp3',
    countryCode: 'FR',
    country: 'Francia',
    favicon: '',
    tags: 'jazz, eclectic, chill, world',
    bitrate: 128,
    codec: 'MP3',
  },
];

function getCached(key) {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.exp) {
    responseCache.delete(key);
    return null;
  }
  return entry.val;
}

function setCached(key, val) {
  if (responseCache.size > 120) {
    const oldest = responseCache.keys().next().value;
    if (oldest) responseCache.delete(oldest);
  }
  responseCache.set(key, { val, exp: Date.now() + CACHE_TTL_MS });
}

async function fetchFromMirrors(pathWithQuery) {
  for (const base of MIRRORS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(`${base}${pathWithQuery}`, {
        headers: {
          'User-Agent': 'F3nixRadio/1.0 (https://trivia-arena-ia.pages.dev)',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        return await res.json();
      }
    } catch {
      clearTimeout(timer);
    }
  }
  return null;
}

function isPlayableHttpsStream(url, codec = '') {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https:\/\//i.test(trimmed)) return false;
  // Evitar listas .m3u8/.pls/.asx que fallan en <audio> nativo de Android/Chrome
  if (/\.(m3u8|m3u|pls|asx|xspf)(\?|$)/i.test(trimmed)) return false;
  const c = String(codec || '').toUpperCase();
  if (c && /HLS|UNKNOWN/.test(c) && /\.m3u8/i.test(trimmed)) return false;
  return true;
}

function normalizeStation(raw) {
  const streamUrl = String(raw.url_resolved || raw.url || '').trim();
  const favicon = String(raw.favicon || '').trim();
  const safeFavicon = /^https:\/\//i.test(favicon) ? favicon : '';
  const cleanName = String(raw.name || 'Emisora').replace(/\s+/g, ' ').trim().slice(0, 64);
  const tags = String(raw.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(', ');

  return {
    uuid: String(raw.stationuuid || raw.uuid || '').slice(0, 64),
    name: cleanName || 'Emisora FM',
    streamUrl,
    countryCode: String(raw.countrycode || raw.countryCode || '').toUpperCase().slice(0, 4),
    country: String(raw.country || '').slice(0, 32),
    favicon: safeFavicon,
    tags,
    bitrate: Number(raw.bitrate || 128),
    codec: String(raw.codec || 'MP3').toUpperCase().slice(0, 10),
  };
}

export async function searchRadioStations({ country = 'AR', tag = '', q = '', limit = 28 } = {}) {
  const cleanCountry = String(country || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  const cleanTag = String(tag || '').toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().slice(0, 24);
  const cleanQ = String(q || '').trim().slice(0, 40);
  const maxLimit = Math.max(10, Math.min(40, Number(limit || 28)));

  const cacheKey = `st:${cleanCountry}:${cleanTag}:${cleanQ}:${maxLimit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams({
    limit: String(Math.min(80, maxLimit * 3)),
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
    is_https: 'true',
  });
  if (cleanCountry && cleanCountry !== 'ALL') params.set('countrycode', cleanCountry);
  if (cleanTag) params.set('tag', cleanTag);
  if (cleanQ) params.set('name', cleanQ);

  const rawList = await fetchFromMirrors(`/json/stations/search?${params.toString()}`);

  const stations = [];
  const seenUrls = new Set();
  const seenNames = new Set();

  if (Array.isArray(rawList)) {
    // Priorizar MP3 primero (100% compatible en todos los navegadores, Android, iOS y Telegram WebView)
    const prioritized = [...rawList].sort((a, b) => {
      const aMp3 = String(a.codec || '').toUpperCase().includes('MP3') ? 0 : 1;
      const bMp3 = String(b.codec || '').toUpperCase().includes('MP3') ? 0 : 1;
      return aMp3 - bMp3;
    });

    for (const raw of prioritized) {
      if (stations.length >= maxLimit) break;
      const candidateUrl = String(raw.url_resolved || raw.url || '').trim();
      if (raw.lastcheckok === 0) continue;
      if (!isPlayableHttpsStream(candidateUrl, raw.codec)) continue;

      const norm = normalizeStation(raw);
      if (!norm.uuid) continue;
      const urlKey = norm.streamUrl.toLowerCase();
      const nameKey = norm.name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 22);
      if (seenUrls.has(urlKey) || (nameKey.length >= 4 && seenNames.has(nameKey))) continue;

      seenUrls.add(urlKey);
      if (nameKey.length >= 4) seenNames.add(nameKey);
      stations.push(norm);
    }
  }

  if (stations.length === 0) {
    const fb = FALLBACK_STATIONS.filter(
      (s) =>
        (!cleanCountry || cleanCountry === 'ALL' || s.countryCode === cleanCountry) &&
        (!cleanQ || s.name.toLowerCase().includes(cleanQ.toLowerCase()) || s.tags.includes(cleanQ.toLowerCase()))
    );
    const result = {
      source: 'fallback',
      stations: fb.length ? fb : FALLBACK_STATIONS,
    };
    return result;
  }

  const result = { source: 'radio-browser', stations };
  setCached(cacheKey, result);
  return result;
}

export async function getRadioStationByUuid(uuid) {
  const cleanId = String(uuid || '').trim().slice(0, 64);
  if (!cleanId) return null;

  const fb = FALLBACK_STATIONS.find((s) => s.uuid === cleanId);
  if (fb) return fb;

  const cacheKey = `one:${cleanId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const rows = await fetchFromMirrors(`/json/stations/byuuid/${encodeURIComponent(cleanId)}`);
  if (Array.isArray(rows) && rows[0]) {
    const norm = normalizeStation(rows[0]);
    if (isPlayableHttpsStream(norm.streamUrl, norm.codec)) {
      setCached(cacheKey, norm);
      return norm;
    }
  }
  return null;
}

export async function listRadioCountries() {
  const cached = getCached('countries');
  if (cached) return cached;

  const rows = await fetchFromMirrors('/json/countrycodes?order=stationcount&reverse=true&hidebroken=true');
  const topSet = new Set(FEATURED_COUNTRIES.map((c) => c.code));
  const extra = [];

  if (Array.isArray(rows)) {
    for (const r of rows) {
      const code = String(r.name || '').toUpperCase();
      if (!/^[A-Z]{2}$/.test(code) || topSet.has(code) || Number(r.stationcount || 0) < 15) continue;
      extra.push({ code, count: Number(r.stationcount || 0) });
      if (extra.length >= 60) break;
    }
  }

  const payload = {
    featured: FEATURED_COUNTRIES,
    genres: FEATURED_GENRES,
    moreCountryCodes: extra,
  };
  setCached('countries', payload);
  return payload;
}
