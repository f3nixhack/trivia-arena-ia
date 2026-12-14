/**
 * Kit reutilizable de monetización de F3nix Hub (Adsgram Rewarded Video 64949 + Telegram Stars).
 * Toda app presente y futura usa estos componentes para maximizar ingresos sin frenar la viralidad.
 */
import { soundEngine } from '../audio.js';
import { triggerHaptic } from '../telegram.js';

/**
 * Monta un botón de "Duplicar recompensa x2" después de cualquier partida (tasa de clic más alta en juegos móviles).
 */
export function attachDoubleRewardButton(buttonEl, ctx, { baseCoins = 40, onDoubled = null } = {}) {
  if (!buttonEl) return;
  const bonus = Math.max(25, Math.min(120, Math.round(Number(baseCoins || 40))));
  const isPro = Boolean(ctx.state.profile?.isPro);

  if (isPro) {
    buttonEl.classList.add('hidden');
    return;
  }

  buttonEl.classList.remove('hidden');
  buttonEl.disabled = false;
  buttonEl.innerHTML = `🎬 Duplicar premio (+${bonus} ⚡ extra · 15s)`;

  buttonEl.onclick = async () => {
    if (buttonEl.disabled) return;
    soundEngine.play('click');
    triggerHaptic('medium');
    buttonEl.disabled = true;
    buttonEl.textContent = 'Abriendo anuncio...';
    try {
      await ctx.watchRewardedAd('double_reward', { amount: bonus });
      buttonEl.textContent = `✓ ¡Premio duplicado! (+${bonus} ⚡)`;
      buttonEl.className =
        'w-full py-3 px-4 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 font-display font-extrabold text-xs text-center';
      if (onDoubled) onDoubled(bonus);
    } catch (err) {
      buttonEl.disabled = false;
      buttonEl.innerHTML = `🎬 Duplicar premio (+${bonus} ⚡ extra · 15s)`;
      ctx.showToast(err?.message || err?.description || 'Anuncio no disponible o cancelado', '⚠️');
    }
  };
}

/**
 * Renderiza una tarjeta compacta de upsell a F3nix PRO (120 ⭐) adaptable a cualquier app.
 */
export function renderProBannerHtml({ headline, perk }) {
  return `
    <button type="button" data-open-f3nix-shop
      class="w-full text-left p-3 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-violet-500/15 hover:brightness-110 border border-amber-400/35 flex items-center justify-between gap-3 transition active:scale-[0.985]">
      <div class="min-w-0">
        <p class="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
          <span>⭐</span> ${headline}
        </p>
        <p class="text-[10px] text-slate-300/85 mt-0.5 leading-snug">${perk}</p>
      </div>
      <span class="px-2.5 py-1.5 rounded-xl bg-amber-400/20 border border-amber-400/45 text-amber-300 text-[11px] font-black shrink-0">
        Ver PRO
      </span>
    </button>
  `;
}

export function bindShopTriggers(root, ctx) {
  root.querySelectorAll('[data-open-f3nix-shop]').forEach((el) => {
    el.addEventListener('click', () => {
      soundEngine.play('click');
      ctx.openShop();
    });
  });
}

/**
 * Prompt contextual cuando al usuario le faltan Coins para desbloquear un auto, nave, skin o kimono.
 * Permite ganar +75 Coins gratis mirando 1 anuncio corto o abrir F3nix PRO Semanal (35 ⭐).
 */
export function showQuickCoinsPrompt(ctx, { itemName = 'este item', priceCoins = 0, onCoinsAdded = null } = {}) {
  const currentCoins = ctx.state.profile?.coins ?? 0;
  const missing = Math.max(1, Number(priceCoins || 0) - currentCoins);

  const existing = document.getElementById('f3nix-quick-coins-modal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'f3nix-quick-coins-modal';
  modal.className =
    'fixed inset-0 z-[65] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4';
  modal.innerHTML = `
    <div class="sheet-enter w-full max-w-md bg-[#0B1120] border-t sm:border border-amber-400/35 rounded-t-3xl sm:rounded-3xl p-5 space-y-3.5 shadow-2xl">
      <div class="w-10 h-1 rounded-full bg-white/15 mx-auto -mt-1 sm:hidden"></div>
      <div class="flex items-start justify-between gap-2">
        <div>
          <p class="text-[10px] font-black uppercase tracking-wider text-amber-300">⚡ Te faltan ${missing} Coins</p>
          <h4 class="font-display text-base font-extrabold text-white mt-0.5">Desbloqueá ${String(itemName).replace(/[<>&"]/g, '')}</h4>
          <p class="text-[11px] text-slate-300 mt-0.5">
            Tenés <strong>${currentCoins} ⚡</strong> y cuesta <strong>${priceCoins} ⚡</strong>. Sumá Coins gratis o desbloqueá todo con PRO.
          </p>
        </div>
        <button id="qcm-close" type="button" class="w-8 h-8 rounded-xl glass-subtle text-slate-400 hover:text-white font-bold flex items-center justify-center shrink-0">✕</button>
      </div>
      <div class="space-y-2">
        <button id="qcm-ad-btn" type="button"
          class="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-display font-black text-xs shadow-lg active:scale-95 transition">
          🎬 Ganar +75 ⚡ gratis (anuncio 15s)
        </button>
        <button id="qcm-pro-btn" type="button"
          class="w-full py-2.5 px-4 rounded-xl bg-amber-500/15 border border-amber-400/45 text-amber-200 font-display font-extrabold text-xs active:scale-95 transition">
          ⭐ Todo desbloqueado · PRO desde 35 ⭐
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const close = () => modal.remove();
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  modal.querySelector('#qcm-close').addEventListener('click', close);

  modal.querySelector('#qcm-pro-btn').addEventListener('click', () => {
    soundEngine.play('click');
    close();
    ctx.openShop();
  });

  const adBtn = modal.querySelector('#qcm-ad-btn');
  adBtn.addEventListener('click', async () => {
    soundEngine.play('click');
    triggerHaptic('medium');
    adBtn.disabled = true;
    adBtn.textContent = 'Abriendo anuncio...';
    try {
      await ctx.watchRewardedAd('coins');
      close();
      if (onCoinsAdded) onCoinsAdded();
    } catch (err) {
      adBtn.disabled = false;
      adBtn.textContent = '🎬 Ganar +75 ⚡ gratis (anuncio 15s)';
      ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
    }
  });
}

/**
 * Switch reutilizable 🌍 Global | 👥 Mi Grupo para rankings diarios.
 */
export function renderLeaderboardScopeToggleHtml(scope = 'global') {
  return `
    <div class="inline-flex items-center bg-tg-bg/85 p-0.5 rounded-lg border border-white/10 text-[10px] font-extrabold">
      <button type="button" data-lb-scope="global"
        class="px-2 py-0.5 rounded-md transition ${scope === 'global' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'}">
        🌍 Global
      </button>
      <button type="button" data-lb-scope="group"
        class="px-2 py-0.5 rounded-md transition ${scope === 'group' ? 'bg-tg-primary/25 text-tg-primary' : 'text-slate-400 hover:text-white'}">
        👥 Grupo
      </button>
    </div>
  `;
}
