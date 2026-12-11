/**
 * Módulo #5 de F3nix Hub: 🗞️ ¿Real o Chamuyo? (Detector Diario de Titulares con RSS + Gemini IA).
 * Estética: Tabloide / Periódico Pop con papel de diario, sellos de tinta gigantes y máquina de escribir.
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { launchConfetti } from '../../confetti.js';
import { escapeHTML, formatNum } from '../../core/utils.js';
import { attachDoubleRewardButton } from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const CARD_DURATION = 10.0;

export function mountChamuyoApp(container, ctx) {
  let edition = null;
  let idx = 0;
  let answers = [];
  let liveScore = 0;
  let correctCount = 0;
  let timerInterval = null;
  let cardEndTime = 0;
  let timeRemaining = CARD_DURATION;
  let locked = false;
  let destroyed = false;

  container.innerHTML = `
    <div id="ch-root" class="screen-enter flex-1 flex flex-col justify-between gap-3">
      <!-- Estado Carga -->
      <section id="ch-loading" class="flex-1 flex flex-col items-center justify-center text-center py-12">
        <div class="w-16 h-16 rounded-2xl bg-amber-100 text-stone-900 border-2 border-stone-800 flex items-center justify-center text-3xl shadow-xl animate-pulse mb-4">🗞️</div>
        <h2 class="font-serif-press text-xl font-black text-amber-100">Imprimiendo Edición de Hoy...</h2>
        <p class="text-xs text-stone-400 mt-1.5 max-w-xs">Leyendo noticias reales de las últimas 24hs y mezclando 5 chamuyos creíbles...</p>
      </section>

      <!-- Pantalla Juego Tabloide -->
      <section id="ch-game" class="hidden flex-1 flex flex-col justify-between gap-3">
        <!-- Cabecera de Diario -->
        <div class="glass-tabloid rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <p class="font-serif-press text-sm font-black tracking-wide text-amber-100 uppercase leading-none">
              EL DIARIO F3NIX
            </p>
            <p id="ch-edition-meta" class="text-[10px] text-orange-200/80 font-semibold mt-1">Edición diaria · 10 titulares</p>
          </div>
          <div class="flex items-center gap-2">
            <span id="ch-counter" class="text-[11px] font-black px-2 py-1 rounded-lg bg-black/40 text-amber-200 tabular-nums">1/10</span>
            <span id="ch-timer" class="text-xs font-black px-2.5 py-1 rounded-lg bg-orange-500/25 border border-orange-400/40 text-orange-200 tabular-nums">10.0s</span>
          </div>
        </div>

        <!-- Barra de tiempo + puntos -->
        <div class="space-y-1.5">
          <div class="w-full h-2 rounded-full bg-black/50 overflow-hidden border border-white/10">
            <div id="ch-timer-bar" class="h-full bg-gradient-to-r from-amber-400 to-rose-500 rounded-full transition-all duration-75 ease-linear" style="width:100%"></div>
          </div>
          <div id="ch-dots" class="flex items-center gap-1"></div>
        </div>

        <!-- Tarjeta Deslizable Papel de Diario -->
        <div class="relative my-auto py-1 select-none touch-none">
          <div id="ch-card" class="newsprint-card rounded-2xl p-5 min-h-[265px] flex flex-col justify-between relative overflow-hidden transition-transform duration-150 will-change-transform cursor-grab active:cursor-grabbing">
            <!-- Encabezado prensa -->
            <div class="border-b-2 border-stone-800/80 pb-2 flex items-center justify-between gap-2">
              <span id="ch-section-pill" class="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 bg-stone-900 text-amber-100 rounded">
                DEPORTES
              </span>
              <span id="ch-source-label" class="text-[10px] font-bold uppercase tracking-wider text-stone-600 truncate">
                REDACCIÓN F3NIX
              </span>
            </div>

            <!-- Titular principal estilo imprenta -->
            <div class="my-4">
              <p id="ch-headline" class="font-serif-press text-[21px] sm:text-2xl font-black text-stone-900 leading-snug tracking-tight">
                Cargando titular...
              </p>
            </div>

            <!-- Pie de tarjeta / explicación revelada -->
            <div class="border-t border-stone-800/30 pt-2.5 flex items-center justify-between text-[11px] font-bold text-stone-600">
              <span id="ch-swipe-hint">← Deslizá: CHAMUYO · REAL →</span>
              <span id="ch-live-score" class="font-black text-stone-900 tabular-nums">0 pts</span>
            </div>

            <!-- Previews al arrastrar -->
            <div id="ch-drag-fake" class="opacity-0 pointer-events-none absolute top-5 right-4 border-4 border-rose-700 text-rose-700 font-black text-lg px-3 py-1 rounded-lg -rotate-12 tracking-widest uppercase bg-amber-50/90">
              CHAMUYO
            </div>
            <div id="ch-drag-real" class="opacity-0 pointer-events-none absolute top-5 left-4 border-4 border-emerald-700 text-emerald-700 font-black text-lg px-3 py-1 rounded-lg rotate-12 tracking-widest uppercase bg-amber-50/90">
              REAL
            </div>

            <!-- Sello gigante de tinta al responder -->
            <div id="ch-stamp-overlay" class="hidden absolute inset-0 bg-[#F4ECD8]/85 flex flex-col items-center justify-center text-center p-5">
              <div id="ch-stamp-badge" class="ink-stamp border-4 px-5 py-1.5 rounded-xl font-black text-2xl tracking-widest uppercase mb-3">
                VERIFICADO
              </div>
              <p id="ch-stamp-verdict" class="text-sm font-black mb-1"></p>
              <p id="ch-stamp-explain" class="text-xs font-semibold text-stone-800 leading-snug max-w-[270px]"></p>
            </div>
          </div>
        </div>

        <!-- Botones Táctiles Izq / Der -->
        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <button id="ch-btn-fake" type="button"
            class="py-3.5 px-3 rounded-2xl bg-rose-600/20 hover:bg-rose-600/35 border-2 border-rose-500/60 text-rose-200 font-display font-extrabold text-sm transition active:scale-95 flex items-center justify-center gap-2">
            <span>❌</span> CHAMUYO
          </button>
          <button id="ch-btn-real" type="button"
            class="py-3.5 px-3 rounded-2xl bg-emerald-600/20 hover:bg-emerald-600/35 border-2 border-emerald-500/60 text-emerald-200 font-display font-extrabold text-sm transition active:scale-95 flex items-center justify-center gap-2">
            <span>✅</span> REAL
          </button>
        </div>
      </section>

      <!-- Pantalla Resultados Edición -->
      <section id="ch-results" class="hidden screen-enter flex-1 flex flex-col justify-between gap-3.5">
        <div class="space-y-3">
          <!-- Portada Resumen Tabloide -->
          <div class="newsprint-card rounded-2xl p-4 space-y-2.5">
            <div class="border-b-2 border-stone-900 pb-1.5 flex items-center justify-between">
              <span class="font-serif-press text-xs font-black uppercase tracking-widest text-stone-900">EDICIÓN COMPLETADA</span>
              <span id="ch-res-coins" class="text-xs font-black text-amber-800">+0 ⚡</span>
            </div>
            <div class="flex items-center justify-between gap-3">
              <div>
                <h2 id="ch-res-title" class="font-serif-press text-2xl font-black text-stone-900 leading-tight">¡Ojo de editor!</h2>
                <p id="ch-res-sub" class="text-xs font-bold text-stone-600 mt-0.5"></p>
              </div>
              <div class="text-right shrink-0 bg-stone-900 text-amber-100 rounded-xl px-3 py-2">
                <p class="text-[9px] uppercase font-bold text-amber-300">Puntaje</p>
                <p id="ch-res-score" class="font-display text-lg font-black tabular-nums leading-none mt-0.5">0</p>
              </div>
            </div>

            <!-- Gancho social: en qué titular cayó la mayoría -->
            <div id="ch-trap-box" class="hidden rounded-xl bg-rose-900/10 border border-rose-800/35 p-3 space-y-1">
              <p id="ch-trap-stat" class="text-xs font-black text-rose-800 uppercase tracking-wide">😱 Trampa del día</p>
              <p id="ch-trap-headline" class="font-serif-press text-sm font-bold text-stone-900 leading-snug"></p>
            </div>
          </div>

          <!-- Ranking del Día -->
          <div class="glass-card rounded-2xl p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">🏆 Ranking de Lectores Hoy</span>
              <span id="ch-total-players" class="text-[10px] font-bold text-slate-400"></span>
            </div>
            <div id="ch-leaderboard" class="space-y-1.5 max-h-44 overflow-y-auto thin-scroll"></div>
          </div>
        </div>

        <div class="space-y-2">
          <button id="ch-double-ad-btn" type="button"
            class="hidden w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500/20 to-amber-500/20 hover:brightness-110 border border-emerald-400/45 text-emerald-200 font-display font-extrabold text-xs transition active:scale-[0.98]">
            🎬 Duplicar premio (+50 ⚡ extra)
          </button>
          <button id="ch-share-btn" type="button"
            class="btn-hero w-full py-3.5 px-4 rounded-xl text-white font-display font-extrabold text-sm transition active:scale-[0.98]">
            🗞️ Desafiar al grupo en Telegram
          </button>
          <button id="ch-hub-btn" type="button"
            class="w-full py-3 rounded-xl glass-subtle text-xs font-bold text-slate-200 transition active:scale-[0.98]">
            ⊞ Volver a F3nix Hub
          </button>
        </div>
      </section>
    </div>
  `;

  const q = (s) => container.querySelector(s);

  function clearTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function renderDots() {
    const cards = edition?.cards || [];
    q('#ch-dots').innerHTML = cards
      .map((_, i) => {
        const a = answers[i];
        let cls = 'bg-white/10';
        if (a) cls = a.correct ? 'bg-emerald-400' : 'bg-rose-500';
        else if (i === idx) cls = 'bg-amber-400 animate-pulse';
        return `<div class="h-1 flex-1 rounded-full ${cls}"></div>`;
      })
      .join('');
  }

  function playTypewriterBurst() {
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        if (!destroyed) soundEngine.play('typewriter');
      }, i * 55);
    }
  }

  function showCard(cardIndex) {
    clearTimer();
    idx = cardIndex;
    locked = false;
    timeRemaining = CARD_DURATION;

    const c = edition.cards[idx];
    const cardEl = q('#ch-card');
    cardEl.style.transform = '';
    q('#ch-drag-fake').style.opacity = '0';
    q('#ch-drag-real').style.opacity = '0';
    q('#ch-stamp-overlay').classList.add('hidden');

    q('#ch-counter').textContent = `${idx + 1}/${edition.cards.length}`;
    q('#ch-section-pill').textContent = c.section || 'ACTUALIDAD';
    q('#ch-source-label').textContent = c.sourceLabel || 'REDACCIÓN';
    q('#ch-headline').textContent = `“${c.headline}”`;
    q('#ch-live-score').textContent = `${formatNum(liveScore)} pts`;
    renderDots();
    playTypewriterBurst();

    cardEndTime = performance.now() + CARD_DURATION * 1000;
    let lastWhole = CARD_DURATION;
    timerInterval = setInterval(() => {
      if (destroyed) return clearTimer();
      const rem = Math.max(0, (cardEndTime - performance.now()) / 1000);
      timeRemaining = rem;
      q('#ch-timer').textContent = `${rem.toFixed(1)}s`;
      q('#ch-timer-bar').style.width = `${(rem / CARD_DURATION) * 100}%`;
      const w = Math.ceil(rem);
      if (!locked && w <= 3 && w > 0 && w !== lastWhole) {
        lastWhole = w;
        soundEngine.play('tick');
      }
      if (rem <= 0) {
        submitChoice(null);
      }
    }, 50);
  }

  function submitChoice(guessedReal) {
    if (locked || destroyed) return;
    locked = true;
    clearTimer();

    const c = edition.cards[idx];
    const isCorrect = guessedReal !== null && guessedReal === Boolean(c.isReal);
    const pts = isCorrect ? Math.round(500 + 500 * (timeRemaining / CARD_DURATION)) : 0;
    if (isCorrect) {
      correctCount += 1;
      liveScore += pts;
    }

    answers[idx] = { index: idx, guessedReal, timeRemaining: Number(timeRemaining.toFixed(2)), correct: isCorrect };
    renderDots();

    // Sello gigante de tinta
    soundEngine.play('stamp');
    triggerHaptic(isCorrect ? 'success' : 'error');

    const badge = q('#ch-stamp-badge');
    if (c.isReal) {
      badge.textContent = 'VERIFICADO';
      badge.className = 'ink-stamp border-4 border-emerald-700 text-emerald-700 px-5 py-1.5 rounded-xl font-black text-2xl tracking-widest uppercase mb-3';
    } else {
      badge.textContent = 'CHAMUYO';
      badge.className = 'ink-stamp border-4 border-rose-700 text-rose-700 px-5 py-1.5 rounded-xl font-black text-2xl tracking-widest uppercase mb-3';
    }

    const vEl = q('#ch-stamp-verdict');
    if (guessedReal === null) {
      vEl.textContent = '⏰ ¡Se acabó el tiempo!';
      vEl.className = 'text-sm font-black text-amber-800 mb-1';
    } else if (isCorrect) {
      vEl.textContent = `✓ ¡Acertaste! +${formatNum(pts)} pts`;
      vEl.className = 'text-sm font-black text-emerald-800 mb-1';
    } else {
      vEl.textContent = '✕ ¡Caíste en la trampa!';
      vEl.className = 'text-sm font-black text-rose-800 mb-1';
    }

    q('#ch-stamp-explain').textContent = c.explanation || '';
    q('#ch-stamp-overlay').classList.remove('hidden');

    setTimeout(() => {
      if (destroyed) return;
      if (idx + 1 < edition.cards.length) {
        showCard(idx + 1);
      } else {
        finishGame();
      }
    }, 1850);
  }

  async function finishGame() {
    clearTimer();
    soundEngine.play('finish');
    try {
      const res = await api.submitChamuyo({
        answers,
        playerName: ctx.getPlayerName(),
        chatInstance: ctx.state.tgCtx?.chatInstance,
      });
      if (destroyed) return;
      if (res.profile) ctx.updateProfile(res.profile);
      renderResults(res.verified, res.stats, res.coinsAward);
      if (res.verified.correctCount >= 6) launchConfetti({ particleCount: 45 });
    } catch (err) {
      ctx.showToast(err.message, '⚠️');
      renderResults({ score: liveScore, correctCount, totalCards: edition.cards.length }, edition.stats || {}, 0);
    }
  }

  function renderResults(verified, stats, coinsAward) {
    q('#ch-loading').classList.add('hidden');
    q('#ch-game').classList.add('hidden');
    q('#ch-results').classList.remove('hidden');

    const acc = verified.correctCount || 0;
    const total = verified.totalCards || 10;
    q('#ch-res-title').textContent =
      acc >= 8 ? '¡Detector Infalible!' : acc >= 5 ? '¡Buen Olfato Periodístico!' : '¡Te vendieron varios buzones!';
    q('#ch-res-sub').textContent = `${acc}/${total} titulares acertados · Edición ${edition.dateKey}`;
    q('#ch-res-score').textContent = formatNum(verified.score);
    q('#ch-res-coins').textContent = coinsAward > 0 ? `+${coinsAward} ⚡` : 'Edición jugada';

    const trap = stats?.biggestTrap;
    const trapBox = q('#ch-trap-box');
    if (trap) {
      trapBox.classList.remove('hidden');
      const kind = trap.isReal ? 'no se creyó esta noticia REAL' : 'se creyó este CHAMUYO';
      q('#ch-trap-stat').textContent = `😱 El ${trap.failPct}% ${trap.scopeLabel} ${kind}:`;
      q('#ch-trap-headline').textContent = `“${trap.headline}”`;
    } else {
      trapBox.classList.add('hidden');
    }

    const lb = stats?.leaderboard || [];
    q('#ch-total-players').textContent = `${stats?.totalPlayers || lb.length} lectores`;
    const myId = ctx.state.profile?.id;
    q('#ch-leaderboard').innerHTML = lb
      .map((p, i) => {
        const isMe = p.userId === myId;
        const medal = i === 0 ? '👑' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
        return `
          <div class="flex items-center justify-between px-3 py-2 rounded-xl ${isMe ? 'bg-orange-500/20 border border-orange-400/45' : 'bg-tg-bg/65'}">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-xs font-black w-5 text-center">${medal}</span>
              <span class="text-xs font-bold truncate ${isMe ? 'text-orange-300' : 'text-slate-100'}">${escapeHTML(p.playerName)}</span>
            </div>
            <span class="text-xs font-black text-amber-200 tabular-nums shrink-0">${p.correctCount}/${p.totalCards} · ${formatNum(p.score)}</span>
          </div>
        `;
      })
      .join('');

    attachDoubleRewardButton(q('#ch-double-ad-btn'), ctx, {
      baseCoins: Math.max(35, coinsAward || 50),
    });

    q('#ch-share-btn').onclick = async () => {
      soundEngine.play('click');
      const shareUrl = buildAppShareUrl({
        startParam: 'chamuyo',
        botUsername: ctx.state.config.botUsername,
        appShortName: ctx.state.config.appShortName,
        fallbackQuery: { app: 'chamuyo' },
      });
      const trapLine = trap ? `\n😱 El ${trap.failPct}% cayó en el titular trampa de hoy.` : '';
      const text = `🗞️ ¿REAL O CHAMUYO? (${edition.dateKey})\nDetecté ${acc}/${total} titulares (${formatNum(verified.score)} pts).${trapLine}\n¿A ver si no te comés el chamuyo? 👇`;
      await copyToClipboard(`${text}\n${shareUrl}`);
      shareViaTelegram({ shareUrl, text });
      ctx.showToast('Reto listo para el grupo', '🗞️');
    };
  }

  // Gesto de arrastre (swipe izq/der estilo tabloide)
  const cardEl = q('#ch-card');
  let startX = null;
  let currentDx = 0;

  cardEl.addEventListener('pointerdown', (e) => {
    if (locked) return;
    startX = e.clientX;
    currentDx = 0;
    cardEl.style.transition = 'none';
    cardEl.setPointerCapture?.(e.pointerId);
  });

  cardEl.addEventListener('pointermove', (e) => {
    if (startX === null || locked) return;
    currentDx = e.clientX - startX;
    const rot = Math.max(-14, Math.min(14, currentDx * 0.08));
    cardEl.style.transform = `translateX(${currentDx}px) rotate(${rot}deg)`;
    q('#ch-drag-real').style.opacity = String(Math.max(0, Math.min(1, currentDx / 85)));
    q('#ch-drag-fake').style.opacity = String(Math.max(0, Math.min(1, -currentDx / 85)));
  });

  function endDrag() {
    if (startX === null) return;
    const dx = currentDx;
    startX = null;
    currentDx = 0;
    cardEl.style.transition = 'transform 0.18s ease-out';
    if (dx > 75) {
      submitChoice(true);
    } else if (dx < -75) {
      submitChoice(false);
    } else {
      cardEl.style.transform = '';
      q('#ch-drag-real').style.opacity = '0';
      q('#ch-drag-fake').style.opacity = '0';
    }
  }
  cardEl.addEventListener('pointerup', endDrag);
  cardEl.addEventListener('pointercancel', endDrag);

  q('#ch-btn-fake').addEventListener('click', () => submitChoice(false));
  q('#ch-btn-real').addEventListener('click', () => submitChoice(true));
  q('#ch-hub-btn').addEventListener('click', () => {
    soundEngine.play('click');
    ctx.openApp('hub');
  });

  // Cargar edición del día
  api
    .getChamuyoToday()
    .then((res) => {
      if (destroyed) return;
      edition = res;
      if (res.profile) ctx.updateProfile(res.profile);
      q('#ch-edition-meta').textContent = `Edición ${res.dateKey} · ${res.source === 'rss+ai' ? 'Noticias RSS + IA' : 'Edición del día'}`;
      if (res.myPlay) {
        renderResults(
          { score: res.myPlay.score, correctCount: res.myPlay.correct_count, totalCards: res.myPlay.total_cards },
          res.stats,
          0
        );
        return;
      }
      q('#ch-loading').classList.add('hidden');
      q('#ch-game').classList.remove('hidden');
      showCard(0);
    })
    .catch((err) => {
      ctx.showToast(err.message || 'No se pudo cargar la edición de hoy.', '⚠️');
      ctx.openApp('hub');
    });

  return {
    unmount() {
      destroyed = true;
      clearTimer();
    },
  };
}
