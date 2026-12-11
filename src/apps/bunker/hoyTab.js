/**
 * Búnker IA — Pestaña "Hoy" (Noticias Inteligentes):
 * 1) Resumen Hablado ("Modo Audio / Viaje") con window.speechSynthesis ($0)
 * 2) Resumen en 60 Segundos (5 noticias + Contexto en 3 Pasos desplegable)
 * 3) Detector de Clickbait ("Sin Humo") con IA + cuota monetizable
 * 4) Alerta de Estafas de la Semana (test interactivo de 3 preguntas + x2 Adsgram)
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { escapeHTML } from '../../core/utils.js';
import { radioEngine } from '../../core/radioEngine.js';
import { attachDoubleRewardButton, renderProBannerHtml, bindShopTriggers } from '../../core/monetize.js';
import { triggerHaptic, copyToClipboard } from '../../telegram.js';

const DEMO_CLICKBAIT =
  '¡URGENTE! NO VAS A CREER lo que pasará con WhatsApp este lunes si no tocás este botón secreto 😱';

export function renderHoyTab(stage, bunkerCtx) {
  const ctx = bunkerCtx.hubCtx;
  const data = bunkerCtx.state.data || {};
  const briefing = Array.isArray(data.briefing) ? data.briefing : [];
  const scamQuiz = Array.isArray(data.scamQuiz) ? data.scamQuiz : [];

  // Estado del reproductor Modo Audio (window.speechSynthesis)
  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  let audioPlaying = false;
  let audioIndex = -1;
  let audioRate = 1.05;
  let audioSessionToken = 0;

  // Estado del Test Anti-Estafa
  let quizIndex = 0;
  let quizCorrect = 0;
  let quizAnswered = false;
  let quizFinished = false;

  const p = ctx.state.profile || {};
  const scansLabel = p.isPro ? '∞ PRO' : `${p.escudoScansRemaining ?? 3}/${p.escudoScansLimit ?? 3} hoy`;

  stage.innerHTML = `
    <div class="screen-enter space-y-3.5">
      <!-- 1. MODO AUDIO / VIAJE ($0 speechSynthesis) -->
      <div class="glass-card rounded-2xl p-3.5 border border-teal-400/25 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <div id="audio-orb" class="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500/25 to-cyan-500/25 border border-teal-400/40 flex items-center justify-center text-lg shrink-0">
              🎧
            </div>
            <div class="min-w-0">
              <p class="font-display text-xs font-extrabold text-white leading-tight">Modo Audio · Viaje</p>
              <p id="audio-status-text" class="text-[11px] text-teal-200/80 truncate mt-0.5">
                ${speechSupported ? `Escuchá las ${briefing.length} noticias en 60s sin mirar` : 'Audio no disponible en este navegador'}
              </p>
            </div>
          </div>
          <button id="audio-rate-btn" type="button"
            class="px-2 py-1 rounded-lg bg-tg-bg/80 border border-white/10 text-[10px] font-black text-slate-200 hover:text-white shrink-0">
            1.0×
          </button>
        </div>

        <div class="grid grid-cols-3 gap-1.5">
          <button id="audio-play-btn" type="button" ${!speechSupported ? 'disabled' : ''}
            class="col-span-2 btn-hero-bunker py-2.5 px-3 rounded-xl text-white font-display font-extrabold text-xs transition active:scale-95 disabled:opacity-40 flex items-center justify-center gap-1.5">
            <span id="audio-play-icon">▶</span>
            <span id="audio-play-label">Escuchar noticias de hoy</span>
          </button>
          <button id="audio-next-btn" type="button" ${!speechSupported ? 'disabled' : ''}
            class="py-2.5 px-2 rounded-xl glass-subtle hover:bg-tg-card-hover text-xs font-extrabold text-slate-200 transition active:scale-95 disabled:opacity-40">
            ⏭ Sig.
          </button>
        </div>
      </div>

      <!-- 2. RESUMEN EN 60 SEGUNDOS + CONTEXTO EN 3 PASOS -->
      <div class="space-y-2.5">
        <div class="flex items-center justify-between px-1">
          <h3 class="font-display text-xs font-extrabold uppercase tracking-wider text-teal-300">
            ⚡ Resumen en 60 segundos
          </h3>
          <span class="text-[10px] font-bold text-slate-400">Tocá "Contexto" para profundizar</span>
        </div>

        <div id="bunker-news-list" class="space-y-2.5">
          ${briefing
            .map(
              (item, idx) => `
            <article data-news-card="${idx}"
              class="glass-card rounded-2xl p-3.5 border border-white/10 transition space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-200 border border-teal-400/30">
                  ${escapeHTML(item.section || '🌍 Actualidad')}
                </span>
                <div class="flex items-center gap-1.5">
                  ${
                    speechSupported
                      ? `<button type="button" data-speak-idx="${idx}" title="Escuchar esta noticia"
                          class="px-2 py-0.5 rounded-lg bg-white/5 hover:bg-white/15 text-[11px] text-slate-300 transition">🔊</button>`
                      : ''
                  }
                  <button type="button" data-toggle-ctx="${idx}"
                    class="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[10px] font-extrabold text-cyan-200 transition active:scale-95">
                    🧭 Contexto 3 pasos
                  </button>
                </div>
              </div>

              <h4 class="font-display text-sm font-extrabold text-white leading-snug">
                ${escapeHTML(item.title)}
              </h4>
              <p class="text-xs text-slate-300 leading-relaxed">
                ${escapeHTML(item.summary)}
              </p>

              <!-- Ficha desplegable: Contexto en 3 Pasos -->
              <div id="news-ctx-${idx}" class="hidden pt-2 border-t border-white/8 space-y-1.5">
                <div class="rounded-xl bg-tg-bg/75 border border-white/6 p-2.5 space-y-1.5">
                  <div class="flex items-start gap-2">
                    <span class="text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-700 text-slate-200 shrink-0">1</span>
                    <p class="text-[11px] text-slate-200 leading-snug">
                      <strong class="text-slate-100">Cómo empezó:</strong> ${escapeHTML(item.context?.started || '')}
                    </p>
                  </div>
                  <div class="flex items-start gap-2">
                    <span class="text-[10px] font-black px-1.5 py-0.5 rounded bg-teal-500/30 text-teal-200 shrink-0">2</span>
                    <p class="text-[11px] text-slate-200 leading-snug">
                      <strong class="text-teal-200">Qué pasó hoy:</strong> ${escapeHTML(item.context?.today || '')}
                    </p>
                  </div>
                  <div class="flex items-start gap-2">
                    <span class="text-[10px] font-black px-1.5 py-0.5 rounded bg-sky-500/30 text-sky-200 shrink-0">3</span>
                    <p class="text-[11px] text-slate-200 leading-snug">
                      <strong class="text-sky-200">Qué sigue:</strong> ${escapeHTML(item.context?.next || '')}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          `
            )
            .join('')}
        </div>
      </div>

      <!-- 3. DETECTOR DE CLICKBAIT ("SIN HUMO") -->
      <div class="glass-card rounded-2xl p-3.5 space-y-2.5 border border-amber-400/20">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-sm font-extrabold text-white flex items-center gap-1.5">
              💨 Detector "Sin Humo"
            </h3>
            <p class="text-[11px] text-slate-400">Pegá un titular exagerado y sacá el dato real en 2 líneas</p>
          </div>
          <span id="sinhumo-quota" class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200 border border-amber-400/30 shrink-0">
            ${scansLabel}
          </span>
        </div>

        <textarea id="sinhumo-input" rows="3" maxlength="1200"
          placeholder="Pegá el título clickbait o texto sospechoso..."
          class="w-full bg-tg-bg/85 border border-slate-700/70 focus:border-amber-400 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 outline-none resize-none leading-snug"></textarea>

        <div class="flex items-center justify-between gap-2">
          <button id="sinhumo-demo-btn" type="button"
            class="text-[10px] font-bold px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-amber-200 border border-white/10 transition">
            Probar ejemplo clickbait
          </button>
          <button id="sinhumo-run-btn" type="button"
            class="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-black text-xs shadow active:scale-95 transition">
            💨 Quitar Humo
          </button>
        </div>

        <div id="sinhumo-result" class="hidden"></div>
      </div>

      <!-- 4. ALERTA DE ESTAFAS DE LA SEMANA (TEST 3 PREGUNTAS) -->
      <div class="glass-card rounded-2xl p-3.5 space-y-3 border border-rose-400/25">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-sm font-extrabold text-white flex items-center gap-1.5">
              🚨 Test Anti-Estafa Semanal
            </h3>
            <p class="text-[11px] text-slate-400">Entrená tu ojo con fraudes reales y ganá XP + Coins</p>
          </div>
          <span id="scam-quiz-progress" class="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/35">
            1/${Math.max(1, scamQuiz.length)}
          </span>
        </div>

        <div id="scam-quiz-body"></div>
      </div>

      <!-- Puente a ¿Real o Chamuyo? + Upsell PRO -->
      <button id="hoy-jump-chamuyo" type="button"
        class="glass-tabloid w-full text-left rounded-2xl p-3.5 flex items-center justify-between gap-3 transition hover:brightness-110 active:scale-[0.985]">
        <div class="flex items-center gap-3 min-w-0">
          <span class="text-2xl shrink-0">🗞️</span>
          <div class="min-w-0">
            <p class="font-display text-xs font-extrabold text-white">Jugá "¿Real o Chamuyo?" hoy</p>
            <p class="text-[11px] text-orange-100/80 leading-snug">¿Podés distinguir 5 noticias reales de 5 inventadas?</p>
          </div>
        </div>
        <span class="px-2.5 py-1.5 rounded-xl bg-white/15 text-[11px] font-extrabold text-white shrink-0">Jugar →</span>
      </button>

      ${
        !p.isPro
          ? renderProBannerHtml({
              headline: 'Búnker IA sin límites · F3nix PRO',
              perk: 'Sin Humo y Escudo Anti-Phishing ilimitados + cero anuncios en todo el Hub.',
            })
          : ''
      }
    </div>
  `;

  bindShopTriggers(stage, ctx);

  // ---- Lógica Modo Audio / Viaje ----
  const rateSteps = [1.0, 1.25, 1.5];
  let rateIdx = 0;

  function pickSpanishVoice() {
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      return (
        voices.find((v) => /^es-(AR|UY|419|MX)/i.test(v.lang)) ||
        voices.find((v) => /^es/i.test(v.lang)) ||
        null
      );
    } catch {
      return null;
    }
  }

  function highlightNewsCard(activeIdx) {
    stage.querySelectorAll('[data-news-card]').forEach((card) => {
      const idx = Number(card.dataset.newsCard);
      const isActive = idx === activeIdx && audioPlaying;
      card.classList.toggle('border-teal-400/70', isActive);
      card.classList.toggle('ring-1', isActive);
      card.classList.toggle('ring-teal-400/50', isActive);
      card.classList.toggle('border-white/10', !isActive);
    });
  }

  function updateAudioUi() {
    const icon = stage.querySelector('#audio-play-icon');
    const label = stage.querySelector('#audio-play-label');
    const status = stage.querySelector('#audio-status-text');
    const orb = stage.querySelector('#audio-orb');
    if (!icon || !label || !status) return;

    if (audioPlaying && audioIndex >= 0 && briefing[audioIndex]) {
      icon.textContent = '⏹';
      label.textContent = `Detener (${audioIndex + 1}/${briefing.length})`;
      status.textContent = `Leyendo: ${briefing[audioIndex].title}`;
      orb?.classList.add('animate-pulse');
    } else {
      icon.textContent = '▶';
      label.textContent = 'Escuchar noticias de hoy';
      status.textContent = speechSupported
        ? `Escuchá las ${briefing.length} noticias en 60s sin mirar`
        : 'Audio no disponible en este navegador';
      orb?.classList.remove('animate-pulse');
    }
    highlightNewsCard(audioIndex);
  }

  function stopAudio() {
    audioSessionToken += 1;
    audioPlaying = false;
    audioIndex = -1;
    try {
      if (speechSupported) window.speechSynthesis.cancel();
    } catch {}
    updateAudioUi();
  }

  function speakAt(idx) {
    if (!speechSupported || !briefing.length) return;
    if (idx >= briefing.length) {
      stopAudio();
      ctx.showToast('Resumen diario completado', '🎧');
      return;
    }

    const token = ++audioSessionToken;
    if (radioEngine.getState().isPlaying) {
      radioEngine.pause();
    }
    audioPlaying = true;
    audioIndex = idx;
    updateAudioUi();

    try {
      window.speechSynthesis.cancel();
      const item = briefing[idx];
      const text = `Noticia ${idx + 1}. ${item.title}. ${item.summary}`;
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'es-AR';
      utter.rate = audioRate;
      const voice = pickSpanishVoice();
      if (voice) utter.voice = voice;

      utter.onend = () => {
        if (token !== audioSessionToken) return;
        speakAt(idx + 1);
      };
      utter.onerror = () => {
        if (token !== audioSessionToken) return;
        stopAudio();
      };
      window.speechSynthesis.speak(utter);
    } catch {
      stopAudio();
    }
  }

  stage.querySelector('#audio-play-btn')?.addEventListener('click', () => {
    soundEngine.play('click');
    triggerHaptic('light');
    if (audioPlaying) {
      stopAudio();
    } else {
      speakAt(0);
    }
  });

  stage.querySelector('#audio-next-btn')?.addEventListener('click', () => {
    soundEngine.play('click');
    if (!briefing.length) return;
    const nextIdx = audioPlaying ? (audioIndex + 1) % briefing.length : 0;
    speakAt(nextIdx);
  });

  stage.querySelector('#audio-rate-btn')?.addEventListener('click', (e) => {
    soundEngine.play('click');
    rateIdx = (rateIdx + 1) % rateSteps.length;
    audioRate = rateSteps[rateIdx];
    e.currentTarget.textContent = `${audioRate.toFixed(rateIdx === 0 ? 1 : 2).replace(/\.00$/, '.0')}×`;
    if (audioPlaying && audioIndex >= 0) {
      speakAt(audioIndex);
    }
  });

  stage.querySelectorAll('[data-speak-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      speakAt(Number(btn.dataset.speakIdx));
    });
  });

  // ---- Toggle Contexto en 3 Pasos ----
  stage.querySelectorAll('[data-toggle-ctx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.play('click');
      triggerHaptic('selection');
      const idx = btn.dataset.toggleCtx;
      const box = stage.querySelector(`#news-ctx-${idx}`);
      if (!box) return;
      const hidden = box.classList.toggle('hidden');
      btn.textContent = hidden ? '🧭 Contexto 3 pasos' : '▲ Ocultar contexto';
    });
  });

  // ---- Detector de Clickbait ("Sin Humo") ----
  const sinInput = stage.querySelector('#sinhumo-input');
  const sinResult = stage.querySelector('#sinhumo-result');
  const sinRunBtn = stage.querySelector('#sinhumo-run-btn');

  stage.querySelector('#sinhumo-demo-btn')?.addEventListener('click', () => {
    soundEngine.play('click');
    sinInput.value = DEMO_CLICKBAIT;
  });

  sinRunBtn?.addEventListener('click', async () => {
    const text = sinInput.value.trim();
    if (text.length < 8) {
      ctx.showToast('Pegá un titular o texto un poco más largo', '💨');
      return;
    }
    soundEngine.play('click');
    triggerHaptic('medium');
    sinRunBtn.disabled = true;
    sinRunBtn.textContent = 'Analizando...';

    try {
      const res = await api.analyzeClickbait(text);
      if (res.profile) {
        ctx.updateProfile(res.profile);
        const qp = stage.querySelector('#sinhumo-quota');
        if (qp) {
          qp.textContent = res.profile.isPro
            ? '∞ PRO'
            : `${res.profile.escudoScansRemaining}/${res.profile.escudoScansLimit} hoy`;
        }
      }
      const r = res.result;
      const isHigh = r.verdict === 'puro_clickbait';
      const isMid = r.verdict === 'algo_de_humo';
      const tone = isHigh
        ? { border: 'border-rose-400/45 bg-rose-500/12', badge: 'bg-rose-500 text-white', label: 'PURO CLICKBAIT', bar: 'from-amber-400 to-rose-500' }
        : isMid
          ? { border: 'border-amber-400/45 bg-amber-500/12', badge: 'bg-amber-400 text-slate-950', label: 'ALGO DE HUMO', bar: 'from-sky-400 to-amber-400' }
          : { border: 'border-emerald-400/45 bg-emerald-500/12', badge: 'bg-emerald-400 text-slate-950', label: 'SIN HUMO', bar: 'from-emerald-400 to-teal-300' };

      sinResult.classList.remove('hidden');
      sinResult.innerHTML = `
        <div class="rounded-xl border p-3 space-y-2 ${tone.border}">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${tone.badge}">${tone.label}</span>
            <span class="text-xs font-black text-white tabular-nums">${r.smokeScore}% humo</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-tg-bg/80 overflow-hidden">
            <div class="h-full rounded-full bg-gradient-to-r ${tone.bar}" style="width:${Math.max(6, r.smokeScore)}%"></div>
          </div>
          <p class="text-xs font-semibold text-white leading-snug">${escapeHTML(r.realFact)}</p>
          ${
            Array.isArray(r.tactics) && r.tactics.length
              ? `<div class="flex flex-wrap gap-1 pt-0.5">
                  ${r.tactics.map((t) => `<span class="text-[10px] px-2 py-0.5 rounded-md bg-tg-bg/70 text-slate-300 border border-white/8">• ${escapeHTML(t)}</span>`).join('')}
                </div>`
              : ''
          }
          <button id="sinhumo-copy-btn" type="button"
            class="w-full py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white transition">
            📋 Copiar versión Sin Humo
          </button>
        </div>
      `;
      sinResult.querySelector('#sinhumo-copy-btn')?.addEventListener('click', async () => {
        await copyToClipboard(`💨 Detector Sin Humo (${r.smokeScore}% humo):\n${r.realFact}`);
        ctx.showToast('Resumen Sin Humo copiado', '📋');
      });
      soundEngine.play(isHigh ? 'tick' : 'correct');
    } catch (err) {
      if (err.code === 'ESCUDO_LIMIT_REACHED') {
        sinResult.classList.remove('hidden');
        sinResult.innerHTML = `
          <div class="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 space-y-2 text-center">
            <p class="text-xs font-bold text-amber-200">Usaste tus análisis IA gratis de hoy.</p>
            <button id="sinhumo-ad-btn" type="button"
              class="w-full py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-xs font-extrabold">
              🎬 Mirar anuncio 15s (+2 análisis gratis)
            </button>
          </div>
        `;
        sinResult.querySelector('#sinhumo-ad-btn')?.addEventListener('click', async () => {
          try {
            await ctx.watchRewardedAd('escudo');
            sinResult.classList.add('hidden');
            const qp = stage.querySelector('#sinhumo-quota');
            if (qp && ctx.state.profile) {
              qp.textContent = `${ctx.state.profile.escudoScansRemaining}/${ctx.state.profile.escudoScansLimit} hoy`;
            }
          } catch (e) {
            ctx.showToast(e?.message || 'Anuncio cancelado', '⚠️');
          }
        });
      } else {
        ctx.showToast(err.message || 'Error al analizar titular', '⚠️');
      }
    } finally {
      sinRunBtn.disabled = false;
      sinRunBtn.textContent = '💨 Quitar Humo';
    }
  });

  // ---- Test Interactivo: Alerta de Estafas de la Semana ----
  function renderScamQuiz() {
    const body = stage.querySelector('#scam-quiz-body');
    const prog = stage.querySelector('#scam-quiz-progress');
    if (!body || !scamQuiz.length) return;

    if (quizFinished) {
      const score = quizCorrect * 400 + 200;
      prog.textContent = `✓ ${quizCorrect}/${scamQuiz.length}`;
      body.innerHTML = `
        <div class="rounded-xl bg-tg-bg/70 border border-emerald-400/35 p-3.5 text-center space-y-2.5">
          <p class="text-2xl">${quizCorrect === scamQuiz.length ? '🛡️' : '📡'}</p>
          <p class="font-display text-sm font-extrabold text-white">
            Detectaste ${quizCorrect} de ${scamQuiz.length} estafas
          </p>
          <p id="scam-quiz-reward-msg" class="text-[11px] text-emerald-300 font-bold">
            Guardando entrenamiento...
          </p>
          <button id="scam-quiz-double-btn" type="button"
            class="hidden w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500/25 to-teal-500/25 border border-emerald-400/45 text-emerald-200 font-display font-extrabold text-xs">
          </button>
          <button id="scam-quiz-replay-btn" type="button"
            class="w-full py-2 rounded-xl glass-subtle text-xs font-bold text-slate-300 hover:text-white">
            Repetir entrenamiento
          </button>
        </div>
      `;

      api
        .submitBunkerScore({
          minigame: 'scam_quiz',
          score,
          detail: `${quizCorrect}/${scamQuiz.length} estafas`,
          playerName: ctx.getPlayerName(),
          chatInstance: ctx.state.tgCtx?.chatInstance,
        })
        .then((res) => {
          if (res.profile) ctx.updateProfile(res.profile);
          const msg = stage.querySelector('#scam-quiz-reward-msg');
          if (msg) {
            msg.textContent = res.coinsAward > 0 ? `+${res.coinsAward} ⚡ F3nix Coins y XP acreditados` : 'Entrenamiento registrado hoy ✓';
          }
          attachDoubleRewardButton(stage.querySelector('#scam-quiz-double-btn'), ctx, {
            baseCoins: Math.max(30, res.coinsAward || 35),
          });
        })
        .catch(() => {});

      body.querySelector('#scam-quiz-replay-btn')?.addEventListener('click', () => {
        quizIndex = 0;
        quizCorrect = 0;
        quizAnswered = false;
        quizFinished = false;
        renderScamQuiz();
      });
      return;
    }

    const q = scamQuiz[quizIndex];
    prog.textContent = `${quizIndex + 1}/${scamQuiz.length}`;
    body.innerHTML = `
      <div class="space-y-2.5">
        <p class="text-xs font-bold text-white leading-snug bg-tg-bg/70 rounded-xl p-3 border border-white/8">
          ${escapeHTML(q.question)}
        </p>
        <div class="space-y-1.5">
          ${(q.options || [])
            .map(
              (opt, idx) => `
            <button type="button" data-sq-opt="${idx}"
              class="sq-opt-btn w-full text-left px-3 py-2.5 rounded-xl glass-subtle hover:bg-tg-card-hover border border-white/10 text-xs font-semibold text-slate-100 transition active:scale-[0.99]">
              ${escapeHTML(opt)}
            </button>
          `
            )
            .join('')}
        </div>
        <div id="sq-feedback" class="hidden rounded-xl p-2.5 text-[11px] leading-snug"></div>
      </div>
    `;

    body.querySelectorAll('.sq-opt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (quizAnswered) return;
        quizAnswered = true;
        const chosen = Number(btn.dataset.sqOpt);
        const ok = chosen === q.correctIndex;
        if (ok) {
          quizCorrect += 1;
          soundEngine.play('correct');
          triggerHaptic('success');
        } else {
          soundEngine.play('wrong');
          triggerHaptic('error');
        }

        body.querySelectorAll('.sq-opt-btn').forEach((b) => {
          const i = Number(b.dataset.sqOpt);
          b.disabled = true;
          if (i === q.correctIndex) {
            b.className = 'w-full text-left px-3 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/55 text-xs font-extrabold text-emerald-200';
          } else if (i === chosen && !ok) {
            b.className = 'w-full text-left px-3 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/55 text-xs font-bold text-rose-200';
          } else {
            b.className = 'w-full text-left px-3 py-2.5 rounded-xl bg-tg-bg/40 border border-white/5 text-xs text-slate-500';
          }
        });

        const fb = body.querySelector('#sq-feedback');
        fb.classList.remove('hidden');
        fb.className = `rounded-xl p-2.5 text-[11px] leading-snug border ${
          ok ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-100' : 'bg-rose-500/12 border-rose-400/35 text-rose-100'
        } space-y-2`;
        fb.innerHTML = `
          <p><strong>${ok ? '✓ ¡Bien visto!' : '⚠️ Cuidado:'}</strong> ${escapeHTML(q.explain)}</p>
          <button id="sq-next-btn" type="button"
            class="w-full py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold text-white">
            ${quizIndex + 1 < scamQuiz.length ? 'Siguiente caso →' : 'Ver resultado y cobrar Coins'}
          </button>
        `;
        fb.querySelector('#sq-next-btn')?.addEventListener('click', () => {
          soundEngine.play('click');
          quizIndex += 1;
          quizAnswered = false;
          if (quizIndex >= scamQuiz.length) quizFinished = true;
          renderScamQuiz();
        });
      });
    });
  }

  renderScamQuiz();

  stage.querySelector('#hoy-jump-chamuyo')?.addEventListener('click', () => {
    soundEngine.play('click');
    ctx.openApp('chamuyo');
  });

  return () => {
    stopAudio();
  };
}
