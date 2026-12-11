/**
 * Motor global persistente de audio para F3nix Radio (compartido entre F3nix Hub y Modo Auto PWA).
 * - Monta un <audio> real en document.body (requisito clave en Android/iOS/Telegram WebView).
 * - Sin bucles falsos por `stalled` (usa watchdog real de 12s sin avance de tiempo).
 * - Guard `switching` + `playNonce` para evitar que `pause` o `AbortError` corten la sintonización.
 * - Media Session API completa (pantalla bloqueada, estéreo Bluetooth del auto y botones del volante).
 * - Wake Lock opcional + Sleep Timer.
 */

const LS_LAST_KEY = 'f3nix_radio_last_v1';
const LS_FAVS_KEY = 'f3nix_radio_favs_v1';
const LS_VOL_KEY = 'f3nix_radio_vol_v1';

const COUNTRY_FLAGS = {
  AR: '🇦🇷', UY: '🇺🇾', CL: '🇨🇱', MX: '🇲🇽', ES: '🇪🇸', CO: '🇨🇴',
  PE: '🇵🇪', BR: '🇧🇷', US: '🇺🇸', GB: '🇬🇧', IT: '🇮🇹', FR: '🇫🇷',
  DE: '🇩🇪', JP: '🇯🇵', PY: '🇵🇾', BO: '🇧🇴', EC: '🇪🇨', VE: '🇻🇪',
  CA: '🇨🇦', PT: '🇵🇹', NL: '🇳🇱', AU: '🇦🇺',
};

export function countryFlag(code) {
  const c = String(code || '').toUpperCase();
  if (COUNTRY_FLAGS[c]) return COUNTRY_FLAGS[c];
  if (/^[A-Z]{2}$/.test(c)) {
    return String.fromCodePoint(127397 + c.charCodeAt(0), 127397 + c.charCodeAt(1));
  }
  return '🌍';
}

