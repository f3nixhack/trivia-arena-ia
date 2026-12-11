/**
 * F3nix Radio — Modo Auto Standalone PWA (/radio.html)
 * Optimizado para Chrome / Safari en el auto:
 * - Segundo plano real con pantalla apagada y sobre Google Maps / Waze
 * - Media Session API completa (estéreo Bluetooth del auto + botones del volante + pantalla bloqueada)
 * - Botones gigantes de alto contraste para tocar con seguridad
 * - Wake Lock opcional (pantalla siempre encendida en soporte) + Sleep Timer + reconexión automática
 */
import { radioEngine, countryFlag } from './core/radioEngine.js';
import { escapeHTML } from './core/utils.js';

const QUICK_COUNTRIES = [
  { code: 'AR', flag: '🇦🇷', label: 'AR' },
  { code: 'UY', flag: '🇺🇾', label: 'UY' },
  { code: 'CL', flag: '🇨🇱', label: 'CL' },
  { code: 'MX', flag: '🇲🇽', label: 'MX' },
  { code: 'ES', flag: '🇪🇸', label: 'ES' },
  { code: 'CO', flag: '🇨🇴', label: 'CO' },
  { code: 'BR', flag: '🇧🇷', label: 'BR' },
  { code: 'US', flag: '🇺🇸', label: 'US' },
  { code: 'IT', flag: '🇮🇹', label: 'IT' },
  { code: 'ALL', flag: '🌍', label: 'TOP' },
];

const SLEEP_STEPS = [0, 15, 30, 60];

const root = document.getElementById('car-radio-root');
const params = new URLSearchParams(window.location.search);

let selectedCountry = (params.get('country') || localStorage.getItem('f3nix_radio_country') || 'AR').toUpperCase();
let stations = [];
let favorites = radioEngine.getLocalFavorites();
let viewMode = favorites.length > 0 && !params.get('country') ? 'favs' : 'dial';
let loading = true;
let sleepIdx = 0;
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  render();
});

function isFav(uuid) {
  return favorites.some((f) => f.uuid === uuid);
}

function toggleLocalFavorite(st) {
  if (!st?.uuid) return;
  if (isFav(st.uuid)) {
    favorites = favorites.filter((f) => f.uuid !== st.uuid);
  } else {
    favorites = [st, ...favorites].slice(0, 40);
  }
  radioEngine.saveLocalFavorites(favorites);
  render();
}

async function loadCountryStations() {
  loading = true;
  render();
  try {
    const res = await fetch(
      `/api/radio/stations?country=${encodeURIComponent(selectedCountry)}&limit=24`
    );
    const data = await res.json();
    stations = data.stations || [];
    radioEngine.setPlaylist(stations);
  } catch {
    stations = [];
  } finally {
    loading = false;
    render();
  }
}

async function bootStationFromUrl() {
  const targetId = params.get('id');
  if (!targetId) return;
  try {
    const res = await fetch(`/api/radio/station/${encodeURIComponent(targetId)}`);
    const data = await res.json();
    if (data.ok && data.station) {
      radioEngine.play(data.station, stations.length ? stations : [data.station]);
    }
  } catch {}
}

