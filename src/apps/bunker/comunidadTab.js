/**
 * Búnker IA — Pestaña "Comunidad / Red":
 * 1) Rango de Inteligencia (Curioso -> Analista -> Agente -> Centinela -> Comandante)
 * 2) Tarjetas de Alerta Rápida para Grupos ("Alertar a mi grupo" en 1 toque)
 * 3) Muro de Reportes Verificados por la Comunidad (5+ reportes -> Alerta Verificada)
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { escapeHTML, formatNum } from '../../core/utils.js';
import { renderProBannerHtml, bindShopTriggers } from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const RANKS = [
  { name: 'Curioso', icon: '🧭', minXp: 0 },
  { name: 'Analista', icon: '📡', minXp: 500 },
  { name: 'Agente', icon: '🕵️', minXp: 1500 },
  { name: 'Centinela', icon: '🛡️', minXp: 3500 },
  { name: 'Comandante', icon: '👑', minXp: 6000 },
];

function computeRankInfo(xp = 0) {
  let current = RANKS[0];
  let next = RANKS[1];
  for (let i = 0; i < RANKS.length; i += 1) {
    if (xp >= RANKS[i].minXp) {
      current = RANKS[i];
      next = RANKS[i + 1] || null;
    }
  }
  const pct = next
    ? Math.min(100, Math.round(((xp - current.minXp) / Math.max(1, next.minXp - current.minXp)) * 100))
    : 100;
  return { current, next, pct };
}

const CAT_LABELS = {
  phishing: '🔗 Phishing',
  whatsapp: '💬 WhatsApp',
  banco: '🏦 Banco',
  correo: '📦 Correo',
  otro: '⚠️ Otro',
};

export function renderComunidadTab(stage, bunkerCtx, opts = {}) {
  const ctx = bunkerCtx.hubCtx;
  const data = bunkerCtx.state.data || {};
  const scamAlerts = Array.isArray(data.scamAlerts) ? data.scamAlerts : [];
  let reportPrefill = opts.reportPrefill || '';

  function render() {
    const p = ctx.state.profile || {};
    const wall = bunkerCtx.state.reportsWall || [];
    const { current, next, pct } = computeRankInfo(p.xp || 0);

    stage.innerHTML = `
      <div class="screen-enter space-y-3.5">
        <!-- 1. RANGO DE INTELIGENCIA -->
        <div class="glass-card rounded-2xl p-3.5 border border-teal-400/25 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-500/25 to-cyan-500/25 border border-teal-400/40 flex items-center justify-center text-2xl shrink-0">
                ${current.icon}
              </div>
              <div class="min-w-0">
                <p class="text-[10px] font-extrabold uppercase tracking-wider text-teal-300">Rango Búnker IA</p>
                <h3 class="font-display text-base font-extrabold text-white leading-tight">${current.name}</h3>
                <p class="text-[11px] text-slate-400">
                  ${formatNum(p.xp || 0)} XP ${next ? `· Faltan ${formatNum(next.minXp - (p.xp || 0))} XP para ${next.name}` : '· ¡Rango máximo!'}
                </p>
              </div>
            </div>
            <div class="text-right shrink-0">
              <p class="text-xs font-black text-amber-300 tabular-nums">⚡ ${formatNum(p.coins || 0)}</p>
              <p class="text-[10px] text-orange-300 font-bold">🔥 ${p.dailyStreak || 0}d racha</p>
            </div>
          </div>

          <div class="w-full h-2 rounded-full bg-tg-bg/85 overflow-hidden border border-white/8">
            <div class="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400 transition-all" style="width:${Math.max(4, pct)}%"></div>
          </div>

          <div class="grid grid-cols-2 gap-1.5">
            <button id="bk-go-hub-rank" type="button"
              class="py-2 rounded-xl glass-subtle hover:bg-tg-card-hover text-[11px] font-bold text-slate-200 transition">
              🏆 Ranking Global Hub
            </button>
            <button id="bk-go-hub-comm" type="button"
              class="py-2 rounded-xl glass-subtle hover:bg-tg-card-hover text-[11px] font-bold text-teal-200 transition">
              📣 Canal & Grupo Oficial
            </button>
          </div>
        </div>

        <!-- 2. TARJETAS DE ALERTA RÁPIDA PARA GRUPOS -->
        <div class="space-y-2">
          <div class="flex items-center justify-between px-1">
            <h3 class="font-display text-xs font-extrabold uppercase tracking-wider text-rose-300">
              🚨 Tarjetas de Alerta Rápida
            </h3>
            <span class="text-[10px] text-slate-400">Reenvialas a grupos familiares</span>
          </div>

          <div class="space-y-2">
            ${scamAlerts
              .map(
                (a, i) => `
              <div class="rounded-2xl bg-gradient-to-br from-rose-500/15 via-[#121826] to-amber-500/10 border border-rose-400/35 p-3.5 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-500 text-white">
                    ALERTA ACTIVA
                  </span>
                  <span class="text-[10px] font-bold text-rose-200/90">${escapeHTML(a.channel)}</span>
                </div>
                <h4 class="font-display text-sm font-extrabold text-white leading-snug">${escapeHTML(a.title)}</h4>
                <p class="text-[11px] text-slate-200 leading-snug">${escapeHTML(a.summary)}</p>
                <p class="text-[11px] font-bold text-emerald-300 bg-tg-bg/70 rounded-lg px-2.5 py-1.5 border border-emerald-400/20">
                  🛡️ ${escapeHTML(a.tip)}
                </p>
                <button type="button" data-alert-share="${i}"
                  class="w-full py-2 rounded-xl bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/45 text-xs font-extrabold text-white transition active:scale-95">
                  📣 Alertar a mi grupo
                </button>
              </div>
            `
              )
              .join('')}
          </div>
        </div>

        <!-- 3. MURO DE REPORTES VERIFICADOS POR LA COMUNIDAD -->
        <div class="glass-card rounded-2xl p-3.5 space-y-3 border border-cyan-400/25">
          <div>
            <h3 class="font-display text-sm font-extrabold text-white flex items-center gap-1.5">
              🧱 Muro de Reportes Comunitario
            </h3>
            <p class="text-[11px] text-slate-400">
              Reportá un link o número trampa (+25 ⚡). Con 5 reportes distintos se convierte en Alerta Verificada para todos.
            </p>
          </div>

          <form id="bk-report-form" class="space-y-2">
            <input id="bk-rep-target" type="text" maxlength="90" value="${escapeHTML(reportPrefill)}"
              placeholder="Ej: correo-pagos.xyz o +54 9 11 5555-1234"
              class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 outline-none" />

            <div class="grid grid-cols-5 gap-1">
              ${Object.entries(CAT_LABELS)
                .map(
                  ([key, label], idx) => `
                <label class="cursor-pointer">
                  <input type="radio" name="rep_cat" value="${key}" ${idx === 0 ? 'checked' : ''} class="peer hidden" />
                  <span class="block text-center py-1.5 px-1 rounded-lg text-[10px] font-bold border border-white/10 bg-tg-bg/70 text-slate-400 peer-checked:bg-cyan-500/25 peer-checked:text-cyan-200 peer-checked:border-cyan-400/50 truncate">
                    ${label.split(' ')[0]}
                  </span>
                </label>
              `
                )
                .join('')}
            </div>

            <textarea id="bk-rep-desc" rows="2" maxlength="180"
              placeholder="Contá brevemente cómo intentaron estafar (ej. pedían código de 6 dígitos por WhatsApp)..."
              class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-cyan-400 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 outline-none resize-none"></textarea>

            <button id="bk-rep-submit" type="submit"
              class="btn-hero-bunker w-full py-2.5 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              🚨 Reportar y ayudar a la comunidad (+25 ⚡)
            </button>
          </form>

          <!-- Lista viva del muro -->
          <div class="space-y-2 pt-2 border-t border-white/8">
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Últimos patrones reportados</span>
              <span class="text-[10px] text-slate-500">${wall.length} activos</span>
            </div>

            ${
              wall.length === 0
                ? '<p class="text-xs text-slate-400 text-center py-3">Todavía no hay reportes nuevos hoy. ¡Sé el primero en advertir una estafa y sumá +25 ⚡!</p>'
                : wall
                    .map(
                      (r, idx) => `
                  <div class="rounded-xl p-3 border ${r.verifiedCommunity ? 'bg-rose-500/15 border-rose-400/50' : 'bg-tg-bg/75 border-white/8'} space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-mono font-extrabold text-white truncate">${escapeHTML(r.displayTarget)}</span>
                      <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full shrink-0 ${
                        r.verifiedCommunity
                          ? 'bg-rose-500 text-white'
                          : 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                      }">
                        ${r.verifiedCommunity ? `✅ VERIFICADA (${r.reportCount})` : `${r.reportCount}/5 reportes`}
                      </span>
                    </div>
                    <p class="text-[11px] text-slate-300 leading-snug">${escapeHTML(r.description)}</p>
                    <div class="flex items-center justify-between pt-0.5">
                      <span class="text-[10px] text-slate-400">${CAT_LABELS[r.category] || '⚠️ Reporte'}</span>
                      <button type="button" data-wall-share="${idx}"
                        class="text-[10px] font-extrabold text-teal-300 hover:text-teal-200">
                        📣 Alertar grupo →
                      </button>
                    </div>
                  </div>
                `
                    )
                    .join('')
            }
          </div>
        </div>

        ${
          !p.isPro
            ? renderProBannerHtml({
                headline: 'Centinela PRO · 120 ⭐/mes',
                perk: 'Multiplicá tu protección con análisis IA ilimitados y cero anuncios.',
              })
            : ''
        }
      </div>
    `;

    bindShopTriggers(stage, ctx);

    stage.querySelector('#bk-go-hub-rank')?.addEventListener('click', () => {
      soundEngine.play('click');
      ctx.hubTab = 'profile';
      ctx.openApp('hub');
    });
    stage.querySelector('#bk-go-hub-comm')?.addEventListener('click', () => {
      soundEngine.play('click');
      ctx.hubTab = 'community';
      ctx.openApp('hub');
    });

    const shareUrl = buildAppShareUrl({
      startParam: 'bunker',
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
      fallbackQuery: { app: 'bunker' },
    });

    stage.querySelectorAll('[data-alert-share]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        const a = scamAlerts[Number(btn.dataset.alertShare)];
        if (!a) return;
        const text = `🚨 ALERTA ANTI-ESTAFA (Búnker IA)\n⚠️ ${a.title} (${a.channel})\n${a.summary}\n🛡️ Consejo: ${a.tip}\nVerificá enlaces y mensajes gratis acá:`;
        await copyToClipboard(`${text}\n${shareUrl}`);
        shareViaTelegram({ shareUrl, text });
        ctx.showToast('Tarjeta de alerta lista para enviar', '🚨');
      });
    });

    stage.querySelectorAll('[data-wall-share]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        const r = wall[Number(btn.dataset.wallShare)];
        if (!r) return;
        const text = `🧱 ALERTA COMUNITARIA BÚNKER IA\n⚠️ Patrón reportado (${r.reportCount} veces): ${r.displayTarget}\nDetalle: ${r.description}\nVerificá si un enlace es estafa acá:`;
        await copyToClipboard(`${text}\n${shareUrl}`);
        shareViaTelegram({ shareUrl, text });
      });
    });

    stage.querySelector('#bk-report-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const target = stage.querySelector('#bk-rep-target')?.value.trim() || '';
      const description = stage.querySelector('#bk-rep-desc')?.value.trim() || '';
      const category = stage.querySelector('input[name="rep_cat"]:checked')?.value || 'phishing';
      if (target.length < 4 || description.length < 8) {
        ctx.showToast('Completá el enlace/número y una breve descripción', '🧱');
        return;
      }

      const submitBtn = stage.querySelector('#bk-rep-submit');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Publicando...';

      try {
        const res = await api.submitBunkerReport({
          target,
          category,
          description,
          reporterName: ctx.getPlayerName(),
        });
        if (res.profile) ctx.updateProfile(res.profile);
        if (res.reportsWall) bunkerCtx.setReportsWall(res.reportsWall);
        reportPrefill = '';
        soundEngine.play('correct');
        triggerHaptic('success');
        ctx.showToast(
          res.duplicated
            ? 'Ya habías reportado este patrón antes'
            : `¡Reporte publicado! +${res.coinsAward} ⚡ F3nix Coins`,
          '🧱'
        );
        render();
      } catch (err) {
        ctx.showToast(err.message || 'No se pudo enviar el reporte', '⚠️');
        submitBtn.disabled = false;
        submitBtn.textContent = '🚨 Reportar y ayudar a la comunidad (+25 ⚡)';
      }
    });
  }

  render();
  return () => {};
}
