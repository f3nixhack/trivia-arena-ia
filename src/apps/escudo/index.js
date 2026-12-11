/**
 * Módulo #2 de F3nix Hub: 🛡️ Escudo Chat (Detector de Estafas y Enlaces Sospechosos con IA).
 * Estética: Ciberseguridad / Minimalismo Clínico con semáforo de alto contraste.
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { escapeHTML } from '../../core/utils.js';
import { renderProBannerHtml, bindShopTriggers } from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const SAMPLE_SCAM =
  'Correo Argentino: Tu paquete está retenido en aduana por dirección incompleta. Pagá el arancel en 24hs desde http://correoargentino-envios.xyz/pagar o será devuelto.';
const SAMPLE_SAFE =
  'Hola! Te paso la dirección del cumpleaños de Sofi el sábado a las 21hs, traé algo para tomar.';

export function mountEscudoApp(container, ctx) {
  let history = [];
  let lastAnalysis = null;
  let scanning = false;

  container.innerHTML = `
    <div class="screen-enter flex-1 flex flex-col gap-3.5">
      <!-- Encabezado Clínico -->
      <div class="glass-shield rounded-2xl p-4 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <div class="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-xl">🛡️</div>
            <div>
              <h2 class="font-display text-base font-extrabold text-white leading-tight">Escudo Chat IA</h2>
              <p class="text-[11px] text-sky-200/80">Detector de phishing, links falsos y estafas</p>
            </div>
          </div>
          <span id="esc-quota-pill" class="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-200 border border-sky-400/35 shrink-0">
            3 / 3 hoy
          </span>
        </div>
        <p class="text-[11px] text-slate-300/90 leading-snug">
          Pegá un SMS, mensaje bancario o link dudoso. También podés <strong>reenviarlo directo al chat de @F3nixBot</strong> para recibir el diagnóstico en 2 segundos.
        </p>
      </div>

      <!-- Entrada de texto / enlace -->
      <div class="glass-card rounded-2xl p-3.5 space-y-3">
        <div class="flex items-center justify-between">
          <label for="esc-input" class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Mensaje o enlace sospechoso
          </label>
          <button id="esc-clear-btn" type="button" class="text-[11px] font-bold text-slate-400 hover:text-white">Limpiar</button>
        </div>

        <textarea id="esc-input" rows="4" maxlength="1800"
          placeholder="Pegá acá el mensaje completo o link que te llegó por WhatsApp, SMS o Telegram..."
          class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20 rounded-xl p-3 text-sm text-white placeholder-slate-500 outline-none transition resize-none leading-snug"></textarea>

        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="text-[10px] font-bold text-slate-500">Probar ejemplo:</span>
          <button id="esc-demo-scam" type="button" class="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-400/30 hover:bg-rose-500/25 transition">
            🔴 Falso Correo
          </button>
          <button id="esc-demo-safe" type="button" class="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/25 transition">
            🟢 Mensaje normal
          </button>
        </div>

        <button id="esc-analyze-btn" type="button"
          class="btn-hero-shield w-full py-3.5 px-5 rounded-xl text-white font-display font-extrabold text-sm transition active:scale-[0.98] flex items-center justify-center gap-2">
          <span>🔍</span>
          <span id="esc-analyze-text">Analizar con Escudo IA</span>
        </button>
      </div>

      <!-- Resultado Semáforo Clínico -->
      <div id="esc-result-box" class="hidden screen-enter"></div>

      <!-- Upsell Escudo Ilimitado / Anuncio +2 -->
      <div id="esc-monetize-row"></div>

      <!-- Historial reciente -->
      <div id="esc-history-card" class="hidden glass-card rounded-2xl p-3.5 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Últimos análisis</span>
          <span class="text-[10px] text-slate-500">Solo visibles para vos</span>
        </div>
        <div id="esc-history-list" class="space-y-1.5"></div>
      </div>
    </div>
  `;

  const q = (s) => container.querySelector(s);

  function syncQuota() {
    const p = ctx.state.profile || {};
    q('#esc-quota-pill').textContent = p.isPro
      ? '∞ PRO'
      : `${p.escudoScansRemaining ?? 3} / ${p.escudoScansLimit ?? 3} hoy`;

    const row = q('#esc-monetize-row');
    if (row) {
      if (p.isPro) {
        row.innerHTML = '';
      } else {
        row.innerHTML = `
          <div class="space-y-2">
            <button id="esc-ad-plus2-btn" type="button"
              class="w-full py-2.5 px-3 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-xs font-extrabold transition active:scale-95">
              🎬 Sumar +2 análisis gratis hoy (anuncio 15s)
            </button>
            ${renderProBannerHtml({
              headline: 'Escudo Chat Ilimitado · F3nix PRO',
              perk: 'Protegé todos tus grupos familiares sin límites diarios ni anuncios.',
            })}
          </div>
        `;
        bindShopTriggers(row, ctx);
        const adBtn = row.querySelector('#esc-ad-plus2-btn');
        if (adBtn) {
          adBtn.addEventListener('click', async () => {
            soundEngine.play('click');
            adBtn.disabled = true;
            try {
              await ctx.watchRewardedAd('escudo');
              syncQuota();
            } catch (err) {
              adBtn.disabled = false;
              ctx.showToast(err?.message || err?.description || 'Anuncio cancelado', '⚠️');
            }
          });
        }
      }
    }
  }

  function renderResult(res) {
    lastAnalysis = res;
    const box = q('#esc-result-box');
    box.classList.remove('hidden');

    const theme =
      res.verdict === 'danger'
        ? {
            bg: 'bg-rose-500/15 border-rose-400/50',
            badge: 'bg-rose-500 text-white',
            label: 'PELIGRO · POSIBLE ESTAFA',
            light: '🔴',
            bar: 'from-amber-400 to-rose-500',
            text: 'text-rose-300',
          }
        : res.verdict === 'warning'
          ? {
              bg: 'bg-amber-500/15 border-amber-400/50',
              badge: 'bg-amber-500 text-slate-950',
              label: 'DUDOSO · EXTREMAR PRECAUCIÓN',
              light: '🟡',
              bar: 'from-sky-400 to-amber-400',
              text: 'text-amber-300',
            }
          : {
              bg: 'bg-emerald-500/15 border-emerald-400/50',
              badge: 'bg-emerald-500 text-slate-950',
              label: 'BAJO RIESGO · SIN SEÑALES GRAVES',
              light: '🟢',
              bar: 'from-emerald-400 to-cyan-400',
              text: 'text-emerald-300',
            };

    box.innerHTML = `
      <div class="rounded-2xl border p-4 space-y-3 ${theme.bg} backdrop-blur-md">
        <!-- Semáforo gigante -->
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-12 h-12 rounded-2xl bg-tg-bg/80 border border-white/10 flex items-center justify-center text-2xl shrink-0">
              ${theme.light}
            </div>
            <div class="min-w-0">
              <span class="inline-block text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${theme.badge}">
                ${theme.label}
              </span>
              <h3 class="font-display text-base font-extrabold text-white mt-1 leading-tight">
                ${escapeHTML(res.headline)}
              </h3>
            </div>
          </div>
          <div class="text-right shrink-0">
            <p class="text-[10px] font-bold uppercase text-slate-400">Riesgo</p>
            <p class="font-display text-xl font-black ${theme.text} tabular-nums leading-none">${res.riskScore}%</p>
          </div>
        </div>

        <div class="w-full h-2 rounded-full bg-tg-bg/80 overflow-hidden border border-white/5">
          <div class="h-full rounded-full bg-gradient-to-r ${theme.bar}" style="width:${Math.max(6, res.riskScore)}%"></div>
        </div>

        <p class="text-xs text-slate-100 leading-relaxed">${escapeHTML(res.summary)}</p>

        <!-- Señales detectadas -->
        <div class="rounded-xl bg-tg-bg/75 border border-white/8 p-3 space-y-1.5">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Señales detectadas</p>
          <ul class="space-y-1.5">
            ${(res.redFlags || [])
              .map(
                (f) => `
              <li class="text-xs text-slate-200 flex items-start gap-2 leading-snug">
                <span class="mt-0.5 shrink-0">${res.verdict === 'safe' ? '✓' : '⚠️'}</span>
                <span>${escapeHTML(f)}</span>
              </li>
            `
              )
              .join('')}
          </ul>
        </div>

        <!-- Qué hacer ahora -->
        <div class="rounded-xl bg-white/[0.06] border border-white/10 p-3">
          <p class="text-[10px] font-extrabold uppercase tracking-wider text-sky-300 mb-0.5">Qué hacer ahora</p>
          <p class="text-xs font-semibold text-white leading-snug">${escapeHTML(res.recommendation)}</p>
        </div>

        <div class="grid grid-cols-2 gap-2 pt-0.5">
          <button id="esc-share-alert-btn" type="button"
            class="py-2.5 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold text-white transition active:scale-95">
            📣 Alertar al grupo
          </button>
          <button id="esc-copy-report-btn" type="button"
            class="py-2.5 px-3 rounded-xl glass-subtle hover:bg-tg-card-hover text-xs font-bold text-slate-200 transition active:scale-95">
            📋 Copiar informe
          </button>
        </div>

        <p class="text-[10px] text-slate-400 text-center leading-tight">${escapeHTML(res.disclaimer)}</p>
      </div>
    `;

    const shareText = `🛡️ ALERTA ESCUDO CHAT (${theme.light} Riesgo ${res.riskScore}%)\n${res.headline}\n${res.summary}\n👉 ${res.recommendation}\nAnalizá mensajes sospechosos gratis acá:`;
    const shareUrl = buildAppShareUrl({
      startParam: 'escudo',
      botUsername: ctx.state.config.botUsername,
      appShortName: ctx.state.config.appShortName,
      fallbackQuery: { app: 'escudo' },
    });

    q('#esc-share-alert-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      await copyToClipboard(`${shareText}\n${shareUrl}`);
      shareViaTelegram({ shareUrl, text: shareText });
      ctx.showToast('Alerta lista para enviar a tu grupo', '🛡️');
    });

    q('#esc-copy-report-btn').addEventListener('click', async () => {
      soundEngine.play('click');
      await copyToClipboard(`${shareText}\n${shareUrl}`);
      ctx.showToast('Informe copiado al portapapeles', '📋');
    });
  }

  function renderHistory() {
    const card = q('#esc-history-card');
    if (!history.length) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    q('#esc-history-list').innerHTML = history
      .map((item) => {
        const icon = item.verdict === 'danger' ? '🔴' : item.verdict === 'warning' ? '🟡' : '🟢';
        return `
          <div class="px-3 py-2 rounded-xl bg-tg-bg/65 border border-white/5 flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-2 min-w-0">
              <span class="shrink-0">${icon}</span>
              <p class="text-[11px] font-semibold text-slate-200 truncate">${escapeHTML(item.input_preview)}</p>
            </div>
            <span class="text-[11px] font-black text-slate-300 tabular-nums shrink-0">${item.risk_score}%</span>
          </div>
        `;
      })
      .join('');
  }

  async function runScan() {
    if (scanning) return;
    const text = q('#esc-input').value.trim();
    if (text.length < 6) {
      triggerHaptic('warning');
      ctx.showToast('Pegá un mensaje o enlace para analizar', '🔍');
      q('#esc-input').focus();
      return;
    }

    scanning = true;
    soundEngine.play('click');
    triggerHaptic('medium');
    const btn = q('#esc-analyze-btn');
    btn.disabled = true;
    q('#esc-analyze-text').textContent = 'Analizando señales y URLs...';

    try {
      const res = await api.analyzeEscudo(text);
      ctx.updateProfile(res.profile);
      history = res.history || history;
      renderResult(res.result);
      renderHistory();
      if (res.result.verdict === 'danger') {
        soundEngine.play('wrong');
        triggerHaptic('error');
      } else if (res.result.verdict === 'warning') {
        soundEngine.play('tick');
        triggerHaptic('warning');
      } else {
        soundEngine.play('correct');
        triggerHaptic('success');
      }
    } catch (err) {
      triggerHaptic('error');
      if (err.code === 'ESCUDO_LIMIT_REACHED') {
        ctx.showToast('Sin análisis gratis hoy · Mirá un anuncio corto para sumar +2', '🎬');
        ctx.openShop();
      } else {
        ctx.showToast(err.message || 'No se pudo completar el análisis.', '⚠️');
      }
    } finally {
      scanning = false;
      btn.disabled = false;
      q('#esc-analyze-text').textContent = 'Analizar con Escudo IA';
    }
  }

  q('#esc-analyze-btn').addEventListener('click', runScan);
  q('#esc-clear-btn').addEventListener('click', () => {
    soundEngine.play('click');
    q('#esc-input').value = '';
    q('#esc-result-box').classList.add('hidden');
  });
  q('#esc-demo-scam').addEventListener('click', () => {
    soundEngine.play('click');
    q('#esc-input').value = SAMPLE_SCAM;
  });
  q('#esc-demo-safe').addEventListener('click', () => {
    soundEngine.play('click');
    q('#esc-input').value = SAMPLE_SAFE;
  });

  syncQuota();
  api.getEscudoHistory().then((r) => {
    history = r.history || [];
    renderHistory();
  }).catch(() => {});

  return {
    onProfileUpdated() {
      syncQuota();
    },
    unmount() {},
  };
}