function render() {
  const rs = radioEngine.getState();
  const st = rs.station;
  const listToShow = viewMode === 'favs' ? favorites : stations;

  const statusText =
    rs.status === 'playing'
      ? '● EN VIVO · Segundo plano activo'
      : rs.status === 'loading'
        ? 'Sintonizando señal...'
        : rs.status === 'reconnecting'
          ? rs.errorText || 'Reconectando señal...'
          : rs.status === 'error'
            ? rs.errorText || 'Emisora sin señal'
            : rs.status === 'paused'
              ? rs.errorText || 'En pausa · Tocá ▶ para arrancar'
              : 'Elegí una radio para escuchar en el auto';

  root.innerHTML = `
    <!-- Cabecera Modo Auto -->
    <header class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2.5 min-w-0">
        <img src="/icon.png" alt="F3nix Radio" class="w-10 h-10 rounded-xl border border-rose-400/40 object-cover shrink-0" />
        <div class="min-w-0">
          <h1 class="font-display text-base font-extrabold text-white leading-none flex items-center gap-1.5">
            <span>F3nix Radio</span>
            <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 border border-sky-400/40">
              🚗 AUTO
            </span>
          </h1>
          <p class="text-[11px] text-slate-400 mt-1 truncate">Bluetooth · Pantalla apagada · Volante</p>
        </div>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        ${
          deferredInstallPrompt
            ? `<button id="car-install-btn" type="button"
                class="px-2.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[11px] font-extrabold">
                📲 Instalar
              </button>`
            : ''
        }
        <a href="https://t.me/F3nixBot/jugar?startapp=radio"
          class="px-2.5 py-2 rounded-xl glass-subtle text-[11px] font-bold text-slate-300 hover:text-white">
          Telegram ↗
        </a>
      </div>
    </header>

    <!-- CONSOLA GIGANTE ESTILO TABLERO DE AUTO -->
    <section class="glass-radio rounded-3xl p-5 space-y-4">
      <div class="text-center space-y-1.5">
        <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-tg-bg/80 border border-white/10 text-[11px] font-extrabold ${
          rs.status === 'playing' ? 'text-emerald-300' : 'text-amber-200'
        }">
          <span>${statusText}</span>
        </div>

        <h2 class="font-display text-2xl font-extrabold text-white leading-tight line-clamp-2 pt-1">
          ${st ? `${countryFlag(st.countryCode)} ${escapeHTML(st.name)}` : 'F3nix Radio Mundial'}
        </h2>
        <p class="text-xs text-rose-100/80">
          ${st ? `${escapeHTML(st.country || st.countryCode)} · ${st.codec || 'MP3'} ${st.bitrate || 128}k` : 'Tocá cualquier emisora abajo para sintonizar'}
        </p>
      </div>

      <!-- Botones Gigantes para Conducir Seguro -->
      <div class="grid grid-cols-3 gap-3 items-center pt-1">
        <button id="car-prev-btn" type="button" aria-label="Emisora anterior"
          class="h-16 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-2xl text-white font-black flex items-center justify-center active:scale-95 transition">
          ⏮
        </button>
        <button id="car-play-btn" type="button" aria-label="Reproducir o Pausar"
          class="btn-hero-radio h-20 rounded-3xl text-3xl text-white font-black flex items-center justify-center active:scale-95 transition">
          ${rs.isPlaying ? '⏸' : '▶'}
        </button>
        <button id="car-next-btn" type="button" aria-label="Emisora siguiente"
          class="h-16 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-2xl text-white font-black flex items-center justify-center active:scale-95 transition">
          ⏭
        </button>
      </div>

      <!-- Volumen -->
      <div class="flex items-center gap-3 px-1">
        <span class="text-sm text-slate-300 shrink-0">🔊</span>
        <input id="car-vol-slider" type="range" min="0" max="1" step="0.05" value="${rs.volume}"
          class="flex-1 accent-rose-400 h-2 bg-white/15 rounded-lg cursor-pointer" />
        <span class="text-xs font-black text-slate-300 tabular-nums w-9 text-right">${Math.round(rs.volume * 100)}%</span>
      </div>

      <!-- Controles rápidos del tablero: Wake Lock, Favorita, Sleep Timer -->
      <div class="grid grid-cols-3 gap-2">
        <button id="car-wakelock-btn" type="button"
          class="py-2.5 px-2 rounded-xl border text-[11px] font-extrabold transition active:scale-95 ${
            rs.wakeLockActive
              ? 'bg-emerald-500/25 border-emerald-400/55 text-emerald-200'
              : 'bg-tg-bg/75 border-white/10 text-slate-300'
          }">
          🔆 ${rs.wakeLockActive ? 'Pantalla ON' : 'Mantener ON'}
        </button>
        <button id="car-fav-btn" type="button" ${!st ? 'disabled' : ''}
          class="py-2.5 px-2 rounded-xl border text-[11px] font-extrabold transition active:scale-95 disabled:opacity-35 ${
            st && isFav(st.uuid)
              ? 'bg-amber-500/25 border-amber-400/55 text-amber-200'
              : 'bg-tg-bg/75 border-white/10 text-slate-300'
          }">
          ${st && isFav(st.uuid) ? '★ Guardada' : '☆ Favorita'}
        </button>
        <button id="car-sleep-btn" type="button"
          class="py-2.5 px-2 rounded-xl border text-[11px] font-extrabold transition active:scale-95 ${
            rs.sleepRemainingMin > 0
              ? 'bg-sky-500/25 border-sky-400/55 text-sky-200'
              : 'bg-tg-bg/75 border-white/10 text-slate-300'
          }">
          ⏱ ${rs.sleepRemainingMin > 0 ? `${rs.sleepRemainingMin} min` : 'Timer Off'}
        </button>
      </div>
    </section>

    <!-- Selector Dial / Favoritas -->
    <div class="grid grid-cols-2 gap-2">
      <button id="car-tab-dial" type="button"
        class="py-2.5 rounded-2xl text-xs font-extrabold transition ${
          viewMode === 'dial'
            ? 'bg-rose-500/25 text-rose-100 border border-rose-400/50'
            : 'glass-subtle text-slate-400'
        }">
        🌍 Dial por País
      </button>
      <button id="car-tab-favs" type="button"
        class="py-2.5 rounded-2xl text-xs font-extrabold transition ${
          viewMode === 'favs'
            ? 'bg-amber-500/25 text-amber-100 border border-amber-400/50'
            : 'glass-subtle text-slate-400'
        }">
        ★ Favoritas (${favorites.length})
      </button>
    </div>

    ${
      viewMode === 'dial'
        ? `
      <div class="grid grid-cols-5 gap-1.5">
        ${QUICK_COUNTRIES.map(
          (c) => `
          <button type="button" data-car-country="${c.code}"
            class="py-2 rounded-xl text-center text-xs font-extrabold transition active:scale-95 ${
              selectedCountry === c.code
                ? 'bg-rose-500/25 border border-rose-400/55 text-white'
                : 'glass-subtle text-slate-300'
            }">
            ${c.flag} ${c.label}
          </button>
        `
        ).join('')}
      </div>
    `
        : ''
    }

    <!-- Grilla grande de Emisoras (fácil de tocar en soporte de auto) -->
    <section class="grid grid-cols-2 gap-2 pb-6">
      ${
        loading && viewMode === 'dial'
          ? '<div class="col-span-2 glass-card rounded-2xl p-6 text-center text-xs text-slate-300">Cargando emisoras...</div>'
          : !listToShow.length
            ? '<div class="col-span-2 glass-card rounded-2xl p-6 text-center text-xs text-slate-400">Sin emisoras en esta vista. Tocá ☆ en una radio para guardarla acá.</div>'
            : listToShow
                .map((item) => {
                  const active = st?.uuid === item.uuid;
                  return `
                  <button type="button" data-car-play="${escapeHTML(item.uuid)}"
                    class="p-3.5 rounded-2xl border text-left transition active:scale-95 space-y-1 ${
                      active
                        ? 'bg-rose-500/25 border-rose-400/65 shadow-lg'
                        : 'glass-card border-white/10 hover:bg-tg-card-hover'
                    }">
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-base">${countryFlag(item.countryCode)}</span>
                      <span class="text-[10px] font-black ${active ? 'text-rose-200' : 'text-slate-500'}">
                        ${active && rs.isPlaying ? '● LIVE' : `${item.bitrate || 128}k`}
                      </span>
                    </div>
                    <p class="font-display text-xs font-extrabold text-white leading-snug line-clamp-2">
                      ${escapeHTML(item.name)}
                    </p>
                  </button>
                `;
                })
                .join('')
      }
    </section>
  `;

  root.querySelector('#car-install-btn')?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    render();
  });

  root.querySelector('#car-play-btn')?.addEventListener('click', () => {
    if (!radioEngine.getState().station && listToShow.length) {
      radioEngine.play(listToShow[0], listToShow);
    } else {
      radioEngine.togglePlayPause();
    }
  });
  root.querySelector('#car-prev-btn')?.addEventListener('click', () => radioEngine.prev());
  root.querySelector('#car-next-btn')?.addEventListener('click', () => radioEngine.next());
  root.querySelector('#car-vol-slider')?.addEventListener('input', (e) => radioEngine.setVolume(e.target.value));
  root.querySelector('#car-wakelock-btn')?.addEventListener('click', () => radioEngine.toggleWakeLock());
  root.querySelector('#car-fav-btn')?.addEventListener('click', () => toggleLocalFavorite(st));
  root.querySelector('#car-sleep-btn')?.addEventListener('click', () => {
    sleepIdx = (sleepIdx + 1) % SLEEP_STEPS.length;
    radioEngine.setSleepTimer(SLEEP_STEPS[sleepIdx]);
  });

  root.querySelector('#car-tab-dial')?.addEventListener('click', () => {
    viewMode = 'dial';
    render();
  });
  root.querySelector('#car-tab-favs')?.addEventListener('click', () => {
    viewMode = 'favs';
    if (favorites.length) radioEngine.setPlaylist(favorites);
    render();
  });

  root.querySelectorAll('[data-car-country]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedCountry = btn.dataset.carCountry;
      localStorage.setItem('f3nix_radio_country', selectedCountry);
      loadCountryStations();
    });
  });

  const map = new Map(listToShow.map((s) => [s.uuid, s]));
  root.querySelectorAll('[data-car-play]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const picked = map.get(btn.dataset.carPlay);
      if (!picked) return;
      if (st?.uuid === picked.uuid && rs.isPlaying) {
        radioEngine.pause();
      } else {
        radioEngine.play(picked, listToShow);
      }
    });
  });
}

radioEngine.subscribe(render);
render();
loadCountryStations().then(bootStationFromUrl);
