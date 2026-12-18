/**
 * F3nix Hub — Portada Tienda / Catálogo, Perfil Global y Comunidad/Laboratorio.
 */
import { HUB_APPS, getAppMeta } from './registry.js';
import { escapeHTML, getInitial, formatNum } from '../core/utils.js';
import { api } from '../apiClient.js';
import { soundEngine } from '../audio.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, openExternalTelegramLink, copyToClipboard } from '../telegram.js';
import { launchConfetti } from '../confetti.js';
import { renderProBannerHtml, bindShopTriggers, attachDoubleRewardButton } from '../core/monetize.js';
import { computeBeltProgress } from '../apps/bjj/data.js';

const ARCADE_IDS = new Set(['blast', 'survivor', 'merge', 'empire', 'snake', 'freedom', 'outrun', 'brawl', 'phoenix', 'maze', 'turbo', 'apex', 'runner']);
const CHALLENGE_IDS = new Set(['bjj', 'brawl', 'trivia']);

const DEFAULT_CHECKIN_REWARDS = [
  { day: 1, coins: 30 },
  { day: 2, coins: 50 },
  { day: 3, coins: 80 },
  { day: 4, coins: 110 },
  { day: 5, coins: 150 },
  { day: 6, coins: 200 },
  { day: 7, coins: 300, powerups: 1 },
];

