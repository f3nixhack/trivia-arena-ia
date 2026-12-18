/**
 * Módulo #8 de F3nix Hub: 📻 F3nix Radio (Radios Online Mundiales + Modo Auto Segundo Plano).
 * - Dial mundial por país y género ($0 vía Radio Browser API + filtro HTTPS activo).
 * - Sigue sonando al cambiar a cualquier otra app del Hub mediante radioEngine + barra flotante.
 * - Botón "🚗 Modo Auto" abre /radio.html en Chrome/Safari con segundo plano real, pantalla apagada y MediaSession.
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { escapeHTML } from '../../core/utils.js';
import { radioEngine, countryFlag } from '../../core/radioEngine.js';
import { attachDoubleRewardButton, renderProBannerHtml, bindShopTriggers } from '../../core/monetize.js';
import {
  triggerHaptic,
  buildAppShareUrl,
  shareViaTelegram,
  openExternalBrowserUrl,
  copyToClipboard,
} from '../../telegram.js';

const DEFAULT_COUNTRIES = [
  { code: 'AR', flag: '🇦🇷', name: 'Argentina' },
  { code: 'UY', flag: '🇺🇾', name: 'Uruguay' },
  { code: 'CL', flag: '🇨🇱', name: 'Chile' },
  { code: 'MX', flag: '🇲🇽', name: 'México' },
  { code: 'ES', flag: '🇪🇸', name: 'España' },
  { code: 'CO', flag: '🇨🇴', name: 'Colombia' },
  { code: 'PE', flag: '🇵🇪', name: 'Perú' },
  { code: 'BR', flag: '🇧🇷', name: 'Brasil' },
  { code: 'US', flag: '🇺🇸', name: 'EE.UU.' },
  { code: 'GB', flag: '🇬🇧', name: 'R. Unido' },
  { code: 'IT', flag: '🇮🇹', name: 'Italia' },
  { code: 'FR', flag: '🇫🇷', name: 'Francia' },
  { code: 'DE', flag: '🇩🇪', name: 'Alemania' },
  { code: 'JP', flag: '🇯🇵', name: 'Japón' },
];

const DEFAULT_GENRES = [
  { id: '', label: '🔥 Top' },
  { id: 'rock', label: '🎸 Rock' },
  { id: 'pop', label: '🎵 Pop' },
  { id: 'news', label: '📰 Noticias' },
  { id: 'cumbia', label: '💃 Cumbia' },
  { id: '80s', label: '📼 80s/90s' },
  { id: 'electronic', label: '🎧 Electro' },
  { id: 'jazz', label: '🎷 Chill' },
  { id: 'sport', label: '⚽ Deportes' },
];

const SLEEP_STEPS = [0, 15, 30, 60];
const LISTEN_BONUS_SECS = 60;

export function mountRadioApp(container, ctx, { initialStationId = null } = {}) {
  let activeTab = 'explore'; // explore | favorites | global
  let selectedCountry = localStorage.getItem('f3nix_radio_country') || 'AR';
  let selectedGenre = '';
  let searchQuery = '';
  let countries = DEFAULT_COUNTRIES;
  let moreCountryCodes = [];
  let genres = DEFAULT_GENRES;
  let stations = [];
  let favorites = radioEngine.getLocalFavorites();
  let loadingList = true;
  let sleepIdx = 0;
  let unmounted = false;
  let searchTimer = null;

  function isFav(uuid) {
    return favorites.some((f) => f.uuid === uuid);
  }

  function buildCarModeUrl() {
    const st = radioEngine.getState().station;
    const url = new URL('/radio.html', window.location.origin);
    if (st?.uuid) url.searchParams.set('id', st.uuid);
    url.searchParams.set('country', selectedCountry === 'ALL' ? 'AR' : selectedCountry);
    url.searchParams.set('autostart', '1');
    return url.toString();
  }

  function renderConsole() {
    const rs = radioEngine.getState();
    const st = rs.station;
    const p = ctx.state.profile || {};
    const consoleEl = container.querySelector('#radio-console-card');
    if (!consoleEl) return;

    const statusBadge =
      rs.status === 'playing'
        ? '<span class="inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-500 text-white"><span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>EN VIVO</span>'
        : rs.status === 'loading' || rs.status === 'reconnecting'
          ? `<span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-400/40">${rs.status === 'reconnecting' ? 'RECONECTANDO' : 'SINTONIZANDO'}</span>`
          : rs.status === 'error'
            ? '<span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/40">SIN SEÑAL</span>'
            : '<span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-white/10 text-slate-300">LISTA PARA TOCAR</span>';

    const bonusClaimed = Boolean(p.radioBonusClaimedToday);
    const secs = rs.listenSeconds || 0;
    const bonusReady = !bonusClaimed && secs >= LISTEN_BONUS_SECS;
    const bonusPct = Math.min(100, Math.round((secs / LISTEN_BONUS_SECS) * 100));

    consoleEl.innerHTML = `
      <div class="glass-radio rounded-2xl p-4 space-y-3 relative overflow-hidden">
        <!-- Encabezado Emisora Actual -->
        <div class="flex items-center gap-3">
          <div class="w-14 h-14 rounded-2xl bg-tg-bg/85 border border-rose-400/35 flex items-end justify-center gap-1 pb-3 shrink-0 shadow-lg ${rs.status === 'playing' ? 'eq-playing' : ''}">
            <span class="eq-bar w-1 h-3 bg-rose-400 rounded-full"></span>
            <span class="eq-bar w-1 h-6 bg-amber-300 rounded-full"></span>
            <span class="eq-bar w-1 h-4 bg-pink-400 rounded-full"></span>
            <span class="eq-bar w-1 h-5 bg-sky-300 rounded-full"></span>
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${statusBadge}
              ${st ? `<span class="text-[10px] font-bold text-slate-300">${countryFlag(st.countryCode)} ${escapeHTML(st.country || st.countryCode)}</span>` : ''}
            </div>
            <h2 class="font-display text-base font-extrabold text-white truncate mt-1 leading-tight">
              ${st ? escapeHTML(st.name) : 'Elegí una emisora abajo'}
            </h2>
            <p class="text-[11px] text-rose-100/75 truncate mt-0.5">
              ${
                rs.errorText
                  ? escapeHTML(rs.errorText)
                  : st
                    ? `${st.codec || 'MP3'} · ${st.bitrate || 128} kbps${st.tags ? ` · ${escapeHTML(st.tags)}` : ''}`
                    : 'Más de 40.000 radios del mundo en vivo'
              }
            </p>
          </div>
        </div>

        <!-- Controles Principales -->
        <div class="flex items-center justify-between gap-2 pt-0.5">
          <button id="rad-fav-current" type="button" ${!st ? 'disabled' : ''} aria-label="Favorita"
            class="w-10 h-10 rounded-xl glass-subtle hover:bg-tg-card-hover text-base flex items-center justify-center transition active:scale-90 disabled:opacity-35 ${st && isFav(st.uuid) ? 'text-amber-300 border border-amber-400/45' : 'text-slate-300'}">
            ${st && isFav(st.uuid) ? '★' : '☆'}
          </button>

          <div class="flex items-center gap-2">
            <button id="rad-prev-btn" type="button" aria-label="Anterior"
              class="w-11 h-11 rounded-xl glass-subtle hover:bg-tg-card-hover text-white text-sm font-black flex items-center justify-center active:scale-90 transition">
              ⏮
            </button>
            <button id="rad-play-btn" type="button" aria-label="Reproducir o Pausar"
              class="btn-hero-radio w-14 h-14 rounded-2xl text-white text-xl font-black flex items-center justify-center active:scale-95 transition">
              ${rs.isPlaying ? '⏸' : '▶'}
            </button>
            <button id="rad-next-btn" type="button" aria-label="Siguiente"
              class="w-11 h-11 rounded-xl glass-subtle hover:bg-tg-card-hover text-white text-sm font-black flex items-center justify-center active:scale-90 transition">
              ⏭
            </button>
          </div>

          <button id="rad-share-current" type="button" ${!st ? 'disabled' : ''} aria-label="Compartir radio"
            class="w-10 h-10 rounded-xl glass-subtle hover:bg-tg-card-hover text-base text-slate-200 flex items-center justify-center transition active:scale-90 disabled:opacity-35">
            📡
          </button>
        </div>

        <!-- Volumen + Sleep Timer -->
        <div class="flex items-center gap-2.5 pt-0.5">
          <span class="text-xs text-slate-300 shrink-0">🔊</span>
          <input id="rad-vol-slider" type="range" min="0" max="1" step="0.05" value="${rs.volume}"
            class="flex-1 accent-rose-400 h-1.5 bg-white/15 rounded-lg cursor-pointer" />
          <button id="rad-sleep-btn" type="button"
            class="px-2.5 py-1 rounded-lg bg-tg-bg/80 border ${rs.sleepRemainingMin > 0 ? 'border-amber-400/50 text-amber-200' : 'border-white/10 text-slate-300'} text-[10px] font-extrabold shrink-0">
            ⏱ ${rs.sleepRemainingMin > 0 ? `${rs.sleepRemainingMin}m` : 'Timer'}
          </button>
        </div>

        <!-- BOTÓN ESTRELLA: MODO AUTO (SEGUNDO PLANO REAL + PANTALLA APAGADA + VOLANTE) -->
        <button id="rad-car-mode-btn" type="button"
          class="w-full py-3 px-3.5 rounded-xl bg-gradient-to-r from-sky-500/25 via-indigo-500/25 to-rose-500/25 hover:brightness-115 border border-sky-400/45 text-left flex items-center justify-between gap-2.5 transition active:scale-[0.985]">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="text-xl shrink-0">🚗</span>
            <div class="min-w-0">
              <p class="font-display text-xs font-extrabold text-white leading-tight">
                Modo Auto · Segundo Plano Real
              </p>
              <p class="text-[10px] text-sky-100/85 truncate mt-0.5">
                Pantalla apagada, Waze, Bluetooth y botones del volante
              </p>
            </div>
          </div>
          <span class="px-2.5 py-1 rounded-lg bg-sky-400 text-slate-950 text-[10px] font-black shrink-0">
            Abrir ↗
          </span>
        </button>

        <!-- Bono de Escucha Diario (+40 ⚡ Coins, sin cortar jamás el audio) -->
        ${
          !bonusClaimed
            ? `
          <div class="rounded-xl bg-tg-bg/75 border border-white/8 p-2.5 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] font-extrabold text-amber-200">
                ${bonusReady ? '🎁 ¡Bono diario listo para cobrar!' : `🎧 Escuchá 1 min para ganar +40 ⚡ (${secs}/${LISTEN_BONUS_SECS}s)`}
              </span>
              ${
                bonusReady
                  ? `<button id="rad-claim-bonus-btn" type="button"
                      class="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-[10px] font-black active:scale-95 transition shrink-0">
                      Cobrar +40 ⚡
                    </button>`
                  : `<span class="text-[10px] font-black text-slate-400 tabular-nums">${bonusPct}%</span>`
              }
            </div>
            ${
              !bonusReady
                ? `<div class="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div class="h-full rounded-full bg-gradient-to-r from-rose-400 to-amber-400 transition-all" style="width:${bonusPct}%"></div>
                  </div>`
                : ''
            }
          </div>
        `
            : `<button id="rad-double-bonus-btn" type="button"
                class="hidden w-full py-2 px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-extrabold"></button>`
        }
      </div>
    `;

    consoleEl.querySelector('#rad-play-btn')?.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('medium');
      if (!radioEngine.getState().station && stations.length) {
        radioEngine.play(stations[0], stations);
      } else {
        radioEngine.togglePlayPause();
      }
    });

    consoleEl.querySelector('#rad-prev-btn')?.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('light');
      radioEngine.prev();
    });

    consoleEl.querySelector('#rad-next-btn')?.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('light');
      radioEngine.next();
    });

    consoleEl.querySelector('#rad-vol-slider')?.addEventListener('input', (e) => {
      radioEngine.setVolume(e.target.value);
    });

    consoleEl.querySelector('#rad-sleep-btn')?.addEventListener('click', () => {
      soundEngine.play('click');
      sleepIdx = (sleepIdx + 1) % SLEEP_STEPS.length;
      const mins = SLEEP_STEPS[sleepIdx];
      radioEngine.setSleepTimer(mins);
      ctx.showToast(mins ? `Auto-apagado activado en ${mins} minutos` : 'Timer desactivado', '⏱️');
    });

    consoleEl.querySelector('#rad-fav-current')?.addEventListener('click', () => {
      if (st) handleToggleFavorite(st);
    });

    consoleEl.querySelector('#rad-share-current')?.addEventListener('click', () => {
      if (st) handleShareStation(st);
    });

    consoleEl.querySelector('#rad-car-mode-btn')?.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('medium');
      // Pausamos dentro de Telegram para evitar doble audio al abrir en Chrome/Safari
      if (radioEngine.getState().isPlaying) {
        radioEngine.pause();
      }
      const carUrl = buildCarModeUrl();
      openExternalBrowserUrl(carUrl);
      ctx.showToast('Abriendo Modo Auto en tu navegador (soporte segundo plano)', '🚗');
    });

    consoleEl.querySelector('#rad-claim-bonus-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const res = await api.claimRadioListenBonus();
        if (res.profile) ctx.updateProfile(res.profile);
        soundEngine.play('finish');
        triggerHaptic('success');
        ctx.showToast(res.message || '+40 ⚡ Coins acreditados', '🎁');
        renderConsole();
        const dbl = consoleEl.querySelector('#rad-double-bonus-btn');
        if (dbl && !res.alreadyClaimed) {
          attachDoubleRewardButton(dbl, ctx, { baseCoins: 40 });
        }
      } catch (err) {
        btn.disabled = false;
        ctx.showToast(err.message || 'No se pudo cobrar el bono', '⚠️');
      }
    });
  }

  async function handleShareStation(st) {
    soundEngine.play('click');
    triggerHaptic('medium');
    const shareUrl = buildAppShareUrl({
      startParam: `radio_${st.uuid}`,
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
      fallbackQuery: { app: 'radio', station: st.uuid },
    });
    const text = `📻 Escuchá "${st.name}" (${countryFlag(st.countryCode)} ${st.country || st.countryCode}) en vivo desde F3nix Radio (con Modo Auto) 👇`;
    await copyToClipboard(`${text}\n${shareUrl}`);
    shareViaTelegram({ shareUrl, text });
    ctx.showToast('Enlace de la radio listo para tu grupo', '📡');
  }

  async function handleToggleFavorite(st) {
    soundEngine.play('click');
    triggerHaptic('light');
    try {
      const res = await api.toggleRadioFavorite(st);
      favorites = res.favorites || [];
      radioEngine.saveLocalFavorites(favorites);
      if (res.profile) ctx.updateProfile(res.profile);
      ctx.showToast(res.added ? `★ Guardada: ${st.name}` : 'Quitada de favoritas', res.added ? '★' : '☆');
      renderConsole();
      renderStationsList();
    } catch (err) {
      if (err.code === 'RADIO_FAV_LIMIT') {
        ctx.showToast('Límite de favoritas alcanzado · Sumá +5 viendo 1 anuncio o pasate a PRO', '🎬');
        showFavLimitPrompt();
      } else {
        ctx.showToast(err.message || 'No se pudo guardar favorita', '⚠️');
      }
    }
  }

  function showFavLimitPrompt() {
    const slot = container.querySelector('#rad-fav-upsell');
    if (!slot) return;
    slot.classList.remove('hidden');
    slot.innerHTML = `
      <div class="rounded-2xl border border-amber-400/40 bg-amber-500/12 p-3 space-y-2">
        <p class="text-xs font-extrabold text-amber-200">★ Alcanzaste el límite de favoritas gratis</p>
        <div class="grid grid-cols-2 gap-2">
          <button id="rad-ad-slots-btn" type="button"
            class="py-2 px-2 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[11px] font-extrabold active:scale-95">
            🎬 +5 Favoritas (15s)
          </button>
          <button type="button" data-open-f3nix-shop
            class="py-2 px-2 rounded-xl bg-amber-400/20 border border-amber-400/45 text-amber-200 text-[11px] font-extrabold active:scale-95">
            ⭐ Ilimitadas PRO
          </button>
        </div>
      </div>
    `;
    bindShopTriggers(slot, ctx);
    slot.querySelector('#rad-ad-slots-btn')?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      try {
        await ctx.watchRewardedAd('radio_slots');
        slot.classList.add('hidden');
        renderStationsList();
      } catch (err) {
        e.currentTarget.disabled = false;
        ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
      }
    });
  }

  function renderStationsList() {
    const listWrap = container.querySelector('#rad-list-wrap');
    if (!listWrap) return;

    const currentUuid = radioEngine.getState().station?.uuid || '';
    const isPlaying = radioEngine.getState().isPlaying;
    const p = ctx.state.profile || {};

    if (activeTab === 'favorites') {
      const limitLabel = p.isPro ? '∞ PRO' : `${favorites.length}/${p.radioFavLimit ?? 5}`;
      listWrap.innerHTML = `
        <div class="space-y-2">
          <div class="flex items-center justify-between px-1">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">★ Tus Emisoras Favoritas</span>
            <span class="text-[10px] font-black text-slate-400">${limitLabel}</span>
          </div>
          ${
            !favorites.length
              ? `<div class="glass-card rounded-2xl p-6 text-center space-y-1.5">
                  <p class="text-2xl">📻</p>
                  <p class="text-xs font-bold text-white">Todavía no guardaste favoritas</p>
                  <p class="text-[11px] text-slate-400">Tocá ☆ en cualquier radio para tenerla siempre a mano en el auto.</p>
                </div>`
              : favorites.map((st) => renderStationRowHtml(st, currentUuid, isPlaying)).join('')
          }
          ${
            !p.isPro
              ? `<button id="rad-extra-slots-inline" type="button"
                  class="w-full py-2.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-xs font-extrabold transition">
                  🎬 Sumar +5 espacios para favoritas gratis (anuncio 15s)
                </button>`
              : ''
          }
        </div>
      `;

      listWrap.querySelector('#rad-extra-slots-inline')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        try {
          await ctx.watchRewardedAd('radio_slots');
          renderStationsList();
        } catch (err) {
          e.currentTarget.disabled = false;
          ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
        }
      });
      bindStationRowEvents(listWrap, favorites);
      return;
    }

    if (loadingList) {
      listWrap.innerHTML = `
        <div class="glass-card rounded-2xl p-6 text-center space-y-2">
          <div class="w-8 h-8 mx-auto rounded-full border-2 border-rose-400/25 border-t-rose-400 animate-spin"></div>
          <p class="text-xs font-bold text-slate-300">Sintonizando emisoras HTTPS activas...</p>
        </div>
      `;
      return;
    }

    if (!stations.length) {
      listWrap.innerHTML = `
        <div class="glass-card rounded-2xl p-5 text-center space-y-1.5">
          <p class="text-xl">🔍</p>
          <p class="text-xs font-bold text-white">No encontramos emisoras con ese filtro</p>
          <p class="text-[11px] text-slate-400">Probá otro género o buscá otro país.</p>
        </div>
      `;
      return;
    }

    listWrap.innerHTML = `
      <div class="space-y-1.5">
        ${stations.map((st) => renderStationRowHtml(st, currentUuid, isPlaying)).join('')}
      </div>
    `;
    bindStationRowEvents(listWrap, stations);
  }

  function renderStationRowHtml(st, currentUuid, isPlaying) {
    const active = st.uuid === currentUuid;
    const fav = isFav(st.uuid);
    return `
      <div class="rounded-2xl p-2.5 border transition flex items-center justify-between gap-2.5 ${
        active
          ? 'bg-rose-500/18 border-rose-400/55 shadow-md'
          : 'glass-card border-white/8 hover:bg-tg-card-hover'
      }">
        <button type="button" data-play-uuid="${escapeHTML(st.uuid)}"
          class="flex items-center gap-2.5 min-w-0 flex-1 text-left">
          <div class="w-10 h-10 rounded-xl bg-tg-bg/85 border border-white/10 flex items-center justify-center text-base shrink-0 overflow-hidden">
            ${
              active && isPlaying
                ? '<span class="text-rose-400 font-black text-sm">⏸</span>'
                : `<span>${countryFlag(st.countryCode)}</span>`
            }
          </div>
          <div class="min-w-0">
            <p class="text-xs font-extrabold ${active ? 'text-rose-200' : 'text-white'} truncate">${escapeHTML(st.name)}</p>
            <p class="text-[10px] text-slate-400 truncate mt-0.5">
              ${escapeHTML(st.country || st.countryCode)} · ${st.bitrate || 128}k${st.tags ? ` · ${escapeHTML(st.tags)}` : ''}
            </p>
          </div>
        </button>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" data-fav-uuid="${escapeHTML(st.uuid)}" aria-label="Guardar favorita"
            class="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-sm ${fav ? 'text-amber-300' : 'text-slate-400'}">
            ${fav ? '★' : '☆'}
          </button>
          <button type="button" data-share-uuid="${escapeHTML(st.uuid)}" aria-label="Compartir radio"
            class="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-xs text-slate-300">
            📡
          </button>
        </div>
      </div>
    `;
  }

  function bindStationRowEvents(root, list) {
    const map = new Map(list.map((s) => [s.uuid, s]));

    root.querySelectorAll('[data-play-uuid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = map.get(btn.dataset.playUuid);
        if (!st) return;
        soundEngine.play('click');
        triggerHaptic('light');
        const cur = radioEngine.getState();
        if (cur.station?.uuid === st.uuid && cur.isPlaying) {
          radioEngine.pause();
        } else {
          radioEngine.play(st, list);
        }
      });
    });

    root.querySelectorAll('[data-fav-uuid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = map.get(btn.dataset.favUuid);
        if (st) handleToggleFavorite(st);
      });
    });

    root.querySelectorAll('[data-share-uuid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = map.get(btn.dataset.shareUuid);
        if (st) handleShareStation(st);
      });
    });
  }

  async function fetchStations() {
    loadingList = true;
    renderStationsList();
    try {
      const res = await api.getRadioStations({
        country: activeTab === 'global' ? 'ALL' : selectedCountry,
        tag: selectedGenre,
        q: searchQuery,
        limit: 28,
      });
      if (unmounted) return;
      stations = res.stations || [];
      radioEngine.setPlaylist(stations);
    } catch {
      if (unmounted) return;
      stations = [];
    } finally {
      loadingList = false;
      if (!unmounted) renderStationsList();
    }
  }

  function renderFilterArea() {
    const area = container.querySelector('#rad-filters-area');
    if (!area) return;

    if (activeTab === 'favorites') {
      area.innerHTML = '';
      return;
    }

    area.innerHTML = `
      <div class="glass-card rounded-2xl p-3 space-y-2.5">
        <!-- Buscador de Emisoras -->
        <div class="flex items-center gap-1.5">
          <input id="rad-search-input" type="text" maxlength="40" value="${escapeHTML(searchQuery)}"
            placeholder="Buscar radio por nombre (ej. Aspen, Mitre, Rock)..."
            class="flex-1 bg-tg-bg/85 border border-slate-700/70 focus:border-rose-400 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none" />
          ${
            activeTab === 'explore'
              ? `<select id="rad-country-select" aria-label="Elegir país"
                  class="bg-tg-bg/90 border border-slate-700/70 focus:border-rose-400 rounded-xl px-2 py-2 text-xs font-bold text-white outline-none max-w-[108px]">
                  ${countries
                    .map((c) => `<option value="${c.code}" ${selectedCountry === c.code ? 'selected' : ''}>${c.flag} ${c.name}</option>`)
                    .join('')}
                  ${moreCountryCodes
                    .map((m) => `<option value="${m.code}" ${selectedCountry === m.code ? 'selected' : ''}>${countryFlag(m.code)} ${m.code}</option>`)
                    .join('')}
                </select>`
              : ''
          }
        </div>

        <!-- Banderas rápidas (cuando está en Países) -->
        ${
          activeTab === 'explore'
            ? `<div class="grid grid-cols-7 gap-1">
                ${countries
                  .slice(0, 7)
                  .map(
                    (c) => `
                  <button type="button" data-quick-country="${c.code}" title="${c.name}"
                    class="py-1.5 rounded-lg text-center text-xs font-bold transition ${
                      selectedCountry === c.code
                        ? 'bg-rose-500/25 border border-rose-400/55 text-white'
                        : 'bg-tg-bg/65 border border-white/6 text-slate-300 hover:bg-white/10'
                    }">
                    <span class="block text-sm leading-none">${c.flag}</span>
                    <span class="block text-[9px] mt-0.5">${c.code}</span>
                  </button>
                `
                  )
                  .join('')}
              </div>`
            : ''
        }

        <!-- Géneros rápidos (en 3x3 sin scroll horizontal) -->
        <div class="grid grid-cols-3 gap-1">
          ${genres
            .slice(0, 9)
            .map(
              (g) => `
            <button type="button" data-quick-genre="${g.id}"
              class="py-1.5 px-1 rounded-lg text-[10px] font-extrabold text-center truncate transition ${
                selectedGenre === g.id
                  ? 'bg-amber-400/20 text-amber-200 border border-amber-400/45'
                  : 'bg-tg-bg/60 text-slate-400 border border-white/6 hover:text-white'
              }">
              ${g.label}
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    `;

    area.querySelector('#rad-search-input')?.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim();
      clearTimeout(searchTimer);
      searchTimer = setTimeout(fetchStations, 380);
    });

    area.querySelector('#rad-country-select')?.addEventListener('change', (e) => {
      soundEngine.play('click');
      selectedCountry = e.target.value;
      localStorage.setItem('f3nix_radio_country', selectedCountry);
      renderFilterArea();
      fetchStations();
    });

    area.querySelectorAll('[data-quick-country]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        triggerHaptic('selection');
        selectedCountry = btn.dataset.quickCountry;
        localStorage.setItem('f3nix_radio_country', selectedCountry);
        renderFilterArea();
        fetchStations();
      });
    });

    area.querySelectorAll('[data-quick-genre]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        triggerHaptic('selection');
        selectedGenre = btn.dataset.quickGenre;
        renderFilterArea();
        fetchStations();
      });
    });
  }

  function renderTabsBar() {
    container.querySelectorAll('[data-rad-tab]').forEach((btn) => {
      const active = btn.dataset.radTab === activeTab;
      btn.className = active
        ? 'py-2 px-1 rounded-xl text-[11px] font-extrabold transition bg-rose-500/20 text-rose-200 border border-rose-400/45'
        : 'py-2 px-1 rounded-xl text-[11px] font-bold transition glass-subtle text-slate-400 hover:text-white';
    });
  }

  function buildLayout() {
    const p = ctx.state.profile || {};
    container.innerHTML = `
      <div class="screen-enter flex-1 flex flex-col gap-3">
        <div id="radio-console-card"></div>

        <div id="rad-fav-upsell" class="hidden"></div>

        <!-- 3 Pestañas: Países / Favoritas / Top Mundial -->
        <div class="grid grid-cols-3 gap-1.5">
          <button type="button" data-rad-tab="explore">🌍 Países</button>
          <button type="button" data-rad-tab="favorites">★ Favoritas</button>
          <button type="button" data-rad-tab="global">🔥 Mundial</button>
        </div>

        <div id="rad-filters-area"></div>
        <div id="rad-list-wrap"></div>

        ${
          !p.isPro
            ? renderProBannerHtml({
                headline: 'Favoritas ilimitadas · F3nix PRO',
                perk: 'Guardá todas las radios del mundo en la nube sin anuncios en las 21 apps.',
              })
            : ''
        }
      </div>
    `;

    bindShopTriggers(container, ctx);

    container.querySelectorAll('[data-rad-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        triggerHaptic('selection');
        activeTab = btn.dataset.radTab;
        renderTabsBar();
        renderFilterArea();
        if (activeTab === 'favorites') {
          renderStationsList();
        } else {
          fetchStations();
        }
      });
    });

    renderTabsBar();
    renderConsole();
    renderFilterArea();
    renderStationsList();
  }

  const unsubscribe = radioEngine.subscribe(() => {
    if (unmounted) return;
    renderConsole();
    renderStationsList();
  });

  buildLayout();

  // Cargar catálogo de países, favoritas sincronizadas y emisora compartida (si vino por ?startapp=radio_UUID)
  api.getRadioCountries()
    .then((res) => {
      if (unmounted) return;
      if (Array.isArray(res.featured) && res.featured.length) countries = res.featured;
      if (Array.isArray(res.genres) && res.genres.length) genres = res.genres;
      if (Array.isArray(res.moreCountryCodes)) moreCountryCodes = res.moreCountryCodes;
      renderFilterArea();
    })
    .catch(() => {});

  api.getRadioFavorites()
    .then((res) => {
      if (unmounted) return;
      favorites = res.favorites || [];
      radioEngine.saveLocalFavorites(favorites);
      renderConsole();
      if (activeTab === 'favorites') renderStationsList();
    })
    .catch(() => {});

  if (initialStationId) {
    api.getRadioStation(initialStationId)
      .then((res) => {
        if (!unmounted && res.station) {
          radioEngine.play(res.station);
        }
      })
      .catch(() => {});
  }

  fetchStations();

  return {
    onProfileUpdated() {
      renderConsole();
      if (activeTab === 'favorites') renderStationsList();
    },
    unmount() {
      // Importante: NO detenemos radioEngine al salir para que siga sonando en todo F3nix Hub
      unmounted = true;
      clearTimeout(searchTimer);
      unsubscribe();
    },
  };
}