function readJsonLS(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonLS(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function createMountedAudioElement() {
  if (typeof document !== 'undefined') {
    const existing = document.getElementById('f3nix-radio-audio');
    if (existing) return existing;
    const el = document.createElement('audio');
    el.id = 'f3nix-radio-audio';
    el.preload = 'none';
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    el.style.display = 'none';
    const attach = () => {
      if (!document.getElementById('f3nix-radio-audio') && document.body) {
        document.body.appendChild(el);
      }
    };
    if (document.body) attach();
    else window.addEventListener('DOMContentLoaded', attach, { once: true });
    return el;
  }
  const el = new Audio();
  el.preload = 'none';
  return el;
}

class RadioEngine {
  constructor() {
    this.audio = createMountedAudioElement();

    const savedVol = Number(localStorage.getItem(LS_VOL_KEY));
    this.volume = Number.isFinite(savedVol) && savedVol > 0 && savedVol <= 1 ? savedVol : 0.95;
    this.audio.volume = this.volume;
    this.audio.muted = false;

    this.station = readJsonLS(LS_LAST_KEY, null);
    this.playlist = [];
    this.status = 'idle'; // idle | loading | playing | paused | reconnecting | error
    this.errorText = '';
    this.playNonce = 0;
    this.switching = false;
    this.retryCount = 0;
    this.retryTimer = null;
    this.stallWatchdog = null;
    this.lastObservedTime = -1;
    this.sleepUntil = null;
    this.sleepInterval = null;
    this.wakeLock = null;
    this.wakeLockActive = false;
    this.listenSeconds = 0;
    this.listenTick = null;
    this.listeners = new Set();

    this.bindAudioEvents();
    this.bindVisibilityEvents();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    const snap = this.getState();
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch {}
    });
  }

  getState() {
    const sleepRemainingMin = this.sleepUntil
      ? Math.max(0, Math.ceil((this.sleepUntil - Date.now()) / 60000))
      : 0;
    return {
      station: this.station,
      playlist: this.playlist,
      status: this.status,
      errorText: this.errorText,
      volume: this.volume,
      sleepRemainingMin,
      wakeLockActive: this.wakeLockActive,
      listenSeconds: this.listenSeconds,
      isPlaying: this.status === 'playing' || this.status === 'loading' || this.status === 'reconnecting',
    };
  }

  getLocalFavorites() {
    return readJsonLS(LS_FAVS_KEY, []);
  }

  saveLocalFavorites(list) {
    if (Array.isArray(list)) {
      writeJsonLS(LS_FAVS_KEY, list.slice(0, 60));
    }
  }

  setPlaylist(list) {
    if (Array.isArray(list) && list.length > 0) {
      this.playlist = list;
    }
  }

  clearTimers() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.stallWatchdog) {
      clearTimeout(this.stallWatchdog);
      this.stallWatchdog = null;
    }
  }

  startListenCounter() {
    if (this.listenTick) return;
    this.listenTick = setInterval(() => {
      if (this.status === 'playing' && !this.audio.paused) {
        this.listenSeconds += 1;
        if (this.listenSeconds % 5 === 0) this.emit();
      }
    }, 1000);
  }

  stopListenCounter() {
    if (this.listenTick) {
      clearInterval(this.listenTick);
      this.listenTick = null;
    }
  }

  armStallWatchdog(expectedNonce) {
    if (this.stallWatchdog) clearTimeout(this.stallWatchdog);
    this.lastObservedTime = this.audio.currentTime;
    this.stallWatchdog = setTimeout(() => {
      this.stallWatchdog = null;
      if (expectedNonce !== this.playNonce) return;
      if (this.status !== 'playing' && this.status !== 'loading') return;
      if (this.audio.paused) return;
      // Solo reconectar si realmente lleva 12 segundos congelado sin avanzar
      if (Math.abs(this.audio.currentTime - this.lastObservedTime) < 0.05) {
        this.scheduleReconnect(expectedNonce);
      }
    }, 12000);
  }

  bindAudioEvents() {
    this.audio.addEventListener('playing', () => {
      this.switching = false;
      this.clearTimers();
      this.retryCount = 0;
      this.status = 'playing';
      this.errorText = '';
      this.startListenCounter();
      this.updateMediaSession('playing');
      this.emit();
    });

    this.audio.addEventListener('waiting', () => {
      if (this.switching) return;
      if (this.status === 'playing') {
        this.status = 'loading';
        this.emit();
        this.armStallWatchdog(this.playNonce);
      }
    });

    this.audio.addEventListener('stalled', () => {
      if (this.switching) return;
      if (this.status === 'playing' || this.status === 'loading') {
        // En streams en vivo Chrome dispara `stalled` seguido; nunca cortar de inmediato, usar watchdog 12s
        this.armStallWatchdog(this.playNonce);
      }
    });

    this.audio.addEventListener('pause', () => {
      if (this.switching) return;
      this.stopListenCounter();
      if (this.status === 'playing') {
        this.status = 'paused';
        this.updateMediaSession('paused');
        this.emit();
      }
    });

    this.audio.addEventListener('error', () => {
      if (this.switching) return;
      if (this.status === 'idle' || this.status === 'paused' || !this.station) return;
      this.scheduleReconnect(this.playNonce);
    });
  }

  bindVisibilityEvents() {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.wakeLockActive && !this.wakeLock) {
        this.enableWakeLock().catch(() => {});
      }
    });
  }

  scheduleReconnect(expectedNonce) {
    if (expectedNonce !== this.playNonce) return;
    this.clearTimers();
    if (!this.station) return;

    if (this.retryCount >= 3) {
      this.status = 'error';
      this.errorText = 'Esta emisora no responde o el formato no es compatible. Probá otra radio.';
      this.stopListenCounter();
      this.updateMediaSession('paused');
      this.emit();
      return;
    }

    this.retryCount += 1;
    this.status = 'reconnecting';
    this.errorText = `Reconectando señal (${this.retryCount}/3)...`;
    this.emit();

    this.retryTimer = setTimeout(() => {
      if (expectedNonce !== this.playNonce || !this.station || this.status !== 'reconnecting') return;
      try {
        this.switching = true;
        this.audio.src = this.station.streamUrl;
        this.audio.muted = false;
        this.audio.volume = this.volume;
        const p = this.audio.play();
        this.switching = false;
        if (p && typeof p.catch === 'function') {
          p.catch((err) => {
            if (expectedNonce !== this.playNonce || err?.name === 'AbortError') return;
            this.scheduleReconnect(expectedNonce);
          });
        }
      } catch {
        this.switching = false;
        this.scheduleReconnect(expectedNonce);
      }
    }, this.retryCount * 2000);
  }

  updateMediaSession(playbackState) {
    try {
      if (!('mediaSession' in navigator) || !this.station) return;
      const st = this.station;
      const artUrl = st.favicon && /^https:\/\//i.test(st.favicon)
        ? st.favicon
        : `${window.location.origin}/icon.png`;

      navigator.mediaSession.metadata = new MediaMetadata({
        title: st.name || 'F3nix Radio',
        artist: `${countryFlag(st.countryCode)} ${st.country || st.countryCode || 'Mundial'} · F3nix Radio`,
        album: st.tags ? st.tags.split(',')[0].trim() : 'En vivo',
        artwork: [
          { src: artUrl, sizes: '192x192', type: 'image/png' },
          { src: `${window.location.origin}/icon.png`, sizes: '512x512', type: 'image/png' },
        ],
      });
      navigator.mediaSession.playbackState = playbackState;

      navigator.mediaSession.setActionHandler('play', () => this.resume());
      navigator.mediaSession.setActionHandler('pause', () => this.pause());
      navigator.mediaSession.setActionHandler('stop', () => this.stop());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.prev());
      navigator.mediaSession.setActionHandler('nexttrack', () => this.next());
    } catch {}
  }

  play(station, list = null) {
    if (!station || !station.streamUrl) return Promise.resolve();
    if (Array.isArray(list) && list.length) {
      this.playlist = list;
    }

    const nonce = ++this.playNonce;
    this.clearTimers();
    this.retryCount = 0;
    this.switching = true;

    try {
      this.audio.pause();
    } catch {}

    this.station = station;
    writeJsonLS(LS_LAST_KEY, station);
    this.status = 'loading';
    this.errorText = '';
    this.updateMediaSession('playing');
    this.emit();

    try {
      this.audio.muted = false;
      this.audio.volume = this.volume;
      this.audio.src = station.streamUrl;
      const playPromise = this.audio.play();
      this.switching = false;
      this.armStallWatchdog(nonce);

      if (playPromise && typeof playPromise.then === 'function') {
        return playPromise.catch((err) => {
          if (nonce !== this.playNonce || err?.name === 'AbortError') return;
          if (err?.name === 'NotAllowedError') {
            this.clearTimers();
            this.status = 'paused';
            this.errorText = 'Tocá el botón ▶ grande para activar el sonido.';
            this.emit();
          } else {
            this.scheduleReconnect(nonce);
          }
        });
      }
      return Promise.resolve();
    } catch {
      this.switching = false;
      this.scheduleReconnect(nonce);
      return Promise.resolve();
    }
  }

  resume() {
    if (!this.station) {
      if (this.playlist[0]) return this.play(this.playlist[0]);
      return Promise.resolve();
    }
    return this.play(this.station);
  }

  pause() {
    this.playNonce += 1;
    this.clearTimers();
    this.stopListenCounter();
    this.switching = true;
    try {
      this.audio.pause();
    } catch {}
    this.switching = false;
    this.status = 'paused';
    this.errorText = '';
    this.updateMediaSession('paused');
    this.emit();
  }

  stop() {
    this.playNonce += 1;
    this.clearTimers();
    this.stopListenCounter();
    this.clearSleepTimer();
    this.switching = true;
    try {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    } catch {}
    this.switching = false;
    this.status = 'idle';
    this.errorText = '';
    try {
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
    } catch {}
    this.emit();
  }

  togglePlayPause() {
    if (this.status === 'playing' || this.status === 'loading' || this.status === 'reconnecting') {
      this.pause();
    } else {
      this.resume();
    }
  }

  step(delta) {
    const list = this.playlist.length ? this.playlist : this.getLocalFavorites();
    if (!list.length) return;
    const idx = this.station ? list.findIndex((s) => s.uuid === this.station.uuid) : -1;
    const nextIdx = idx < 0 ? 0 : (idx + delta + list.length) % list.length;
    this.play(list[nextIdx], list);
  }

  next() {
    this.step(1);
  }

  prev() {
    this.step(-1);
  }

  setVolume(v) {
    const clamped = Math.max(0, Math.min(1, Number(v)));
    this.volume = clamped;
    this.audio.muted = clamped <= 0;
    this.audio.volume = clamped;
    try {
      localStorage.setItem(LS_VOL_KEY, String(clamped));
    } catch {}
    this.emit();
  }

  setSleepTimer(minutes) {
    this.clearSleepTimer();
    const mins = Number(minutes || 0);
    if (mins <= 0) {
      this.emit();
      return;
    }
    this.sleepUntil = Date.now() + mins * 60 * 1000;
    this.sleepInterval = setInterval(() => {
      if (!this.sleepUntil) return;
      if (Date.now() >= this.sleepUntil) {
        this.clearSleepTimer();
        this.pause();
      } else {
        this.emit();
      }
    }, 15000);
    this.emit();
  }

  clearSleepTimer() {
    if (this.sleepInterval) {
      clearInterval(this.sleepInterval);
      this.sleepInterval = null;
    }
    this.sleepUntil = null;
  }

  async enableWakeLock() {
    try {
      if (!('wakeLock' in navigator)) return false;
      this.wakeLock = await navigator.wakeLock.request('screen');
      this.wakeLockActive = true;
      this.wakeLock.addEventListener('release', () => {
        this.wakeLock = null;
        this.emit();
      });
      this.emit();
      return true;
    } catch {
      this.wakeLockActive = false;
      this.emit();
      return false;
    }
  }

  async disableWakeLock() {
    this.wakeLockActive = false;
    try {
      if (this.wakeLock) await this.wakeLock.release();
    } catch {}
    this.wakeLock = null;
    this.emit();
  }

  async toggleWakeLock() {
    if (this.wakeLockActive) {
      await this.disableWakeLock();
      return false;
    }
    return this.enableWakeLock();
  }
}

export const radioEngine = new RadioEngine();
