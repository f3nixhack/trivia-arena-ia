/**
 * Módulo #3 de F3nix Hub: ⚽ Quórum Express (Armador de Partidos, Asados y Salidas + División de gastos).
 * Estética: Bento UI / Tarjetas Deportivas Modernas en verde esmeralda.
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { escapeHTML, getInitial, formatNum } from '../../core/utils.js';
import { renderProBannerHtml, bindShopTriggers } from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const CATEGORIES = {
  futbol: { label: 'Fútbol', icon: '⚽', defaultSpots: 10 },
  asado: { label: 'Asado', icon: '🥩', defaultSpots: 8 },
  salida: { label: 'Salida', icon: '🍻', defaultSpots: 6 },
  viaje: { label: 'Viaje', icon: '✈️', defaultSpots: 5 },
};

export function mountQuorumApp(container, ctx, { initialCode = null } = {}) {
  let view = 'home'; // 'home' | 'event'
  let selectedCategory = 'futbol';
  let recentEvents = [];
  let currentData = null;

  function renderHome() {
    view = 'home';
    container.innerHTML = `
      <div class="screen-enter flex-1 flex flex-col gap-3.5">
        <!-- Header Quórum -->
        <div class="glass-emerald rounded-2xl p-4 flex items-center gap-3">
          <div class="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-2xl shrink-0">⚽</div>
          <div>
            <h2 class="font-display text-base font-extrabold text-white leading-tight">Quórum Express</h2>
            <p class="text-[11px] text-emerald-200/80 mt-0.5">
              Adiós a las listas eternas: titulares, suplentes automáticos y división de gastos en 1 toque.
            </p>
          </div>
        </div>

        <!-- Formulario Crear Evento -->
        <div class="glass-card rounded-2xl p-4 space-y-3">
          <div class="grid grid-cols-4 gap-1.5">
            ${Object.entries(CATEGORIES)
              .map(
                ([id, meta]) => `
              <button type="button" data-q-cat="${id}"
                class="q-cat-btn py-2 px-1 rounded-xl text-[11px] font-extrabold transition flex flex-col items-center gap-0.5 ${
                  selectedCategory === id
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
                    : 'bg-tg-bg/70 text-slate-400 border border-white/6 hover:text-white'
                }">
                <span class="text-base">${meta.icon}</span>
                <span>${meta.label}</span>
              </button>
            `
              )
              .join('')}
          </div>

          <div class="space-y-2.5">
            <input id="q-title" type="text" maxlength="60" placeholder="Ej. Fútbol 5 Jueves · Asado en lo de Lucas"
              class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white placeholder-slate-500 outline-none" />

            <div class="grid grid-cols-2 gap-2">
              <input id="q-date" type="text" maxlength="40" placeholder="Cuándo (ej. Jue 20:00)"
                class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-xs font-semibold text-white placeholder-slate-500 outline-none" />
              <input id="q-location" type="text" maxlength="60" placeholder="Lugar (ej. Cancha Norte)"
                class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-emerald-400 rounded-xl px-3 py-2.5 text-xs font-semibold text-white placeholder-slate-500 outline-none" />
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <label for="q-spots" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cupos titulares</label>
                <input id="q-spots" type="number" min="2" max="60" value="${CATEGORIES[selectedCategory].defaultSpots}"
                  class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-emerald-400 rounded-xl px-3 py-2 text-sm font-extrabold text-white outline-none tabular-nums" />
              </div>
              <div>
                <label for="q-cost" class="block text-[10px] font-bold uppercase text-slate-400 mb-1">Costo total (opcional)</label>
                <input id="q-cost" type="number" min="0" step="500" placeholder="Ej. 35000"
                  class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-emerald-400 rounded-xl px-3 py-2 text-sm font-extrabold text-white placeholder-slate-500 outline-none tabular-nums" />
              </div>
            </div>

            <input id="q-alias" type="text" maxlength="48" placeholder="Alias / CBU para transferencias (opcional)"
              class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-white placeholder-slate-500 outline-none" />
          </div>

          <button id="q-create-btn" type="button"
            class="btn-hero-emerald w-full py-3.5 px-4 rounded-xl text-white font-display font-extrabold text-sm transition active:scale-[0.98]">
            ✨ Crear lista compartible
          </button>
        </div>

        <!-- Entrar por código -->
        <div class="glass-subtle rounded-2xl p-2.5 flex items-center gap-2">
          <input id="q-join-code" type="text" maxlength="12" placeholder="Código de lista (ej. Q7K9M2)"
            class="flex-1 bg-transparent px-2 text-xs font-bold uppercase tracking-wider text-white placeholder-slate-500 outline-none" />
          <button id="q-join-btn" type="button"
            class="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-xs font-extrabold text-emerald-300 transition active:scale-95 shrink-0">
            Abrir
          </button>
        </div>

        <!-- Listas recientes -->
        <div id="q-recent-card" class="${recentEvents.length ? '' : 'hidden'} glass-card rounded-2xl p-3.5 space-y-2">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Tus listas recientes</span>
          <div id="q-recent-list" class="space-y-1.5">
            ${recentEvents
              .map((ev) => {
                const cat = CATEGORIES[ev.category] || CATEGORIES.futbol;
                return `
                <button type="button" data-open-quorum="${escapeHTML(ev.code)}"
                  class="q-recent-item w-full text-left px-3 py-2.5 rounded-xl bg-tg-bg/70 hover:bg-tg-card-hover border border-white/6 flex items-center justify-between gap-2 transition">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="text-lg shrink-0">${cat.icon}</span>
                    <div class="min-w-0">
                      <p class="text-xs font-extrabold text-white truncate">${escapeHTML(ev.title)}</p>
                      <p class="text-[10px] text-slate-400 truncate">${escapeHTML(ev.event_date || 'Sin fecha')} · Código ${escapeHTML(ev.code)}</p>
                    </div>
                  </div>
                  <span class="text-xs font-bold text-emerald-400 shrink-0">→</span>
                </button>
              `;
              })
              .join('')}
          </div>
        </div>

        ${
          !ctx.state.profile?.isPro
            ? renderProBannerHtml({
                headline: 'Organizador F3nix PRO + Coins',
                perk: 'Apoyá el Hub sin anuncios y llevate 500 ⚡ + trivias y escudo ilimitados.',
              })
            : ''
        }
      </div>
    `;

    bindShopTriggers(container, ctx);

    container.querySelectorAll('.q-cat-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        selectedCategory = btn.dataset.qCat;
        const spotsInput = container.querySelector('#q-spots');
        if (spotsInput) spotsInput.value = CATEGORIES[selectedCategory].defaultSpots;
        container.querySelectorAll('.q-cat-btn').forEach((b) => {
          const active = b.dataset.qCat === selectedCategory;
          b.className = active
            ? 'q-cat-btn py-2 px-1 rounded-xl text-[11px] font-extrabold transition flex flex-col items-center gap-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
            : 'q-cat-btn py-2 px-1 rounded-xl text-[11px] font-extrabold transition flex flex-col items-center gap-0.5 bg-tg-bg/70 text-slate-400 border border-white/6 hover:text-white';
        });
      });
    });

    container.querySelector('#q-create-btn').addEventListener('click', async () => {
      const title = container.querySelector('#q-title').value.trim();
      if (title.length < 3) {
        triggerHaptic('warning');
        ctx.showToast('Poné un título para el partido o salida', '✍️');
        return;
      }
      soundEngine.play('click');
      triggerHaptic('medium');
      try {
        const res = await api.createQuorumEvent({
          title,
          category: selectedCategory,
          eventDate: container.querySelector('#q-date').value.trim(),
          location: container.querySelector('#q-location').value.trim(),
          maxSpots: Number(container.querySelector('#q-spots').value || 10),
          totalCost: Number(container.querySelector('#q-cost').value || 0),
          paymentAlias: container.querySelector('#q-alias').value.trim(),
          creatorName: ctx.getPlayerName(),
          chatInstance: ctx.state.tgCtx?.chatInstance,
        });
        if (res.profile) ctx.updateProfile(res.profile);
        currentData = res;
        soundEngine.play('correct');
        ctx.showToast('¡Lista creada! Compartila en tu grupo', '⚽');
        renderEvent();
      } catch (err) {
        ctx.showToast(err.message, '⚠️');
      }
    });

    container.querySelector('#q-join-btn').addEventListener('click', () => {
      const code = container.querySelector('#q-join-code').value.trim().toUpperCase();
      if (code.length < 4) return ctx.showToast('Ingresá un código válido', '🔑');
      openEventByCode(code);
    });

    container.querySelectorAll('.q-recent-item').forEach((btn) => {
      btn.addEventListener('click', () => openEventByCode(btn.dataset.openQuorum));
    });
  }

  async function openEventByCode(code) {
    soundEngine.play('click');
    try {
      const res = await api.getQuorumEvent(code);
      currentData = res;
      renderEvent();
    } catch (err) {
      ctx.showToast(err.message, '⚠️');
      renderHome();
    }
  }

  function renderEvent() {
    view = 'event';
    const { event, members, summary } = currentData;
    const cat = CATEGORIES[event.category] || CATEGORIES.futbol;
    const myId = ctx.state.profile?.id;
    const myEntry = members.find((m) => m.userId === myId);
    const isCreator = event.creatorId === myId;
    const fillPct = Math.min(100, Math.round((summary.confirmedCount / Math.max(1, event.maxSpots)) * 100));

    const confirmed = members.filter((m) => m.status === 'confirmed');
    const waitlist = members.filter((m) => m.status === 'waitlist');
    const declined = members.filter((m) => m.status === 'declined');

    container.innerHTML = `
      <div class="screen-enter flex-1 flex flex-col justify-between gap-3.5">
        <div class="space-y-3.5">
          <!-- Tarjeta Deportiva Principal -->
          <div class="glass-emerald rounded-2xl p-4 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">
                    ${cat.icon} ${cat.label}
                  </span>
                  <span class="text-[10px] font-bold text-slate-300 bg-tg-bg/60 px-2 py-0.5 rounded-full">
                    ${escapeHTML(event.code)}
                  </span>
                </div>
                <h2 class="font-display text-lg font-extrabold text-white mt-1.5 leading-tight">${escapeHTML(event.title)}</h2>
                <p class="text-xs text-slate-300 mt-1">
                  ${event.eventDate ? `📅 ${escapeHTML(event.eventDate)}` : ''}${event.eventDate && event.location ? ' · ' : ''}${event.location ? `📍 ${escapeHTML(event.location)}` : ''}
                </p>
              </div>
              <button id="q-refresh-btn" type="button" class="w-8 h-8 rounded-xl glass-subtle text-emerald-300 text-sm font-black flex items-center justify-center shrink-0 active:scale-90">↻</button>
            </div>

            <!-- Barra de Cupos -->
            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-xs font-extrabold">
                <span class="text-emerald-300">${summary.confirmedCount} / ${event.maxSpots} titulares</span>
                <span class="text-slate-300">
                  ${summary.spotsLeft > 0 ? `Faltan ${summary.spotsLeft}` : '¡Cupo completo!'}
                  ${summary.waitlistCount > 0 ? ` · ${summary.waitlistCount} sup.` : ''}
                </span>
              </div>
              <div class="w-full h-2.5 rounded-full bg-tg-bg/80 overflow-hidden border border-white/8">
                <div class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300" style="width:${fillPct}%"></div>
              </div>
            </div>

            <!-- División de Costos -->
            ${
              event.totalCost > 0
                ? `
              <div class="grid grid-cols-3 gap-1.5 pt-1">
                <div class="rounded-xl bg-tg-bg/75 border border-white/6 p-2 text-center">
                  <p class="text-[9px] font-bold uppercase text-slate-400">Total</p>
                  <p class="text-xs font-black text-white tabular-nums">${escapeHTML(event.currency)}${formatNum(event.totalCost)}</p>
                </div>
                <div class="rounded-xl bg-emerald-500/15 border border-emerald-400/35 p-2 text-center">
                  <p class="text-[9px] font-bold uppercase text-emerald-300">Por persona</p>
                  <p class="text-xs font-black text-emerald-300 tabular-nums">${escapeHTML(event.currency)}${formatNum(summary.perPerson)}</p>
                </div>
                <div class="rounded-xl bg-tg-bg/75 border border-white/6 p-2 text-center">
                  <p class="text-[9px] font-bold uppercase text-slate-400">Pagaron</p>
                  <p class="text-xs font-black text-sky-300 tabular-nums">${summary.paidCount}/${summary.confirmedCount}</p>
                </div>
              </div>
            `
                : ''
            }

            ${
              event.paymentAlias
                ? `
              <button id="q-copy-alias-btn" type="button"
                class="w-full py-2 px-3 rounded-xl bg-tg-bg/75 hover:bg-tg-bg border border-white/10 text-xs font-bold text-slate-200 flex items-center justify-between transition active:scale-[0.98]">
                <span class="truncate">💳 Alias: <strong class="text-emerald-300">${escapeHTML(event.paymentAlias)}</strong></span>
                <span class="text-[10px] font-extrabold text-sky-300 shrink-0 ml-2">Copiar</span>
              </button>
            `
                : ''
            }
          </div>

          <!-- Botones RSVP 1 toque -->
          <div class="grid grid-cols-3 gap-2">
            <button type="button" data-rsvp="confirmed"
              class="q-rsvp-btn py-2.5 px-2 rounded-xl text-xs font-extrabold transition active:scale-95 ${
                myEntry?.status === 'confirmed'
                  ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25'
                  : 'glass-subtle text-emerald-300 border border-emerald-400/35 hover:bg-emerald-500/15'
              }">
              ✓ Voy
            </button>
            <button type="button" data-rsvp="waitlist"
              class="q-rsvp-btn py-2.5 px-2 rounded-xl text-xs font-extrabold transition active:scale-95 ${
                myEntry?.status === 'waitlist'
                  ? 'bg-amber-400 text-slate-950 shadow-lg'
                  : 'glass-subtle text-amber-300 border border-amber-400/35 hover:bg-amber-500/15'
              }">
              ⏳ Suplente
            </button>
            <button type="button" data-rsvp="declined"
              class="q-rsvp-btn py-2.5 px-2 rounded-xl text-xs font-extrabold transition active:scale-95 ${
                myEntry?.status === 'declined'
                  ? 'bg-rose-500 text-white'
                  : 'glass-subtle text-rose-300 border border-rose-400/35 hover:bg-rose-500/15'
              }">
              ✕ Me bajo
            </button>
          </div>

          <!-- Lista de Titulares, Suplentes y Pagos -->
          <div class="glass-card rounded-2xl p-3.5 space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Lista en vivo</span>
              ${event.totalCost > 0 ? '<span class="text-[10px] text-slate-400">Tocá "Pagó" para tildar</span>' : ''}
            </div>

            <div class="space-y-1.5 max-h-56 overflow-y-auto thin-scroll">
              ${confirmed
                .map((m, idx) => {
                  const canTogglePaid = event.totalCost > 0 && (m.userId === myId || isCreator);
                  return `
                  <div class="px-3 py-2 rounded-xl ${m.userId === myId ? 'bg-emerald-500/12 border border-emerald-400/35' : 'bg-tg-bg/65'} flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="text-[11px] font-black text-emerald-400 w-5">${idx + 1}.</span>
                      <div class="w-7 h-7 rounded-full bg-gradient-to-tr from-emerald-500 to-sky-400 text-xs font-black text-white flex items-center justify-center shrink-0">
                        ${escapeHTML(m.initial)}
                      </div>
                      <div class="min-w-0">
                        <p class="text-xs font-bold text-white truncate">${escapeHTML(m.name)} ${m.userId === myId ? '(Tú)' : ''}</p>
                        <p class="text-[10px] text-emerald-300/80 font-semibold">Titular</p>
                      </div>
                    </div>
                    ${
                      event.totalCost > 0
                        ? `<button type="button" data-pay-uid="${escapeHTML(m.userId)}" ${canTogglePaid ? '' : 'disabled'}
                            class="q-pay-btn px-2.5 py-1 rounded-lg text-[10px] font-extrabold transition ${
                              m.hasPaid
                                ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50'
                                : 'bg-white/8 text-slate-400 border border-white/10'
                            } ${canTogglePaid ? 'active:scale-95' : 'opacity-60'}">
                            ${m.hasPaid ? '✓ Pagó' : 'Pendiente'}
                          </button>`
                        : '<span class="text-[10px] font-extrabold text-emerald-400">✓ OK</span>'
                    }
                  </div>
                `;
                })
                .join('')}

              ${waitlist
                .map(
                  (m, idx) => `
                <div class="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="text-[11px] font-black text-amber-300 w-5">S${idx + 1}</span>
                    <div class="w-7 h-7 rounded-full bg-amber-500/30 text-xs font-black text-amber-200 flex items-center justify-center shrink-0">
                      ${escapeHTML(m.initial)}
                    </div>
                    <span class="text-xs font-bold text-amber-100 truncate">${escapeHTML(m.name)}</span>
                  </div>
                  <span class="text-[10px] font-extrabold text-amber-300">Suplente</span>
                </div>
              `
                )
                .join('')}

              ${declined
                .map(
                  (m) => `
                <div class="px-3 py-1.5 rounded-xl bg-white/[0.03] opacity-55 flex items-center justify-between">
                  <span class="text-xs font-semibold text-slate-400 line-through">${escapeHTML(m.name)}</span>
                  <span class="text-[10px] text-rose-400 font-bold">Se bajó</span>
                </div>
              `
                )
                .join('')}
            </div>
          </div>
        </div>

        <!-- Botones Compartir y Volver -->
        <div class="space-y-2 pt-1">
          <button id="q-share-btn" type="button"
            class="btn-hero-emerald w-full py-3.5 px-4 rounded-xl text-white font-display font-extrabold text-sm transition active:scale-[0.98]">
            📣 Compartir lista en el grupo
          </button>
          <div class="grid grid-cols-2 gap-2">
            <button id="q-copy-list-btn" type="button" class="py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-200">📋 Copiar texto</button>
            <button id="q-back-home-btn" type="button" class="py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-200">← Mis listas</button>
          </div>
        </div>

        ${
          !ctx.state.profile?.isPro
            ? renderProBannerHtml({
                headline: 'Organizador F3nix PRO + Coins',
                perk: 'Apoyá el Hub sin anuncios y llevate 500 ⚡ + trivias y escudo ilimitados.',
              })
            : ''
        }
      </div>
    `;

    bindShopTriggers(container, ctx);

    function buildFormattedList() {
      const shareUrl = buildAppShareUrl({
        startParam: `quorum_${event.code}`,
        botUsername: ctx.state.config.botUsername,
        appShortName: ctx.state.config.appShortName,
        fallbackQuery: { quorum: event.code },
      });
      const lines = [
        `${cat.icon} ${event.title.toUpperCase()}`,
        event.eventDate || event.location ? `📅 ${event.eventDate || ''} ${event.location ? `· 📍 ${event.location}` : ''}`.trim() : null,
        `👥 Titulares (${summary.confirmedCount}/${event.maxSpots}):`,
        ...confirmed.map((m, i) => `${i + 1}. ${m.name}${event.totalCost > 0 ? (m.hasPaid ? ' ✅' : ' ⏳') : ''}`),
        waitlist.length ? `⏳ Suplentes: ${waitlist.map((m) => m.name).join(', ')}` : null,
        event.totalCost > 0 ? `💸 Dividido: ${event.currency}${formatNum(summary.perPerson)} c/u` : null,
        event.paymentAlias ? `💳 Alias: ${event.paymentAlias}` : null,
        `Anotate o bajate en 1 toque acá 👇`,
      ].filter(Boolean);
      return { shareUrl, text: lines.join('\n') };
    }

    container.querySelector('#q-refresh-btn').addEventListener('click', () => openEventByCode(event.code));
    container.querySelector('#q-back-home-btn').addEventListener('click', () => {
      soundEngine.play('click');
      loadRecentAndHome();
    });

    const aliasBtn = container.querySelector('#q-copy-alias-btn');
    if (aliasBtn) {
      aliasBtn.addEventListener('click', async () => {
        soundEngine.play('click');
        await copyToClipboard(event.paymentAlias);
        ctx.showToast(`Alias "${event.paymentAlias}" copiado`, '💳');
      });
    }

    container.querySelectorAll('.q-rsvp-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        triggerHaptic('medium');
        try {
          const res = await api.rsvpQuorum(event.code, {
            status: btn.dataset.rsvp,
            memberName: ctx.getPlayerName(),
          });
          currentData = res;
          if (res.promotedName) {
            ctx.showToast(`¡${res.promotedName} subió automáticamente a titular!`, '⚡');
          } else if (res.finalStatus === 'waitlist' && btn.dataset.rsvp === 'confirmed') {
            ctx.showToast('Cupo lleno · Quedaste anotado como Suplente', '⏳');
          } else {
            ctx.showToast('Estado actualizado en la lista', '✓');
          }
          renderEvent();
        } catch (err) {
          ctx.showToast(err.message, '⚠️');
        }
      });
    });

    container.querySelectorAll('.q-pay-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        triggerHaptic('selection');
        try {
          const res = await api.toggleQuorumPaid(event.code, btn.dataset.payUid);
          currentData = res;
          renderEvent();
        } catch (err) {
          ctx.showToast(err.message, '⚠️');
        }
      });
    });

    container.querySelector('#q-share-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      const { shareUrl, text } = buildFormattedList();
      await copyToClipboard(`${text}\n${shareUrl}`);
      shareViaTelegram({ shareUrl, text });
      ctx.showToast('Lista lista para compartir en el grupo', '📣');
    });

    container.querySelector('#q-copy-list-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      const { shareUrl, text } = buildFormattedList();
      await copyToClipboard(`${text}\n${shareUrl}`);
      ctx.showToast('Lista copiada al portapapeles', '📋');
    });
  }

  async function loadRecentAndHome() {
    try {
      const r = await api.getRecentQuorum();
      recentEvents = r.events || [];
    } catch {}
    renderHome();
  }

  if (initialCode) {
    openEventByCode(initialCode);
  } else {
    loadRecentAndHome();
  }

  return {
    handleBack() {
      if (view === 'event') {
        loadRecentAndHome();
        return true;
      }
      return false;
    },
    unmount() {},
  };
}
