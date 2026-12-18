/**
 * Módulo #13 de F3nix Hub: 🥋 BJJ F3nix Arena (3 Modos Pro en 1).
 * 1) ⚡ Combo Tatami (Secuencia rápida estilo Guitar Hero con 25 técnicas reales por cinturón)
 * 2) 🥋 Sparring IBJJF (Combate táctico de 5:00 por posiciones con marcador oficial y Tap-Out)
 * 3) 🟨 Árbitro Relámpago (4.5s por jugada oficial IBJJF con 3 vidas)
 * Incluye Cinturones reales con grados (Blanco → Negro), Kimonos, Ranking Diario y Monetización.
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { launchConfetti } from '../../confetti.js';
import { escapeHTML, formatNum } from '../../core/utils.js';
import {
  attachDoubleRewardButton,
  renderProBannerHtml,
  bindShopTriggers,
  showQuickCoinsPrompt,
  renderLeaderboardScopeToggleHtml,
} from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';
import {
  BJJ_TECHNIQUES,
  SPARRING_POSITIONS,
  SPARRING_MOVES,
  REF_SCENARIOS,
  computeBeltProgress,
} from './data.js';

const DEFAULT_GIS = [
  { id: 'classic_white', name: 'Gi Blanco', tag: 'Clásico', priceCoins: 0, proFree: true, primary: '#F8FAFC', trim: '#94A3B8' },
  { id: 'comp_blue', name: 'Gi Azul', tag: 'IBJJF', priceCoins: 150, proFree: true, primary: '#2563EB', trim: '#93C5FD' },
  { id: 'ninja_black', name: 'Gi Negro', tag: 'Samurai', priceCoins: 300, proFree: true, primary: '#18181B', trim: '#F43F5E' },
  { id: 'nogi_crimson', name: 'No-Gi Rojo', tag: 'Rashguard', priceCoins: 450, proFree: true, primary: '#DC2626', trim: '#FACC15' },
  { id: 'fenix_pro_gi', name: 'Fénix PRO', tag: 'PRO · Oro', priceCoins: 850, proFree: true, primary: '#F59E0B', trim: '#FEF08A' },
];

const MODE_TABS = [
  { id: 'combo', icon: '⚡', label: 'Combo' },
  { id: 'sparring', icon: '🥋', label: 'Sparring' },
  { id: 'referee', icon: '🟨', label: 'Árbitro' },
];

const BELT_FILTERS = [
  { id: 'daily', label: '🔥 Hoy' },
  { id: 'white', label: '⬜' },
  { id: 'blue', label: '🟦' },
  { id: 'purple', label: '🟪' },
  { id: 'brown', label: '🟫' },
  { id: 'black', label: '⬛' },
];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickDailyTechniques(dayKey) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dayKey.length; i += 1) {
    h ^= dayKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const out = [];
  const used = new Set();
  for (let i = 0; i < 5; i += 1) {
    let idx = ((h >>> (i * 4)) + i * 5) % BJJ_TECHNIQUES.length;
    while (used.has(idx)) idx = (idx + 1) % BJJ_TECHNIQUES.length;
    used.add(idx);
    out.push(BJJ_TECHNIQUES[idx]);
  }
  return out;
}

function fmtClock(sec) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function mountBjjApp(container, ctx, { initialMode = null } = {}) {
  let dayKey = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  let activeMode = ['combo', 'sparring', 'referee'].includes(initialMode) ? initialMode : 'combo';
  let gis = DEFAULT_GIS;
  let leaderboard = [];
  let groupLeaderboard = [];
  let hasGroup = Boolean(ctx.state.tgCtx?.chatInstance);
  let lbScope = 'global';
  let activeInterval = null;
  let activeTimeout = null;
  let modeGen = 0;
  let unmounted = false;

  function clearTimers() {
    if (activeInterval) {
      clearInterval(activeInterval);
      activeInterval = null;
    }
    if (activeTimeout) {
      clearTimeout(activeTimeout);
      activeTimeout = null;
    }
  }

  function renderBeltHeader() {
    const el = container.querySelector('#bjj-belt-card');
    if (!el) return;
    const p = ctx.state.profile || {};
    const bjjXp = p.bjjXp || 0;
    const { tier, nextTier, stripes, pct } = computeBeltProgress(bjjXp);
    const activeGi = gis.find((g) => g.id === (p.bjjGi || 'classic_white')) || gis[0];

    const stripesHtml = Array.from({ length: 4 })
      .map(
        (_, i) =>
          `<span class="w-1.5 h-5 rounded-[1px] ${i < stripes ? 'bg-white shadow-[0_0_6px_rgba(255,255,255,0.85)]' : 'bg-white/15'}"></span>`
      )
      .join('');

    el.innerHTML = `
      <div class="glass-bjj rounded-2xl p-3 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="font-display text-sm font-extrabold text-white">Cinturón ${tier.label}</span>
              <span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/10 text-amber-200 border border-white/15">
                ${stripes}º Grado
              </span>
            </div>
            <p class="text-[10px] text-slate-300 mt-0.5 truncate">
              ${formatNum(bjjXp)} XP Tatami · ${activeGi.name}${nextTier ? ` · Próx: ${nextTier.label}` : ' · ¡Maestro!'}
            </p>
          </div>
          <span class="text-[10px] font-black text-emerald-300 tabular-nums shrink-0">${pct}%</span>
        </div>

        <!-- Cinturón de Tela Real con Punta de Grados -->
        <div class="h-6 rounded-lg overflow-hidden flex items-center border shadow-inner relative"
          style="background:${tier.bg};border-color:${tier.border}">
          <div class="flex-1 h-full flex items-center px-2.5">
            <div class="w-full h-[2px] opacity-25" style="background:${tier.text}"></div>
          </div>
          <div class="h-full px-2.5 flex items-center gap-1.5 shrink-0" style="background:${tier.barBg}">
            ${stripesHtml}
          </div>
        </div>

        <!-- 3 Modos Jugables -->
        <div class="grid grid-cols-3 gap-1 bg-tg-bg/75 p-1 rounded-xl border border-white/8">
          ${MODE_TABS.map(
            (m) => `
            <button type="button" data-bjj-mode="${m.id}"
              class="py-1.5 px-1 rounded-lg text-[11px] font-extrabold transition flex items-center justify-center gap-1 ${
                activeMode === m.id
                  ? 'bg-gradient-to-r from-emerald-500/30 to-amber-500/30 text-amber-200 border border-amber-400/45 shadow-sm'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }">
              <span>${m.icon}</span>
              <span>${m.label}</span>
            </button>
          `
          ).join('')}
        </div>
      </div>
    `;

    el.querySelectorAll('[data-bjj-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        triggerHaptic('selection');
        activeMode = btn.dataset.bjjMode;
        renderBeltHeader();
        renderActiveMode();
      });
    });
  }

  function submitBjjScore(score, detail, levelNum = 1, onDone = null) {
    api
      .submitArcadeRun('bjj', {
        score: Math.round(score),
        waveOrLevel: levelNum,
        detail,
        skinId: ctx.state.profile?.bjjGi || 'classic_white',
        playerName: ctx.getPlayerName(),
        chatInstance: ctx.state.tgCtx?.chatInstance,
      })
      .then((res) => {
        if (unmounted) return;
        if (res.profile) ctx.updateProfile(res.profile);
        if (res.leaderboard) leaderboard = res.leaderboard;
        if (res.groupLeaderboard) groupLeaderboard = res.groupLeaderboard;
        if (typeof res.hasGroup === 'boolean') hasGroup = res.hasGroup;
        renderBeltHeader();
        renderLeaderboard();
        renderGiShop();
        if (onDone) onDone(res);
      })
      .catch(() => {});
  }

  // ============================================================================
  // MODO 1: ⚡ COMBO TATAMI (SECUENCIA DE TÉCNICAS ESTILO GUITAR HERO)
  // ============================================================================
  function mountComboMode(stage, myGen) {
    let beltFilter = 'daily';
    let phase = 'intro'; // intro | play | done
    let queue = [];
    let techIdx = 0;
    let stepCursor = 0;
    let shuffledSteps = [];
    let timeLeft = 20;
    let score = 0;
    let combo = 1;
    let perfectCount = 0;
    let showHint = false;
    let usedExtraTime = false;

    function loadCurrentTech() {
      const t = queue[techIdx];
      stepCursor = 0;
      timeLeft = 20;
      showHint = false;
      shuffledSteps = shuffle(t.steps.map((text, idx) => ({ text, idx, done: false })));
      startTechTimer();
    }

    function startTechTimer() {
      clearTimers();
      activeInterval = setInterval(() => {
        if (phase !== 'play') return;
        timeLeft = Math.max(0, timeLeft - 0.1);
        const bar = stage.querySelector('#cb-time-bar');
        const txt = stage.querySelector('#cb-time-txt');
        if (bar) bar.style.width = `${Math.min(100, (timeLeft / 20) * 100)}%`;
        if (txt) txt.textContent = `${timeLeft.toFixed(1)}s`;
        if (timeLeft <= 0) {
          clearTimers();
          combo = 1;
          soundEngine.play('wrong');
          triggerHaptic('error');
          advanceTech();
        }
      }, 100);
    }

    function advanceTech() {
      techIdx += 1;
      if (techIdx >= queue.length) {
        clearTimers();
        phase = 'done';
        renderCombo();
      } else {
        loadCurrentTech();
        renderCombo();
      }
    }

    function renderCombo() {
      if (phase === 'intro') {
        stage.innerHTML = `
          <div class="glass-card rounded-2xl p-4 space-y-3 border border-emerald-400/25">
            <div class="flex items-center gap-3">
              <div class="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-2xl shrink-0">⚡</div>
              <div>
                <h3 class="font-display text-base font-extrabold text-white leading-tight">Combo Tatami</h3>
                <p class="text-[11px] text-slate-300">Tocá los 4 pasos de cada técnica real en orden exacto contra 20s.</p>
              </div>
            </div>

            <div class="space-y-1.5">
              <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Elegí categoría o Desafío Diario</p>
              <div class="grid grid-cols-6 gap-1">
                ${BELT_FILTERS.map(
                  (f) => `
                  <button type="button" data-cb-belt="${f.id}"
                    class="py-1.5 rounded-lg text-[10px] font-black transition ${
                      beltFilter === f.id
                        ? 'bg-amber-400/25 border border-amber-400/60 text-amber-200'
                        : 'bg-tg-bg/75 border border-white/8 text-slate-300'
                    }">
                    ${f.label}
                  </button>
                `
                ).join('')}
              </div>
            </div>

            <button id="cb-start-btn" type="button"
              class="btn-hero-bjj w-full py-3 rounded-xl text-white font-display font-black text-sm active:scale-95 transition">
              🥋 INICIAR 5 TÉCNICAS
            </button>
          </div>
        `;

        stage.querySelectorAll('[data-cb-belt]').forEach((b) => {
          b.addEventListener('click', () => {
            soundEngine.play('click');
            beltFilter = b.dataset.cbBelt;
            renderCombo();
          });
        });

        stage.querySelector('#cb-start-btn').addEventListener('click', () => {
          soundEngine.play('go');
          triggerHaptic('medium');
          queue =
            beltFilter === 'daily'
              ? pickDailyTechniques(dayKey)
              : shuffle(BJJ_TECHNIQUES.filter((t) => t.belt === beltFilter)).slice(0, 5);
          techIdx = 0;
          score = 0;
          combo = 1;
          perfectCount = 0;
          usedExtraTime = false;
          phase = 'play';
          loadCurrentTech();
          renderCombo();
        });
        return;
      }

      if (phase === 'done') {
        const finalScore = Math.round(score);
        stage.innerHTML = `
          <div class="glass-card rounded-2xl p-4 space-y-3 border border-amber-400/40 text-center">
            <p class="text-3xl">${perfectCount >= 4 ? '🏆' : '🥋'}</p>
            <div>
              <h3 class="font-display text-2xl font-black text-white tabular-nums">${formatNum(finalScore)} pts</h3>
              <p class="text-xs text-emerald-300 font-bold">${perfectCount}/5 técnicas limpias · +XP Cinturón</p>
              <p id="cb-done-note" class="text-[11px] text-amber-200 font-bold mt-1">Guardando en el tatami...</p>
            </div>
            <button id="cb-double-btn" type="button"
              class="hidden w-full py-2.5 px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-display font-extrabold text-xs">
            </button>
            <div class="grid grid-cols-2 gap-2">
              <button id="cb-replay-btn" type="button" class="btn-hero-bjj py-2.5 rounded-xl text-white font-display font-extrabold text-xs">🔄 Otra serie</button>
              <button id="cb-share-btn" type="button" class="py-2.5 rounded-xl glass-subtle text-white font-bold text-xs">📣 Retar academia</button>
            </div>
          </div>
        `;
        if (perfectCount >= 4) launchConfetti({ particleCount: 45 });

        submitBjjScore(finalScore, `Combo ${perfectCount}/5`, perfectCount + 1, (res) => {
          const note = stage.querySelector('#cb-done-note');
          if (note) note.textContent = `+${res.coinsAward || 0} ⚡ Coins y XP de Cinturón acreditados`;
          attachDoubleRewardButton(stage.querySelector('#cb-double-btn'), ctx, {
            baseCoins: Math.max(30, res.coinsAward || 35),
          });
        });

        stage.querySelector('#cb-replay-btn')?.addEventListener('click', () => {
          phase = 'intro';
          renderCombo();
        });
        stage.querySelector('#cb-share-btn')?.addEventListener('click', async () => {
          const shareUrl = buildAppShareUrl({
            startParam: 'bjj_combo',
            botUsername: ctx.state.config.botUsername,
            appShortName: ctx.state.config.appShortName,
            fallbackQuery: { app: 'bjj', tab: 'combo' },
          });
          const { tier, stripes } = computeBeltProgress(ctx.state.profile?.bjjXp || 0);
          const text = `🥋 BJJ F3nix Arena (Cinturón ${tier.label} ${stripes}º Grado): hice ${formatNum(finalScore)} pts en Combo Tatami (${perfectCount}/5 técnicas). ¿Me superás? 👇`;
          await copyToClipboard(`${text}\n${shareUrl}`);
          shareViaTelegram({ shareUrl, text });
        });
        return;
      }

      const tech = queue[techIdx];
      stage.innerHTML = `
        <div class="glass-card rounded-2xl p-3.5 space-y-3 border border-white/12">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/35">
              Técnica ${techIdx + 1}/${queue.length} · ${escapeHTML(tech.cat)}
            </span>
            <div class="flex items-center gap-1.5">
              ${combo > 1 ? `<span class="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">🔥 ×${combo}</span>` : ''}
              <span id="cb-time-txt" class="text-xs font-black text-amber-300 tabular-nums">${timeLeft.toFixed(1)}s</span>
            </div>
          </div>

          <div class="w-full h-1.5 rounded-full bg-tg-bg overflow-hidden">
            <div id="cb-time-bar" class="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all duration-100" style="width:${(timeLeft / 20) * 100}%"></div>
          </div>

          <div class="text-center space-y-1">
            <h3 class="font-display text-base font-black text-white leading-tight">${escapeHTML(tech.name)}</h3>
            <p class="text-[11px] text-amber-200/90 font-semibold">Desde: ${escapeHTML(tech.pos)}</p>
            <div class="flex items-center justify-center gap-2 pt-1">
              ${[0, 1, 2, 3]
                .map(
                  (d) => `
                <span class="w-6 h-2 rounded-full transition ${
                  d < stepCursor ? 'bg-emerald-400 shadow-[0_0_8px_#34D399]' : d === stepCursor ? 'bg-amber-400 animate-pulse' : 'bg-white/12'
                }"></span>
              `
                )
                .join('')}
            </div>
          </div>

          ${
            showHint
              ? `<p class="text-[11px] text-cyan-200 bg-cyan-500/12 border border-cyan-400/30 rounded-xl px-3 py-2 text-center">💡 ${escapeHTML(tech.hint)}</p>`
              : ''
          }

          <div class="space-y-2">
            ${shuffledSteps
              .map(
                (st, i) => `
              <button type="button" data-cb-step="${i}" ${st.done ? 'disabled' : ''}
                class="w-full text-left px-3.5 py-3 rounded-xl border text-xs font-bold transition active:scale-[0.98] flex items-center justify-between gap-2 ${
                  st.done
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : 'glass-subtle hover:bg-tg-card-hover border-white/12 text-white'
                }">
                <span>${escapeHTML(st.text)}</span>
                <span class="text-[10px] font-black shrink-0">${st.done ? `✓ #${st.idx + 1}` : 'Tocá'}</span>
              </button>
            `
              )
              .join('')}
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button id="cb-hint-btn" type="button" class="py-2 rounded-xl glass-subtle text-[11px] font-bold text-cyan-200">
              💡 Ver pista técnica
            </button>
            ${
              !usedExtraTime
                ? `<button id="cb-ad-time-btn" type="button" class="py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[11px] font-extrabold text-amber-200">
                    🎬 +10s Extra
                  </button>`
                : `<div class="py-2 rounded-xl bg-tg-bg/60 text-center text-[11px] font-black text-slate-300 tabular-nums">Puntos: ${formatNum(Math.round(score))}</div>`
            }
          </div>
        </div>
      `;

      stage.querySelector('#cb-hint-btn')?.addEventListener('click', () => {
        soundEngine.play('click');
        showHint = true;
        renderCombo();
      });

      stage.querySelector('#cb-ad-time-btn')?.addEventListener('click', async () => {
        clearTimers();
        try {
          await ctx.watchRewardedAd('revive');
          usedExtraTime = true;
          timeLeft = Math.min(20, timeLeft + 10);
          startTechTimer();
          renderCombo();
        } catch (err) {
          startTechTimer();
          ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
        }
      });

      stage.querySelectorAll('[data-cb-step]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = shuffledSteps[Number(btn.dataset.cbStep)];
          if (!item || item.done) return;
          if (item.idx === stepCursor) {
            item.done = true;
            stepCursor += 1;
            score += 120 * combo;
            soundEngine.play('correct', stepCursor);
            triggerHaptic('light');
            if (stepCursor >= 4) {
              clearTimers();
              perfectCount += 1;
              combo = Math.min(5, combo + 1);
              score += Math.round(timeLeft * 25);
              soundEngine.play('lap');
              triggerHaptic('success');
              activeTimeout = setTimeout(() => {
                if (!unmounted && myGen === modeGen && phase === 'play') advanceTech();
              }, 360);
            }
            renderCombo();
          } else {
            combo = 1;
            timeLeft = Math.max(0.5, timeLeft - 2.5);
            soundEngine.play('wrong');
            triggerHaptic('error');
            btn.classList.add('anim-shake', 'border-rose-500', 'bg-rose-500/20');
            setTimeout(() => btn.classList.remove('anim-shake', 'border-rose-500', 'bg-rose-500/20'), 320);
          }
        });
      });
    }

    renderCombo();
  }

  // ============================================================================
  // MODO 2: 🥋 SPARRING TÁCTICO IBJJF (COMBATE POR POSICIONES + TAP-OUT)
  // ============================================================================
  function mountSparringMode(stage, myGen) {
    let pos = 'standing';
    let secLeft = 300;
    let myPts = 0;
    let myAdv = 0;
    let rivalPts = 0;
    let rivalAdv = 0;
    let myStamina = 100;
    let rivalStamina = 100;
    let commentary = '¡Combate! Elegí tu primer ataque o control en el tatami.';
    let phase = 'fighting'; // fighting | danger_sub | finished
    let resultTitle = '';
    let won = false;
    let usedRescue = false;

    function resetFight() {
      pos = 'standing';
      secLeft = 300;
      myPts = 0;
      myAdv = 0;
      rivalPts = 0;
      rivalAdv = 0;
      myStamina = 100;
      rivalStamina = 100;
      commentary = '¡Combate! 5:00 IBJJF. Dominá posiciones o buscá el TAP-OUT.';
      phase = 'fighting';
      usedRescue = false;
      renderSparring();
    }

    function executeMove(move) {
      soundEngine.play('click');
      const staminaPenalty = myStamina < 25 && move.cost > 0 ? -0.18 : myStamina > 70 ? 0.06 : 0;
      const rivalFatigueBonus = rivalStamina < 30 ? 0.14 : 0;
      const chance = Math.max(0.18, Math.min(0.95, move.rate + staminaPenalty + rivalFatigueBonus));

      myStamina = Math.max(5, Math.min(100, myStamina - move.cost));
      rivalStamina = Math.max(10, Math.min(100, rivalStamina - (10 + Math.floor(Math.random() * 10))));
      secLeft = Math.max(0, secLeft - (18 + Math.floor(Math.random() * 14)));

      if (Math.random() <= chance) {
        pos = move.okPos;
        myPts += move.pts || 0;
        myAdv += move.adv || 0;
        commentary = `✅ ${move.okMsg}`;
        soundEngine.play(move.finish ? 'finish' : 'correct');
        triggerHaptic('success');

        if (move.finish) {
          won = true;
          resultTitle = `🏆 ¡VICTORIA POR SUMISIÓN (${move.name})!`;
          phase = 'finished';
          renderSparring();
          return;
        }
      } else {
        pos = move.failPos;
        rivalPts += move.rPts || 0;
        rivalAdv += move.rAdv || 0;
        commentary = `⚠️ ${move.failMsg}`;
        soundEngine.play('wrong');
        triggerHaptic('error');

        if (move.rSub) {
          if (!usedRescue) {
            phase = 'danger_sub';
            renderSparring();
            return;
          }
          won = false;
          resultTitle = '💥 ¡TAP-OUT! El rival cerró la sumisión.';
          phase = 'finished';
          renderSparring();
          return;
        }
      }

      if (secLeft <= 0) {
        won = myPts > rivalPts || (myPts === rivalPts && myAdv >= rivalAdv);
        resultTitle = won
          ? `🏆 ¡GANASTE POR PUNTOS IBJJF (${myPts} - ${rivalPts})!`
          : `🥋 Derrota por puntos (${myPts} - ${rivalPts})`;
        phase = 'finished';
      }
      renderSparring();
    }

    function renderSparring() {
      const pInfo = SPARRING_POSITIONS[pos];
      const moves = SPARRING_MOVES[pos] || SPARRING_MOVES.standing;

      // Escala visual del Tatami (posición de dominio -2..+4 -> 0..100%)
      const domPct = Math.round(((pInfo.dominance + 2) / 6) * 100);

      stage.innerHTML = `
        <div class="space-y-2.5">
          <!-- Marcador Oficial IBJJF -->
          <div class="rounded-2xl bg-[#0B1220] border border-white/15 p-3 space-y-2.5 shadow-xl">
            <div class="grid grid-cols-3 items-center gap-2">
              <div class="rounded-xl bg-blue-600/25 border border-blue-400/50 p-2 text-center">
                <p class="text-[9px] font-black uppercase text-blue-200">VOS (AZUL)</p>
                <p class="font-display text-2xl font-black text-white tabular-nums leading-none mt-0.5">${myPts}</p>
                <p class="text-[9px] text-amber-300 font-bold mt-0.5">Vent: ${myAdv}</p>
              </div>
              <div class="text-center space-y-1">
                <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-white/10 text-slate-300">IBJJF</span>
                <p class="font-display text-xl font-black text-amber-300 tabular-nums leading-none">${fmtClock(secLeft)}</p>
                <p class="text-[9px] font-bold ${pInfo.color}">${pInfo.badge}</p>
              </div>
              <div class="rounded-xl bg-slate-200/10 border border-white/20 p-2 text-center">
                <p class="text-[9px] font-black uppercase text-slate-300">RIVAL</p>
                <p class="font-display text-2xl font-black text-white tabular-nums leading-none mt-0.5">${rivalPts}</p>
                <p class="text-[9px] text-amber-300 font-bold mt-0.5">Vent: ${rivalAdv}</p>
              </div>
            </div>

            <!-- Estamina y Radar de Dominio en el Tatami -->
            <div class="grid grid-cols-2 gap-2">
              <div>
                <div class="flex justify-between text-[9px] font-extrabold text-emerald-300 mb-0.5">
                  <span>⚡ TU AIRE</span><span>${myStamina}%</span>
                </div>
                <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div class="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all" style="width:${myStamina}%"></div>
                </div>
              </div>
              <div>
                <div class="flex justify-between text-[9px] font-extrabold text-slate-300 mb-0.5">
                  <span>AIRE RIVAL</span><span>${rivalStamina}%</span>
                </div>
                <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div class="h-full rounded-full bg-slate-400 transition-all" style="width:${rivalStamina}%"></div>
                </div>
              </div>
            </div>

            <div class="rounded-xl bg-emerald-950/60 border border-emerald-400/25 p-2.5 space-y-1.5">
              <div class="flex items-center justify-between text-[10px]">
                <span class="font-extrabold text-white">🥋 ${escapeHTML(pInfo.label)}</span>
                <span class="text-emerald-300 font-bold">${escapeHTML(pInfo.zone)}</span>
              </div>
              <div class="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-white/10">
                <div class="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all duration-300" style="width:${domPct}%"></div>
              </div>
              <p class="text-[11px] text-slate-200 leading-snug pt-0.5">${escapeHTML(commentary)}</p>
            </div>
          </div>

          ${
            phase === 'danger_sub'
              ? `
            <div class="glass-card rounded-2xl p-4 border border-rose-500/60 text-center space-y-2.5">
              <p class="text-2xl">🚨</p>
              <h4 class="font-display text-sm font-black text-rose-200">¡ESTÁS ATRAPADO EN SUMISIÓN!</h4>
              <p class="text-[11px] text-slate-300">Activá tu Segundo Aire para explotar, escapar y volver a Guardia Cerrada con 65% de aire.</p>
              <button id="sp-rescue-btn" type="button"
                class="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-display font-black text-xs active:scale-95">
                🎬 Segundo Aire · Escapar de Sumisión (15s)
              </button>
              <button id="sp-tap-btn" type="button" class="w-full py-2 rounded-xl glass-subtle text-xs font-bold text-slate-400">
                Tapear (rendirse)
              </button>
            </div>
          `
              : phase === 'finished'
                ? `
            <div class="glass-card rounded-2xl p-4 border border-amber-400/45 text-center space-y-2.5">
              <h4 class="font-display text-base font-black text-white">${escapeHTML(resultTitle)}</h4>
              <p id="sp-reward-note" class="text-[11px] text-amber-200 font-bold">Registrando combate...</p>
              <button id="sp-double-btn" type="button"
                class="hidden w-full py-2.5 px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-display font-extrabold text-xs">
              </button>
              <div class="grid grid-cols-2 gap-2">
                <button id="sp-rematch-btn" type="button" class="btn-hero-bjj py-2.5 rounded-xl text-white font-display font-extrabold text-xs">🔄 Revancha</button>
                <button id="sp-share-btn" type="button" class="py-2.5 rounded-xl glass-subtle text-white font-bold text-xs">📣 Compartir lucha</button>
              </div>
            </div>
          `
                : `
            <div class="grid grid-cols-2 gap-2">
              ${moves
                .map(
                  (m, i) => `
                <button type="button" data-sp-move="${i}"
                  class="p-3 rounded-2xl glass-card hover:bg-tg-card-hover border ${
                    m.finish ? 'border-amber-400/55 bg-amber-500/10' : 'border-white/10'
                  } text-left transition active:scale-95 space-y-1">
                  <div class="flex items-center justify-between gap-1">
                    <span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-white/10 ${m.finish ? 'text-amber-300' : 'text-emerald-300'}">${m.tag}</span>
                    <span class="text-[9px] font-bold text-slate-400">${m.cost > 0 ? `-${m.cost}⚡` : `+${Math.abs(m.cost)}⚡`}</span>
                  </div>
                  <p class="text-xs font-extrabold text-white leading-snug">${escapeHTML(m.name)}</p>
                </button>
              `
                )
                .join('')}
            </div>
          `
          }
        </div>
      `;

      stage.querySelectorAll('[data-sp-move]').forEach((b) => {
        b.addEventListener('click', () => executeMove(moves[Number(b.dataset.spMove)]));
      });

      stage.querySelector('#sp-rescue-btn')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        try {
          await ctx.watchRewardedAd('revive');
          usedRescue = true;
          pos = 'guard_bottom';
          myStamina = 68;
          commentary = '🔥 ¡ESCAPE EXPLOSIVO! Zafaste de la sumisión y cerraste guardia.';
          phase = 'fighting';
          soundEngine.play('powerup');
          renderSparring();
        } catch (err) {
          e.currentTarget.disabled = false;
          ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
        }
      });

      stage.querySelector('#sp-tap-btn')?.addEventListener('click', () => {
        won = false;
        resultTitle = '🥋 Tapeaste para cuidar el brazo. ¡Volvé más fuerte!';
        phase = 'finished';
        renderSparring();
      });

      if (phase === 'finished') {
        const fightScore = won ? 1800 + myPts * 140 + secLeft * 4 : Math.max(250, myPts * 100);
        if (won) launchConfetti({ particleCount: 55 });
        submitBjjScore(fightScore, won ? `Sparring W (${myPts}-${rivalPts})` : `Sparring (${myPts}-${rivalPts})`, won ? 5 : 2, (res) => {
          const note = stage.querySelector('#sp-reward-note');
          if (note) note.textContent = `${formatNum(fightScore)} pts · +${res.coinsAward || 0} ⚡ Coins y XP de Cinturón`;
          if (won) {
            attachDoubleRewardButton(stage.querySelector('#sp-double-btn'), ctx, {
              baseCoins: Math.max(35, res.coinsAward || 40),
            });
          }
        });

        stage.querySelector('#sp-rematch-btn')?.addEventListener('click', resetFight);
        stage.querySelector('#sp-share-btn')?.addEventListener('click', async () => {
          const shareUrl = buildAppShareUrl({
            startParam: 'bjj_sparring',
            botUsername: ctx.state.config.botUsername,
            appShortName: ctx.state.config.appShortName,
            fallbackQuery: { app: 'bjj', tab: 'sparring' },
          });
          const text = `🥋 Sparring IBJJF (BJJ F3nix Arena): ${resultTitle} · Marcador ${myPts}-${rivalPts}. ¿Te animás a un round? 👇`;
          await copyToClipboard(`${text}\n${shareUrl}`);
          shareViaTelegram({ shareUrl, text });
        });
      }
    }

    renderSparring();
  }

  // ============================================================================
  // MODO 3: 🟨 ÁRBITRO RELÁMPAGO IBJJF (4.5s POR JUGADA)
  // ============================================================================
  function mountRefereeMode(stage, myGen) {
    let phase = 'intro'; // intro | play | done
    let deck = [];
    let idx = 0;
    let lives = 3;
    let score = 0;
    let streak = 0;
    let timeLeft = 4.5;
    let feedback = null;
    let usedExtraLife = false;

    const CALLS = [
      { id: 'pts2', label: '+2 PTS', cls: 'bg-sky-500/20 border-sky-400/50 text-sky-200' },
      { id: 'pts3', label: '+3 PTS', cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' },
      { id: 'pts4', label: '+4 PTS', cls: 'bg-amber-500/20 border-amber-400/50 text-amber-200' },
      { id: 'adv', label: 'VENTAJA', cls: 'bg-purple-500/20 border-purple-400/50 text-purple-200' },
      { id: 'pen', label: 'FALTA', cls: 'bg-rose-500/20 border-rose-400/50 text-rose-200' },
    ];

    function startRefTimer() {
      clearTimers();
      timeLeft = 4.5;
      activeInterval = setInterval(() => {
        if (phase !== 'play' || feedback) return;
        timeLeft = Math.max(0, timeLeft - 0.1);
        const bar = stage.querySelector('#rf-time-bar');
        const txt = stage.querySelector('#rf-time-txt');
        if (bar) bar.style.width = `${(timeLeft / 4.5) * 100}%`;
        if (txt) txt.textContent = `${timeLeft.toFixed(1)}s`;
        if (timeLeft <= 0) {
          handleDecision('__timeout__');
        }
      }, 100);
    }

    function handleDecision(choice) {
      if (feedback) return;
      clearTimers();
      const sc = deck[idx];
      const ok = choice === sc.answer;
      if (ok) {
        streak += 1;
        score += 220 + Math.round(timeLeft * 40) + streak * 30;
        soundEngine.play('correct', streak);
        triggerHaptic('success');
        feedback = { ok: true, text: `✓ ¡Fallo exacto! ${sc.explain}` };
      } else {
        lives -= 1;
        streak = 0;
        soundEngine.play('wrong');
        triggerHaptic('error');
        feedback = {
          ok: false,
          text: `${choice === '__timeout__' ? '⏱ ¡Tiempo!' : '✕ Fallo incorrecto.'} ${sc.explain}`,
        };
      }
      renderRef();

      activeTimeout = setTimeout(() => {
        if (unmounted || myGen !== modeGen || phase !== 'play') return;
        feedback = null;
        idx += 1;
        if (lives <= 0 || idx >= deck.length) {
          phase = 'done';
          renderRef();
        } else {
          startRefTimer();
          renderRef();
        }
      }, 1150);
    }

    function renderRef() {
      if (phase === 'intro') {
        stage.innerHTML = `
          <div class="glass-card rounded-2xl p-4 space-y-3 border border-yellow-400/25">
            <div class="flex items-center gap-3">
              <div class="w-12 h-12 rounded-2xl bg-yellow-500/20 border border-yellow-400/40 flex items-center justify-center text-2xl shrink-0">🟨</div>
              <div>
                <h3 class="font-display text-base font-extrabold text-white leading-tight">Árbitro Relámpago IBJJF</h3>
                <p class="text-[11px] text-slate-300">Tenés 4.5 segundos por jugada para marcar puntos, ventaja o falta oficial.</p>
              </div>
            </div>
            <button id="rf-start-btn" type="button"
              class="btn-hero-bjj w-full py-3 rounded-xl text-white font-display font-black text-sm active:scale-95 transition">
              🟨 SALTAR AL TATAMI (10 JUGADAS)
            </button>
          </div>
        `;
        stage.querySelector('#rf-start-btn').addEventListener('click', () => {
          soundEngine.play('go');
          deck = shuffle(REF_SCENARIOS).slice(0, 10);
          idx = 0;
          lives = 3;
          score = 0;
          streak = 0;
          feedback = null;
          usedExtraLife = false;
          phase = 'play';
          startRefTimer();
          renderRef();
        });
        return;
      }

      if (phase === 'done') {
        const finalScore = Math.round(score);
        stage.innerHTML = `
          <div class="glass-card rounded-2xl p-4 space-y-3 border border-yellow-400/40 text-center">
            <p class="text-3xl">${lives > 0 ? '🏆' : '🟨'}</p>
            <div>
              <h3 class="font-display text-2xl font-black text-white tabular-nums">${formatNum(finalScore)} pts</h3>
              <p id="rf-done-note" class="text-[11px] text-amber-200 font-bold mt-1">Guardando puntuación arbitral...</p>
            </div>
            ${
              lives <= 0 && !usedExtraLife && idx < deck.length
                ? `<button id="rf-life-btn" type="button" class="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-display font-black text-xs">
                    🎬 +1 Vida y seguir arbitrando (15s)
                  </button>`
                : ''
            }
            <button id="rf-double-btn" type="button"
              class="hidden w-full py-2.5 px-3 rounded-xl bg-amber-400/20 border border-amber-400/50 text-amber-200 font-display font-extrabold text-xs">
            </button>
            <button id="rf-replay-btn" type="button" class="btn-hero-bjj w-full py-2.5 rounded-xl text-white font-display font-extrabold text-xs">
              🔄 Arbitrar otra vez
            </button>
          </div>
        `;
        if (lives > 0) launchConfetti({ particleCount: 40 });
        submitBjjScore(finalScore, `Árbitro ${idx}/${deck.length}`, Math.max(1, idx), (res) => {
          const n = stage.querySelector('#rf-done-note');
          if (n) n.textContent = `+${res.coinsAward || 0} ⚡ Coins y XP de Cinturón acreditados`;
          attachDoubleRewardButton(stage.querySelector('#rf-double-btn'), ctx, {
            baseCoins: Math.max(30, res.coinsAward || 35),
          });
        });

        stage.querySelector('#rf-life-btn')?.addEventListener('click', async (e) => {
          e.currentTarget.disabled = true;
          try {
            await ctx.watchRewardedAd('revive');
            usedExtraLife = true;
            lives = 1;
            phase = 'play';
            startRefTimer();
            renderRef();
          } catch (err) {
            e.currentTarget.disabled = false;
            ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
          }
        });
        stage.querySelector('#rf-replay-btn')?.addEventListener('click', () => {
          phase = 'intro';
          renderRef();
        });
        return;
      }

      const sc = deck[idx];
      stage.innerHTML = `
        <div class="glass-card rounded-2xl p-3.5 space-y-3 border border-white/12">
          <div class="flex items-center justify-between text-xs font-black">
            <span class="text-yellow-300">${'❤️'.repeat(Math.max(0, lives))} · ${idx + 1}/${deck.length}</span>
            <span id="rf-time-txt" class="text-amber-300 tabular-nums">${timeLeft.toFixed(1)}s</span>
          </div>

          <div class="w-full h-1.5 rounded-full bg-tg-bg overflow-hidden">
            <div id="rf-time-bar" class="h-full rounded-full bg-gradient-to-r from-rose-500 to-yellow-300 transition-all duration-100" style="width:${(timeLeft / 4.5) * 100}%"></div>
          </div>

          <div class="rounded-xl bg-tg-bg/80 border border-white/10 p-3.5 space-y-1.5">
            <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-white/10 text-amber-200">${escapeHTML(sc.tag)}</span>
            <p class="text-xs font-bold text-white leading-relaxed pt-0.5">${escapeHTML(sc.situation)}</p>
          </div>

          ${
            feedback
              ? `<div class="rounded-xl p-3 border text-xs font-bold ${feedback.ok ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200' : 'bg-rose-500/15 border-rose-400/50 text-rose-200'}">
                  ${escapeHTML(feedback.text)}
                </div>`
              : `
            <div class="grid grid-cols-3 gap-1.5">
              ${CALLS.slice(0, 3)
                .map((c) => `<button type="button" data-rf-call="${c.id}" class="py-3 rounded-xl border font-display font-black text-xs active:scale-95 transition ${c.cls}">${c.label}</button>`)
                .join('')}
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              ${CALLS.slice(3)
                .map((c) => `<button type="button" data-rf-call="${c.id}" class="py-3 rounded-xl border font-display font-black text-xs active:scale-95 transition ${c.cls}">${c.label}</button>`)
                .join('')}
            </div>
          `
          }
        </div>
      `;

      stage.querySelectorAll('[data-rf-call]').forEach((b) => {
        b.addEventListener('click', () => handleDecision(b.dataset.rfCall));
      });
    }

    renderRef();
  }

  function renderActiveMode() {
    clearTimers();
    modeGen += 1;
    const myGen = modeGen;
    const stage = container.querySelector('#bjj-mode-stage');
    if (!stage) return;
    if (activeMode === 'combo') mountComboMode(stage, myGen);
    else if (activeMode === 'sparring') mountSparringMode(stage, myGen);
    else mountRefereeMode(stage, myGen);
  }

  function renderGiShop() {
    const grid = container.querySelector('#bjj-gi-grid');
    if (!grid) return;
    const p = ctx.state.profile || {};
    const unlocked = new Set(p.bjjUnlocked || ['classic_white']);
    const equipped = p.bjjGi || 'classic_white';

    grid.innerHTML = gis
      .map((g) => {
        const owned = unlocked.has(g.id) || g.priceCoins === 0 || (p.isPro && g.proFree);
        const active = equipped === g.id;
        return `
          <button type="button" data-bjj-gi="${g.id}"
            class="p-1.5 rounded-xl border text-center transition active:scale-95 space-y-1 ${
              active ? 'bg-amber-500/20 border-amber-400/70 shadow' : 'bg-tg-bg/75 border-white/8 hover:bg-tg-card-hover'
            }">
            <div class="w-6 h-4 mx-auto rounded-md border border-white/25" style="background:linear-gradient(135deg,${g.primary},${g.trim})"></div>
            <p class="text-[9px] font-extrabold text-white truncate">${escapeHTML(g.name.replace(/^Gi\s+/, '').replace('No-Gi Rojo', 'No-Gi').replace('Fénix PRO', 'Fénix'))}</p>
            <p class="text-[8px] font-bold ${active ? 'text-amber-200' : owned ? 'text-emerald-300' : 'text-amber-300'} truncate">
              ${active ? '✓' : owned ? g.tag : `⚡${g.priceCoins}`}
            </p>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-bjj-gi]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        soundEngine.play('click');
        const giObj = gis.find((g) => g.id === btn.dataset.bjjGi);
        try {
          const res = await api.selectArcadeSkin('bjj', btn.dataset.bjjGi);
          if (res.profile) ctx.updateProfile(res.profile);
          ctx.showToast(res.message || 'Kimono equipado', '🥋');
          renderBeltHeader();
          renderGiShop();
        } catch (err) {
          if (giObj && giObj.priceCoins > 0 && /necesitás/i.test(err.message || '')) {
            showQuickCoinsPrompt(ctx, {
              itemName: giObj.name,
              priceCoins: giObj.priceCoins,
              onCoinsAdded: () => renderGiShop(),
            });
          } else {
            ctx.showToast(err.message || 'Necesitás más Coins', '⚡');
          }
        }
      });
    });
  }

  function renderLeaderboard() {
    const scopeBox = container.querySelector('#bjj-lb-scope');
    if (scopeBox) {
      scopeBox.innerHTML = renderLeaderboardScopeToggleHtml(lbScope);
      scopeBox.querySelectorAll('[data-lb-scope]').forEach((b) => {
        b.addEventListener('click', () => {
          soundEngine.play('click');
          lbScope = b.dataset.lbScope;
          renderLeaderboard();
        });
      });
    }
    const list = container.querySelector('#bjj-board-list');
    if (!list) return;
    const rows = lbScope === 'group' ? groupLeaderboard : leaderboard;
    if (!rows.length) {
      list.innerHTML =
        lbScope === 'group'
          ? `<p class="text-[11px] text-slate-400 text-center py-2">${
              hasGroup
                ? 'Todavía nadie de tu grupo puntuó hoy en el tatami. ¡Sé el primero!'
                : 'Abrí BJJ Arena desde un grupo de Telegram para competir en el ranking de tu academia.'
            }</p>`
          : '<p class="text-[11px] text-slate-400 text-center py-2">Entrá al tatami hoy para liderar el ranking de la academia.</p>';
      return;
    }
    list.innerHTML = rows
      .slice(0, 6)
      .map(
        (r, i) => `
        <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-tg-bg/65 text-xs">
          <span class="font-bold text-slate-200 truncate">
            ${i === 0 ? '👑' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`} ${escapeHTML(r.player_name)} ${r.is_pro ? '⭐' : ''}
          </span>
          <span class="font-black text-amber-300 tabular-nums shrink-0">${formatNum(r.score)} pts</span>
        </div>
      `
      )
      .join('');
  }

  // Layout principal Dojo Dark
  container.innerHTML = `
    <div class="screen-enter flex-1 flex flex-col gap-3">
      <div id="bjj-belt-card"></div>
      <div id="bjj-mode-stage"></div>

      <!-- Tienda de Kimonos & Rashguards -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between">
          <h3 class="font-display text-xs font-extrabold text-white">🥋 Kimonos & Rashguards</h3>
          <span class="text-[10px] text-amber-300 font-bold">Coins o F3nix PRO</span>
        </div>
        <div id="bjj-gi-grid" class="grid grid-cols-5 gap-1"></div>
      </div>

      <!-- Ranking del Tatami -->
      <div class="glass-card rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="font-display text-xs font-extrabold text-white">🏆 Top Tatami Hoy</h3>
            <span id="bjj-day-label" class="text-[9px] text-slate-400 font-bold">${dayKey}</span>
          </div>
          <div id="bjj-lb-scope"></div>
        </div>
        <div id="bjj-board-list" class="space-y-1"></div>
      </div>

      ${
        !ctx.state.profile?.isPro
          ? renderProBannerHtml({
              headline: 'Kimono Fénix Dorado · F3nix PRO',
              perk: 'Todos los uniformes desbloqueados y cero anuncios en las 21 apps.',
            })
          : ''
      }
    </div>
  `;

  bindShopTriggers(container, ctx);
  renderBeltHeader();
  renderActiveMode();
  renderGiShop();
  renderLeaderboard();

  api
    .getArcadeToday('bjj', ctx.state.tgCtx?.chatInstance)
    .then((res) => {
      if (unmounted) return;
      dayKey = res.dayKey || dayKey;
      if (Array.isArray(res.catalog) && res.catalog.length) gis = res.catalog;
      leaderboard = res.leaderboard || [];
      groupLeaderboard = res.groupLeaderboard || [];
      hasGroup = Boolean(res.hasGroup || ctx.state.tgCtx?.chatInstance);
      if (res.profile) ctx.updateProfile(res.profile);
      const dl = container.querySelector('#bjj-day-label');
      if (dl) dl.textContent = dayKey;
      renderBeltHeader();
      renderGiShop();
      renderLeaderboard();
    })
    .catch(() => {});

  return {
    onProfileUpdated() {
      renderBeltHeader();
      renderGiShop();
    },
    unmount() {
      unmounted = true;
      clearTimers();
    },
  };
}
