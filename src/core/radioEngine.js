/**
 * Motor global persistente de audio para F3nix Radio (compartido entre F3nix Hub y Modo Auto PWA).
 * - Un único <audio> singleton: la radio sigue sonando al navegar entre las 8 apps del Hub.
 * - Media Session API completa (pantalla bloqueada, estéreo Bluetooth del auto y botones del volante).
 * - Reconexión automática ante cortes de señal (túneles / cambio Wi-Fi <-> 4G).
 * - Wake Lock opcional (pantalla siempre encendida en soporte de auto) + Sleep Timer.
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

class RadioEngine {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'none';
    this.audio.setAttribute('playsinline', '');

    const savedVol = Number(localStorage.getItem(LS_VOL_KEY));
    this.volume = Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1 ? savedVol : 0.9;
    this.audio.volume = this.volume;

    this.station = readJsonLS(LS_LAST_KEY, null);
    this.playlist = [];
    this.status = 'idle'; // idle | loading | playing | paused | reconnecting | error
    this.errorText = '';
    this.retryCount = 0;
    this.retryTimer = null;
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

  clearRetry() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  startListenCounter() {
    if (this.listenTick) return;
    this.listenTick = setInterval(() => {
      if (this.status === 'playing') {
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

  bindAudioEvents() {
    this.audio.addEventListener('playing', () => {
      this.clearRetry();
      this.retryCount = 0;
      this.status = 'playing';
      this.errorText = '';
      this.startListenCounter();
      this.updateMediaSession('playing');
      this.emit();
    });

    this.audio.addEventListener('waiting', () => {
      if (this.status === 'playing') {
        this.status = 'loading';
        this.emit();
      }
    });

    this.audio.addEventListener('pause', () => {
      this.stopListenCounter();
      if (this.status !== 'idle' && this.status !== 'reconnecting' && this.status !== 'error') {
        this.status = 'paused';
        this.updateMediaSession('paused');
        this.emit();
      }
    });

    this.audio.addEventListener('error', () => {
      if (this.status === 'idle' || this.status === 'paused' || !this.station) return;
      this.scheduleReconnect();
    });

    this.audio.addEventListener('stalled', () => {
      if (this.status === 'playing' && this.station) {
        this.scheduleReconnect();
      }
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

  scheduleReconnect() {
    this.clearRetry();
    if (!this.station) return;

    if (this.retryCount >= 3) {
      this.status = 'error';
      this.errorText = 'Esta emisora no responde ahora. Probá otra de la lista.';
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
      if (!this.station || this.status !== 'reconnecting') return;
      try {
        this.audio.src = this.station.streamUrl;
        this.audio.load();
        const p = this.audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => this.scheduleReconnect());
        }
      } catch {
        this.scheduleReconnect();
      }
    }, this.retryCount * 2200);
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

  async play(station, list = null) {
    if (!station || !station.streamUrl) return;
    if (Array.isArray(list) && list.length) {
      this.playlist = list;
    }
    this.clearRetry();
    this.retryCount = 0;
    this.station = station;
    writeJsonLS(LS_LAST_KEY, station);
    this.status = 'loading';
    this.errorText = '';
    this.updateMediaSession('playing');
    this.emit();

    try {
      this.audio.pause();
      this.audio.src = station.streamUrl;
      this.audio.volume = this.volume;
      this.audio.load();
      await this.audio.play();
    } catch (err) {
      // Autoplay policy o error momentáneo del stream
      if (err?.name === 'NotAllowedError') {
        this.status = 'paused';
        this.errorText = 'Tocá ▶ para iniciar el sonido.';
        this.emit();
      } else {
        this.scheduleReconnect();
      }
    }
  }

  async resume() {
    if (!this.station) {
      if (this.playlist[0]) return this.play(this.playlist[0]);
      return;
    }
    return this.play(this.station);
  }

  pause() {
    this.clearRetry();
    this.stopListenCounter();
    try {
      this.audio.pause();
    } catch {}
    this.status = 'paused';
    this.errorText = '';
    this.updateMediaSession('paused');
    this.emit();
  }

  stop() {
    this.clearRetry();
    this.stopListenCounter();
    this.clearSleepTimer();
    try {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    } catch {}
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