export function mountHubApp(container, ctx) {
  let activeTab = ctx.hubTab || 'explore';
  let filter = 'all';
  let justClaimedCheckinCoins = 0;

  function render() {
    ctx.setHubTabActive(activeTab);

    if (activeTab === 'explore') {
      renderExplore();
    } else if (activeTab === 'profile') {
      renderProfile();
    } else {
      renderCommunity();
    }
  }

  function renderExplore() {
    const p = ctx.state.profile || {};
    const mission = p.dailyMission || { triviaDone: false, runnerDone: false, claimed: false, reward: 150 };
    const missionCount = (mission.triviaDone ? 1 : 0) + (mission.runnerDone ? 1 : 0);
    const canClaimMission = mission.triviaDone && mission.runnerDone && !mission.claimed;

    const checkin = p.checkin || {
      claimedToday: false,
      currentDay: 0,
      nextDay: 1,
      rewards: DEFAULT_CHECKIN_REWARDS,
    };
    const checkinRewards = Array.isArray(checkin.rewards) && checkin.rewards.length === 7 ? checkin.rewards : DEFAULT_CHECKIN_REWARDS;
    const activeDayNum = checkin.claimedToday ? checkin.currentDay : checkin.nextDay;
    const todayReward = checkinRewards[Math.max(0, Math.min(6, activeDayNum - 1))] || checkinRewards[0];

    const recentApps = (ctx.getRecentApps ? ctx.getRecentApps() : [])
      .map((id) => getAppMeta(id))
      .filter(Boolean);

    const filteredApps = HUB_APPS.filter((a) => {
      if (filter === 'all') return true;
      if (filter === 'arcade') return ARCADE_IDS.has(a.id);
      if (filter === 'challenge') return CHALLENGE_IDS.has(a.id);
      return a.category === filter;
    });

    container.innerHTML = `
      <div class="screen-enter space-y-3.5">
        <!-- Banner Hero Lanzamiento -->
        <div class="glass-featured rounded-2xl p-4 relative overflow-hidden">
          <div class="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-tg-primary/20 blur-2xl pointer-events-none"></div>
          <div class="relative z-10 flex items-center justify-between gap-3">
            <div class="min-w-0">
              <span class="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-sky-300 border border-white/15 mb-1.5">
                ✨ Ecosistema F3nix
              </span>
              <h2 class="font-display text-lg font-extrabold text-white leading-tight tracking-tight">
                Jugá y resolvé todo sin salir de Telegram
              </h2>
              <p class="text-[11px] text-slate-300/90 mt-1 leading-snug">
                21 apps ligeras: Block Blast 2.5D, Survivor 2099, Cosmos Merge, F3nix Empire, BJJ, arcade 60fps y Búnker IA.
              </p>
            </div>
            <button type="button" data-launch="bunker"
              class="shrink-0 px-3 py-2.5 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-sky-500 text-white font-display font-extrabold text-xs shadow-lg shadow-teal-500/25 active:scale-95 transition">
              🛰️ Abrir<br/>Búnker IA
            </button>
          </div>
        </div>

        <!-- Jugado recientemente (acceso 1 toque) -->
        ${
          recentApps.length > 0
            ? `
          <div class="space-y-1.5">
            <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-1">⏱️ Jugado recientemente</p>
            <div class="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
              ${recentApps
                .map(
                  (app) => `
                <button type="button" data-launch="${app.id}"
                  class="shrink-0 px-2.5 py-1.5 rounded-xl glass-subtle hover:bg-tg-card-hover border border-white/10 flex items-center gap-1.5 text-xs font-extrabold text-white active:scale-95 transition">
                  <span>${app.icon}</span>
                  <span>${escapeHTML(app.shortName)}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        `
            : ''
        }

        <!-- Bono Diario Progresivo de 7 Días -->
        <div class="glass-card rounded-2xl p-3 space-y-2.5 border ${checkin.claimedToday ? 'border-white/8' : 'border-amber-400/35'}">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-base">📅</span>
              <div class="min-w-0">
                <p class="text-xs font-extrabold text-white leading-tight">Bono Diario · Día ${activeDayNum}/7</p>
                <p class="text-[10px] text-slate-400 truncate">Sumá cada día hasta Día 7 (+300 ⚡🎁)</p>
              </div>
            </div>
            ${
              checkin.claimedToday
                ? '<span class="text-[10px] font-extrabold px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 shrink-0">✓ Hoy listo</span>'
                : `<button id="hub-checkin-btn" type="button" class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-[11px] font-black shadow active:scale-95 transition shrink-0">Cobrar +${todayReward.coins} ⚡</button>`
            }
          </div>
          <div class="grid grid-cols-7 gap-1">
            ${checkinRewards
              .map((r) => {
                const done = checkin.claimedToday ? r.day <= checkin.currentDay : r.day < checkin.nextDay;
                const isToday = !checkin.claimedToday && r.day === checkin.nextDay;
                return `
                  <div class="rounded-lg py-1 px-0.5 text-center border ${
                    done
                      ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200'
                      : isToday
                        ? 'bg-amber-500/22 border-amber-400/70 text-amber-200 shadow-sm'
                        : 'bg-tg-bg/70 border-white/6 text-slate-400'
                  }">
                    <p class="text-[8px] font-black uppercase">D${r.day}</p>
                    <p class="text-[9px] font-black tabular-nums leading-tight mt-0.5">${done ? '✓' : r.day === 7 ? '300🎁' : r.coins}</p>
                  </div>
                `;
              })
              .join('')}
          </div>
          <button id="hub-checkin-double-btn" type="button"
            class="hidden w-full py-2 px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/45 text-emerald-200 font-display font-extrabold text-[11px] active:scale-95 transition">
          </button>
        </div>

        <!-- Misión Cruzada del Día -->
        <div class="glass-card rounded-2xl p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-base">🎯</span>
              <div class="min-w-0">
                <p class="text-xs font-extrabold text-white leading-tight">Misión Cruzada del Día</p>
                <p class="text-[10px] text-slate-400">1 reto (BJJ, Trivia, Búnker o Maze) + 1 Arcade, Runner o Radio</p>
              </div>
            </div>
            ${
              mission.claimed
                ? '<span class="text-[10px] font-extrabold px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 shrink-0">✓ Cobrada</span>'
                : canClaimMission
                  ? `<button id="hub-claim-mission-btn" type="button" class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[11px] font-black shadow active:scale-95 transition shrink-0">Reclamar +${mission.reward} ⚡</button>`
                  : `<span class="text-[11px] font-extrabold text-amber-300 bg-amber-500/15 border border-amber-400/30 px-2.5 py-1 rounded-lg tabular-nums shrink-0">${missionCount}/2 · +${mission.reward} ⚡</span>`
            }
          </div>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" data-launch="bjj" class="px-2.5 py-1.5 rounded-xl bg-tg-bg/70 border ${mission.triviaDone ? 'border-emerald-400/40 text-emerald-300' : 'border-white/6 text-slate-300'} text-[11px] font-bold flex items-center justify-between gap-1">
              <span class="truncate">🥋 BJJ / Trivia</span>
              <span class="shrink-0 whitespace-nowrap">${mission.triviaDone ? '✓' : 'Ir →'}</span>
            </button>
            <button type="button" data-launch="turbo" class="px-2.5 py-1.5 rounded-xl bg-tg-bg/70 border ${mission.runnerDone ? 'border-emerald-400/40 text-emerald-300' : 'border-white/6 text-slate-300'} text-[11px] font-bold flex items-center justify-between gap-1">
              <span class="truncate">🏎️ Arcade / Radio</span>
              <span class="shrink-0 whitespace-nowrap">${mission.runnerDone ? '✓' : 'Ir →'}</span>
            </button>
          </div>
        </div>

        <!-- Cofre de Recompensa + Upsell PRO (Monetización Hub) -->
        ${
          !p.isPro
            ? `
          <div class="grid grid-cols-2 gap-2">
            <button id="hub-ad-chest-btn" type="button"
              class="p-3 rounded-2xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-400/35 text-left transition active:scale-95">
              <p class="text-xs font-extrabold text-emerald-200 flex items-center gap-1">🎁 Cofre +75 ⚡</p>
              <p class="text-[10px] text-slate-300/80 mt-0.5">Mirá 1 anuncio corto</p>
            </button>
            <button type="button" data-open-f3nix-shop
              class="p-3 rounded-2xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-400/35 text-left transition active:scale-95">
              <p class="text-xs font-extrabold text-amber-200 flex items-center gap-1">⭐ F3nix PRO</p>
              <p class="text-[10px] text-slate-300/80 mt-0.5">Desde 35 ⭐ (7 días)</p>
            </button>
          </div>
        `
            : ''
        }

        <!-- Filtros rápidos por categoría (sin scroll horizontal) -->
        <div class="grid grid-cols-5 gap-1">
          ${[
            { id: 'all', label: 'Todas' },
            { id: 'arcade', label: '🕹️ Arcade' },
            { id: 'challenge', label: '🥋 Retos' },
            { id: 'news', label: '🗞️ Diario' },
            { id: 'utility', label: '🛠️ Útiles' },
          ]
            .map(
              (f) => `
            <button type="button" data-filter="${f.id}"
              class="hub-filter-btn py-1.5 px-1 rounded-xl text-[10px] font-extrabold text-center truncate transition ${
                filter === f.id
                  ? 'bg-tg-primary/20 text-tg-primary border border-tg-primary/40'
                  : 'glass-subtle text-slate-400 hover:text-white'
              }">
              ${f.label}
            </button>
          `
            )
            .join('')}
        </div>

        <!-- Catálogo Bento de Apps -->
        <div class="grid grid-cols-1 gap-2.5">
          ${filteredApps
            .map(
              (app) => `
            <button type="button" data-launch="${app.id}"
              class="${app.cardClass} w-full text-left rounded-2xl p-3.5 transition hover:brightness-110 active:scale-[0.985] flex items-center justify-between gap-3 group">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-12 h-12 rounded-2xl bg-gradient-to-tr ${app.accentGrad} p-[1.5px] shrink-0 shadow-lg">
                  <div class="w-full h-full rounded-[14px] bg-tg-bg/85 flex items-center justify-center text-2xl">
                    ${app.icon}
                  </div>
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="font-display text-sm font-extrabold text-white tracking-tight">${escapeHTML(app.name)}</span>
                    <span class="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-full border ${app.badgeClass}">
                      ${app.badge}
                    </span>
                  </div>
                  <p class="text-[11px] text-slate-300/90 mt-0.5 leading-snug line-clamp-2">
                    ${escapeHTML(app.tagline)}
                  </p>
                </div>
              </div>
              <div class="px-3 py-1.5 rounded-xl bg-white/10 group-hover:bg-white/20 text-xs font-extrabold text-white shrink-0 transition">
                Abrir
              </div>
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    `;

    container.querySelectorAll('[data-launch]').forEach((el) => {
      el.addEventListener('click', () => {
        soundEngine.play('click');
        triggerHaptic('light');
        ctx.openApp(el.dataset.launch);
      });
    });

    bindShopTriggers(container, ctx);

    const checkinBtn = container.querySelector('#hub-checkin-btn');
    if (checkinBtn) {
      checkinBtn.addEventListener('click', async () => {
        checkinBtn.disabled = true;
        try {
          const res = await api.claimDailyCheckin();
          justClaimedCheckinCoins = res.coinsAward || 30;
          ctx.updateProfile(res.profile);
          soundEngine.play('finish');
          triggerHaptic('success');
          launchConfetti({ particleCount: res.day === 7 ? 55 : 30 });
          ctx.showToast(res.message, '🎁');
          renderExplore();
        } catch (err) {
          checkinBtn.disabled = false;
          ctx.showToast(err.message, '⚠️');
        }
      });
    }

    if (justClaimedCheckinCoins > 0 && checkin.claimedToday && !p.isPro) {
      attachDoubleRewardButton(container.querySelector('#hub-checkin-double-btn'), ctx, {
        baseCoins: Math.min(120, justClaimedCheckinCoins),
        onDoubled: () => {
          justClaimedCheckinCoins = 0;
        },
      });
    }

    const chestBtn = container.querySelector('#hub-ad-chest-btn');
    if (chestBtn) {
      chestBtn.addEventListener('click', async () => {
        soundEngine.play('click');
        chestBtn.disabled = true;
        try {
          await ctx.watchRewardedAd('coins');
          renderExplore();
        } catch (err) {
          chestBtn.disabled = false;
          ctx.showToast(err?.message || err?.description || 'Anuncio cancelado', '⚠️');
        }
      });
    }

    container.querySelectorAll('.hub-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        triggerHaptic('selection');
        filter = btn.dataset.filter;
        renderExplore();
      });
    });

    const claimBtn = container.querySelector('#hub-claim-mission-btn');
    if (claimBtn) {
      claimBtn.addEventListener('click', async () => {
        claimBtn.disabled = true;
        try {
          const res = await api.claimDailyMission();
          ctx.updateProfile(res.profile);
          soundEngine.play('finish');
          triggerHaptic('success');
          launchConfetti({ particleCount: 45 });
          ctx.showToast(res.message, '🎉');
          renderExplore();
        } catch (err) {
          ctx.showToast(err.message, '⚠️');
          claimBtn.disabled = false;
        }
      });
    }
  }

  function renderProfile() {
    const p = ctx.state.profile || {};
    const ranking = ctx.state.hub?.globalRanking || [];
    const name = ctx.getPlayerName();
    const xpInLevel = (p.xp || 0) % 500;
    const xpPct = Math.min(100, Math.round((xpInLevel / 500) * 100));
    const beltInfo = computeBeltProgress(p.bjjXp || 0);
    const refs = p.referrals || { count: 0, target: 5, proUnlocked: false };

    container.innerHTML = `
      <div class="screen-enter space-y-3.5">
        <!-- Pasaporte F3nix -->
        <div class="glass-card rounded-2xl p-4 space-y-3.5">
          <div class="flex items-center gap-3">
            <div id="hub-profile-avatar" class="w-14 h-14 rounded-2xl bg-gradient-to-tr from-tg-primary to-tg-accent text-xl font-black text-white flex items-center justify-center shrink-0 ring-2 ring-tg-primary/40 shadow-lg">
              ${escapeHTML(getInitial(name, 'J'))}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <input id="hub-name-input" type="text" maxlength="24" value="${escapeHTML(name)}" placeholder="Tu nombre..."
                  class="w-full bg-transparent border-b border-white/10 focus:border-tg-primary text-base font-extrabold text-white outline-none py-0.5" />
                ${p.isPro ? '<span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/40 shrink-0">PRO</span>' : ''}
              </div>
              <p class="text-[11px] text-slate-400 font-semibold mt-1">
                Pasaporte F3nix · Nivel ${p.level || 1} (${formatNum(p.xp)} XP)
              </p>
              <div class="w-full h-1.5 bg-white/10 rounded-full overflow-hidden mt-1.5">
                <div class="h-full bg-gradient-to-r from-tg-primary to-tg-accent rounded-full" style="width:${xpPct}%"></div>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div class="rounded-xl bg-tg-bg/70 border border-white/5 p-2.5 flex items-center justify-between">
              <span class="text-[10px] font-bold uppercase text-slate-400">F3nix Coins</span>
              <span class="font-display text-sm font-extrabold text-amber-400 tabular-nums">⚡ ${formatNum(p.coins)}</span>
            </div>
            <div class="rounded-xl bg-tg-bg/70 border border-white/5 p-2.5 flex items-center justify-between">
              <span class="text-[10px] font-bold uppercase text-slate-400">Racha</span>
              <span class="font-display text-sm font-extrabold text-orange-400 tabular-nums">🔥 ${p.dailyStreak || 0}d</span>
            </div>
            <button type="button" data-profile-launch="bjj"
              class="rounded-xl bg-tg-bg/70 border border-white/8 hover:border-amber-400/40 p-2.5 text-left transition active:scale-95">
              <p class="text-[9px] font-bold uppercase text-slate-400">🥋 Cinturón BJJ</p>
              <p class="font-display text-xs font-extrabold text-white mt-0.5 truncate flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0" style="background:${beltInfo.tier.bg}"></span>
                <span>${beltInfo.tier.label} · ${beltInfo.stripes}º</span>
              </p>
            </button>
            <button type="button" id="profile-go-referrals-btn"
              class="rounded-xl bg-tg-bg/70 border border-white/8 hover:border-tg-primary/40 p-2.5 text-left transition active:scale-95">
              <p class="text-[9px] font-bold uppercase text-slate-400">👥 Invitados PRO</p>
              <p class="font-display text-xs font-extrabold text-emerald-300 mt-0.5 tabular-nums">
                ${refs.count}/${refs.target} ${refs.proUnlocked ? '⭐' : '→ 3d PRO'}
              </p>
            </button>
          </div>

          <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-tg-bg/55 border border-white/5 text-[11px]">
            <span class="text-slate-400 font-semibold">🌆 Récord Roof Runner</span>
            <span class="font-display font-extrabold text-pink-400 tabular-nums">${formatNum(p.runnerBestDistance)}m</span>
          </div>

          <button id="hub-save-name-btn" type="button"
            class="w-full py-2.5 rounded-xl glass-subtle hover:bg-tg-card-hover text-xs font-extrabold text-tg-primary transition active:scale-[0.98]">
            Guardar nombre en todo el Hub
          </button>
        </div>

        ${
          !p.isPro
            ? renderProBannerHtml({
                headline: 'Pasate a F3nix PRO (desde 35 ⭐)',
                perk: 'Probá 7 días por 35 ⭐ o 30 días por 120 ⭐: cero anuncios y todo desbloqueado en las 21 apps.',
              })
            : ''
        }

        <!-- Ranking Global de la Comunidad -->
        <div class="glass-card rounded-2xl p-3.5 space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="font-display text-sm font-extrabold text-white">🏆 Ranking Global F3nix</h3>
            <span class="text-[10px] font-bold text-slate-400">XP acumulado</span>
          </div>
          <div class="space-y-1.5 max-h-64 overflow-y-auto thin-scroll">
            ${
              ranking.length === 0
                ? '<p class="text-xs text-slate-400 text-center py-4">Jugá tu primera partida para entrar al ranking.</p>'
                : ranking
                    .map((u, i) => {
                      const isMe = u.userId === p.id;
                      const medal = i === 0 ? '👑' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
                      return `
                      <div class="flex items-center justify-between px-3 py-2 rounded-xl ${
                        isMe ? 'bg-tg-primary/15 border border-tg-primary/40' : 'bg-tg-bg/65'
                      }">
                        <div class="flex items-center gap-2.5 min-w-0">
                          <span class="text-xs font-black w-6 text-center shrink-0">${medal}</span>
                          <div class="w-6 h-6 rounded-full bg-gradient-to-tr from-tg-primary to-tg-accent text-[11px] font-black text-white flex items-center justify-center shrink-0">
                            ${escapeHTML(getInitial(u.name, 'J'))}
                          </div>
                          <span class="text-xs font-bold truncate ${isMe ? 'text-tg-primary' : 'text-slate-100'}">
                            ${escapeHTML(u.name)} ${u.isPro ? '⭐' : ''}
                          </span>
                        </div>
                        <span class="text-xs font-black text-white tabular-nums shrink-0">Nv.${u.level} · ${formatNum(u.xp)} XP</span>
                      </div>
                    `;
                    })
                    .join('')
            }
          </div>
        </div>
      </div>
    `;

    bindShopTriggers(container, ctx);

    container.querySelectorAll('[data-profile-launch]').forEach((b) => {
      b.addEventListener('click', () => {
        soundEngine.play('click');
        ctx.openApp(b.dataset.profileLaunch);
      });
    });
    container.querySelector('#profile-go-referrals-btn')?.addEventListener('click', () => {
      soundEngine.play('click');
      activeTab = 'community';
      render();
    });

    const nameInput = container.querySelector('#hub-name-input');
    const avatarEl = container.querySelector('#hub-profile-avatar');
    nameInput.addEventListener('input', () => {
      avatarEl.textContent = getInitial(nameInput.value || 'J', 'J');
    });

    container.querySelector('#hub-save-name-btn').addEventListener('click', async () => {
      const val = nameInput.value.trim();
      if (!val) return;
      soundEngine.play('click');
      ctx.setPlayerName(val);
      try {
        const res = await api.bootstrap(val, ctx.state.tgCtx?.chatInstance);
        ctx.applyBootstrap(res);
        ctx.showToast('Nombre actualizado en todas las apps', '✓');
        renderProfile();
      } catch (err) {
        ctx.showToast(err.message, '⚠️');
      }
    });
  }

  function renderCommunity() {
    const p = ctx.state.profile || {};
    const labIdeas = ctx.state.hub?.labIdeas || [];
    const totalVotes = Math.max(1, labIdeas.reduce((acc, i) => acc + (i.votes || 0), 0));
    const comm = ctx.state.hub?.community || {};
    const refs = p.referrals || { count: 0, target: 5, proUnlocked: false };
    const refPct = Math.min(100, Math.round((refs.count / Math.max(1, refs.target)) * 100));

    container.innerHTML = `
      <div class="screen-enter space-y-3.5">
        <!-- Programa de Referidos Virales (+150 Coins + 3 días PRO) -->
        <div class="glass-featured rounded-2xl p-4 space-y-3 border border-amber-400/35">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="font-display text-sm font-extrabold text-white flex items-center gap-1.5">
                🎁 Invitá Amigos y Ganá PRO Gratis
              </h3>
              <p class="text-[11px] text-slate-300 mt-0.5 leading-snug">
                Cada amigo nuevo que entra con tu link te da <strong class="text-amber-300">+150 ⚡ Coins</strong> (y él recibe <strong class="text-emerald-300">+100 ⚡</strong>). Al llegar a <strong>5 amigos</strong> activás <strong class="text-amber-200">3 días de F3nix PRO gratis</strong>.
              </p>
            </div>
            <span class="text-[10px] font-black px-2 py-1 rounded-lg bg-amber-400/20 text-amber-200 border border-amber-400/40 shrink-0 tabular-nums">
              ${refs.count}/${refs.target}
            </span>
          </div>
          <div class="space-y-1">
            <div class="w-full h-2 rounded-full bg-tg-bg/80 overflow-hidden border border-white/10">
              <div class="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-400 transition-all duration-300" style="width:${refPct}%"></div>
            </div>
            <p class="text-[10px] font-bold ${refs.proUnlocked ? 'text-emerald-300' : 'text-slate-300'}">
              ${refs.proUnlocked ? '⭐ ¡Meta alcanzada! Ya desbloqueaste tus 3 días PRO (seguís ganando +150 ⚡ por amigo).' : `Te faltan ${Math.max(0, refs.target - refs.count)} amigo(s) para desbloquear 3 días PRO gratis.`}
            </p>
          </div>
          <button id="comm-share-hub-btn" type="button"
            class="btn-hero w-full py-3 rounded-xl text-white font-display font-extrabold text-xs transition active:scale-[0.98]">
            🚀 Compartir mi link de invitación (+150 ⚡)
          </button>
        </div>

        <!-- Tarjeta Comunidad Oficial -->
        <div class="glass-card rounded-2xl p-4 space-y-3">
          <div>
            <h3 class="font-display text-sm font-extrabold text-white flex items-center gap-1.5">
              📣 Comunidad Oficial F3nix
            </h3>
            <p class="text-[11px] text-slate-400 mt-0.5">
              Enterate de cada app nueva, torneos semanales y ganá F3nix Coins de bienvenida.
            </p>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button id="comm-channel-btn" type="button"
              class="p-3 rounded-2xl glass-subtle hover:bg-tg-card-hover border ${p.community?.channelClaimed ? 'border-emerald-400/35' : 'border-tg-primary/40'} text-left transition active:scale-95">
              <p class="text-xs font-extrabold text-white">📢 @f3nixtech</p>
              <p class="text-[10px] ${p.community?.channelClaimed ? 'text-emerald-300' : 'text-amber-300'} font-bold mt-1">
                ${p.community?.channelClaimed ? '✓ Canal · Bono cobrado' : 'Canal · Regalo +75 ⚡'}
              </p>
            </button>
            <button id="comm-group-btn" type="button"
              class="p-3 rounded-2xl glass-subtle hover:bg-tg-card-hover border ${p.community?.groupClaimed ? 'border-emerald-400/35' : 'border-tg-accent/40'} text-left transition active:scale-95">
              <p class="text-xs font-extrabold text-white">💬 Grupo Oficial</p>
              <p class="text-[10px] ${p.community?.groupClaimed ? 'text-emerald-300' : 'text-amber-300'} font-bold mt-1">
                ${p.community?.groupClaimed ? '✓ Chat · Bono cobrado' : 'Chat · Regalo +75 ⚡'}
              </p>
            </button>
          </div>
        </div>

        <!-- Laboratorio: Votá la próxima app -->
        <div class="glass-card rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="font-display text-sm font-extrabold text-white flex items-center gap-1.5">
                🧪 Laboratorio · Votá la próxima app
              </h3>
              <p class="text-[11px] text-slate-400 mt-0.5">Elegí qué construimos primero para la comunidad</p>
            </div>
          </div>

          <div class="space-y-2">
            ${labIdeas
              .map((idea) => {
                const pct = Math.round(((idea.votes || 0) / totalVotes) * 100);
                return `
                <button type="button" data-vote-idea="${escapeHTML(idea.id)}"
                  class="lab-vote-btn w-full text-left p-3 rounded-2xl glass-subtle hover:bg-tg-card-hover border ${
                    idea.votedByMe ? 'border-tg-primary/60 bg-tg-primary/10' : 'border-white/8'
                  } transition active:scale-[0.99] space-y-1.5">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="text-xs font-extrabold text-white truncate">${escapeHTML(idea.title)}</span>
                      <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-white/10 text-slate-300 shrink-0">${idea.badge}</span>
                    </div>
                    <span class="text-xs font-black ${idea.votedByMe ? 'text-tg-primary' : 'text-slate-300'} tabular-nums shrink-0">
                      ${idea.votedByMe ? '★' : '☆'} ${idea.votes}
                    </span>
                  </div>
                  <p class="text-[11px] text-slate-400 leading-snug">${escapeHTML(idea.description)}</p>
                  <div class="w-full h-1.5 rounded-full bg-white/8 overflow-hidden">
                    <div class="h-full rounded-full bg-gradient-to-r from-tg-primary to-tg-accent transition-all duration-300" style="width:${pct}%"></div>
                  </div>
                </button>
              `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;

    async function handleCommunityVisit(target, url) {
      soundEngine.play('click');
      triggerHaptic('medium');
      if (url) {
        openExternalTelegramLink(url);
      }
      try {
        const res = await api.claimCommunityBonus(target);
        ctx.updateProfile(res.profile);
        if (!res.alreadyClaimed) {
          soundEngine.play('powerup');
          ctx.showToast(res.message, '🎁');
        }
        renderCommunity();
      } catch (err) {
        ctx.showToast(err.message, '⚠️');
      }
    }

    container.querySelector('#comm-channel-btn').addEventListener('click', () =>
      handleCommunityVisit('channel', comm.channelUrl)
    );
    container.querySelector('#comm-group-btn').addEventListener('click', () =>
      handleCommunityVisit('group', comm.groupUrl)
    );

    container.querySelector('#comm-share-hub-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      triggerHaptic('medium');
      const refParam = p.id ? `ref_${p.id}` : '';
      const shareUrl = buildAppShareUrl({
        startParam: refParam,
        botUsername: ctx.state.config.botUsername,
        appShortName: ctx.state.config.appShortName,
        fallbackQuery: p.id ? { ref: p.id } : null,
      });
      const text = '🎁 Te regalé +100 ⚡ Coins en F3nix Hub (21 apps en Telegram): F3nix Blast 2.5D, Cyber Survivor 2099, Cosmos Merge, F3nix Empire, Pac-Man 256 y más 👇';
      await copyToClipboard(`${text}\n${shareUrl}`);
      shareViaTelegram({ shareUrl, text });
      ctx.showToast('¡Link personal copiado! Ganás +150 ⚡ por amigo nuevo', '🚀');
    });

    container.querySelectorAll('.lab-vote-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        triggerHaptic('selection');
        try {
          const res = await api.toggleLabVote(btn.dataset.voteIdea);
          ctx.state.hub.labIdeas = res.labIdeas;
          ctx.showToast(res.voted ? '¡Voto registrado en el Laboratorio!' : 'Voto retirado', '🧪');
          renderCommunity();
        } catch (err) {
          ctx.showToast(err.message, '⚠️');
        }
      });
    });
  }

  render();

  return {
    setTab(tab) {
      activeTab = tab;
      ctx.hubTab = tab;
      render();
    },
    onProfileUpdated() {
      render();
    },
    unmount() {},
  };
}
