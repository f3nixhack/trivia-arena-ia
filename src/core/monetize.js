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
