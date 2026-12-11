/**
 * Módulo #6 de F3nix Hub: 🏛️ Al Mando por 5 Minutos (Simulador de Crisis Semanal estilo Reigns).
 * Estética: Viñeta Editorial / Cómic Minimalista con tarjetas inclinables y portada de diario personalizada.
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { launchConfetti } from '../../confetti.js';
import { escapeHTML } from '../../core/utils.js';
import { attachDoubleRewardButton } from '../../core/monetize.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const SCENE_ART = {
  tech: `<svg viewBox="0 0 120 72" class="w-28 h-16"><rect x="14" y="10" width="92" height="52" rx="10" fill="#0F172A" stroke="#38BDF8" stroke-width="3"/><circle cx="42" cy="36" r="12" fill="none" stroke="#F59E0B" stroke-width="3"/><path d="M42 28v16M34 36h16" stroke="#F59E0B" stroke-width="3" stroke-linecap="round"/><path d="M64 26h28M64 36h22M64 46h28" stroke="#38BDF8" stroke-width="3" stroke-linecap="round"/></svg>`,
  economy: `<svg viewBox="0 0 120 72" class="w-28 h-16"><rect x="14" y="10" width="92" height="52" rx="10" fill="#0F172A" stroke="#F59E0B" stroke-width="3"/><path d="M26 50 L46 34 L62 42 L88 20" fill="none" stroke="#10B981" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="88" cy="20" r="5" fill="#F59E0B"/></svg>`,
  crowd: `<svg viewBox="0 0 120 72" class="w-28 h-16"><rect x="14" y="10" width="92" height="52" rx="10" fill="#0F172A" stroke="#F472B6" stroke-width="3"/><circle cx="40" cy="30" r="7" fill="#F472B6"/><circle cx="60" cy="26" r="8" fill="#FBBF24"/><circle cx="80" cy="30" r="7" fill="#38BDF8"/><path d="M28 52c2-9 22-9 24 0M47 52c2-11 24-11 26 0M68 52c2-9 22-9 24 0" stroke="#E2E8F0" stroke-width="2.5" fill="none"/></svg>`,
  sports: `<svg viewBox="0 0 120 72" class="w-28 h-16"><rect x="14" y="10" width="92" height="52" rx="10" fill="#0F172A" stroke="#10B981" stroke-width="3"/><circle cx="60" cy="36" r="16" fill="none" stroke="#F8FAFC" stroke-width="3"/><polygon points="60,26 68,33 65,43 55,43 52,33" fill="#10B981"/></svg>`,
  media: `<svg viewBox="0 0 120 72" class="w-28 h-16"><rect x="14" y="10" width="92" height="52" rx="10" fill="#0F172A" stroke="#A78BFA" stroke-width="3"/><rect x="28" y="20" width="64" height="32" rx="6" fill="#1E1B4B" stroke="#F59E0B" stroke-width="2.5"/><polygon points="54,29 54,43 68,36" fill="#F59E0B"/></svg>`,
  energy: `<svg viewBox="0 0 120 72" class="w-28 h-16"><rect x="14" y="10" width="92" height="52" rx="10" fill="#0F172A" stroke="#FBBF24" stroke-width="3"/><polygon points="64,16 44,40 58,40 54,58 76,32 62,32" fill="#FBBF24"/></svg>`,
};

const STAT_META = [
  { key: 'econ', icon: '💰', label: 'Econ', color: 'from-emerald-400 to-teal-400' },
  { key: 'mood', icon: '😊', label: 'Humor', color: 'from-amber-400 to-orange-400' },
  { key: 'tech', icon: '💻', label: 'Tech', color: 'from-sky-400 to-cyan-400' },
  { key: 'pop', icon: '⭐', label: 'Pop', color: 'from-violet-400 to-pink-400' },
];

export function mountMandoApp(container, ctx) {
  let edition = null;
  let weekKey = '';
  let leaderboard = [];
  let stats = { econ: 50, mood: 50, tech: 50, pop: 50 };
  let cardIdx = 0;
  let choices = [];
  let locked = false;
  let usedRescue = false;
  let destroyed = false;

  container.innerHTML = `
    <div id="mn-root" class="screen-enter flex-1 flex flex-col justify-between gap-3">
      <!-- Carga -->
      <section id="mn-loading" class="flex-1 flex flex-col items-center justify-center text-center py-12">
        <div class="w-16 h-16 rounded-2xl bg-amber-400/20 border-2 border-amber-400 flex items-center justify-center text-3xl animate-pulse mb-4">🏛️</div>
        <h2 class="font-display text-xl font-extrabold text-white">Preparando Crisis Semanal...</h2>
        <p class="text-xs text-slate-400 mt-1.5 max-w-xs">Tu gabinete está redactando las 6 decisiones más difíciles de la semana...</p>
      </section>

      <!-- Juego Viñeta Editorial -->
      <section id="mn-game" class="hidden flex-1 flex flex-col justify-between gap-3">
        <!-- 4 Indicadores estilo Reigns -->
        <div class="glass-comic rounded-2xl p-3 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span id="mn-theme-title" class="font-display text-xs font-extrabold text-amber-300 truncate">Crisis Semanal</span>
            <span id="mn-turn-pill" class="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/10 text-white shrink-0">Carta 1/6</span>
          </div>
          <div id="mn-stats-bar" class="grid grid-cols-4 gap-2"></div>
        </div>

        <!-- Consecuencia anterior -->
        <div id="mn-flash-bar" class="hidden screen-enter px-3 py-2 rounded-xl bg-amber-400/15 border border-amber-400/35 text-[11px] font-bold text-amber-100 text-center"></div>

        <!-- Tarjeta Viñeta Cómic deslizable -->
        <div class="relative my-auto select-none touch-none py-1">
          <div id="mn-card" class="comic-card rounded-2xl p-4 min-h-[275px] flex flex-col justify-between relative overflow-hidden transition-transform duration-150 will-change-transform cursor-grab active:cursor-grabbing">
            <!-- Banner elección al arrastrar -->
            <div id="mn-preview-banner" class="opacity-0 pointer-events-none absolute top-0 inset-x-0 py-2 px-3 bg-amber-400 text-slate-950 font-display font-black text-xs text-center uppercase tracking-wider transition-opacity">
              Decisión
            </div>

            <!-- Cabecera personaje + ilustración SVG -->
            <div class="flex items-center justify-between gap-3 pt-1">
              <div class="min-w-0">
                <span id="mn-role" class="inline-block text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/35">
                  Asesor
                </span>
                <p id="mn-speaker" class="font-display text-base font-extrabold text-white mt-1 truncate">Nombre</p>
              </div>
              <div id="mn-scene-svg" class="shrink-0"></div>
            </div>

            <!-- Dilema -->
            <p id="mn-dilemma" class="text-sm sm:text-[15px] font-bold text-slate-100 leading-snug my-3">
              Cargando dilema...
            </p>

            <!-- Etiquetas guía de swipe -->
            <div class="border-t border-white/10 pt-2.5 flex items-center justify-between gap-2 text-[11px] font-extrabold">
              <span id="mn-hint-left" class="text-pink-300 truncate">← Izq</span>
              <span id="mn-hint-right" class="text-cyan-300 truncate text-right">Der →</span>
            </div>
          </div>
        </div>

        <!-- Botones Izquierda / Derecha -->
        <div class="grid grid-cols-2 gap-2.5">
          <button id="mn-btn-left" type="button"
            class="py-3.5 px-3 rounded-2xl bg-pink-500/15 hover:bg-pink-500/25 border-2 border-pink-400/50 text-pink-200 font-display font-extrabold text-xs leading-tight transition active:scale-95">
            ← <span id="mn-btn-left-txt">Opción A</span>
          </button>
          <button id="mn-btn-right" type="button"
            class="py-3.5 px-3 rounded-2xl bg-cyan-500/15 hover:bg-cyan-500/25 border-2 border-cyan-400/50 text-cyan-200 font-display font-extrabold text-xs leading-tight transition active:scale-95">
            <span id="mn-btn-right-txt">Opción B</span> →
          </button>
        </div>

        <!-- Overlay Rescate de Emergencia (Monetización Adsgram) -->
        <div id="mn-rescue-overlay" class="hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div class="sheet-enter w-full max-w-sm glass-comic rounded-3xl p-5 text-center space-y-3 border-2 border-amber-400/60">
            <span class="text-3xl">🚨</span>
            <h3 class="font-display text-lg font-black text-white">¡Crisis Crítica! Un indicador llegó a 0</h3>
            <p class="text-xs text-slate-300 leading-snug">
              Activá el <strong>Rescate de Emergencia</strong> mirando un anuncio corto para restaurar tus barras críticas a 35 y terminar el mandato.
            </p>
            <button id="mn-rescue-accept" type="button"
              class="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-display font-black text-sm active:scale-95 transition">
              🎬 Activar Rescate (15s)
            </button>
            <button id="mn-rescue-skip" type="button"
              class="w-full py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-300">
              Aceptar caída y ver mi portada
            </button>
          </div>
        </div>
      </section>

      <!-- Pantalla Final: Portada de Diario Personalizada -->
      <section id="mn-results" class="hidden screen-enter flex-1 flex flex-col justify-between gap-3.5">
        <div class="space-y-3">
          <!-- Portada de Diario con tu nombre real -->
          <div class="newsprint-card rounded-2xl p-4 space-y-3 relative overflow-hidden">
            <div class="border-y-2 border-stone-900 py-1.5 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-stone-800">
              <span>EDICIÓN EXTRA · F3NIX PRESS</span>
              <span id="mn-res-week">SEMANA</span>
            </div>

            <div class="flex items-start justify-between gap-3">
              <h2 id="mn-res-headline" class="font-serif-press text-xl font-black text-stone-900 leading-tight">
                Portada personalizada...
              </h2>
              <div id="mn-res-grade" class="ink-stamp shrink-0 w-14 h-14 rounded-xl border-4 border-stone-900 flex flex-col items-center justify-center bg-amber-300/70">
                <span class="text-[8px] font-black uppercase text-stone-800 leading-none">NOTA</span>
                <span id="mn-res-grade-val" class="font-display text-xl font-black text-stone-900 leading-none">A</span>
              </div>
            </div>

            <p id="mn-res-sub" class="text-xs font-bold text-stone-700"></p>

            <!-- 4 Barras finales -->
            <div id="mn-final-stats" class="grid grid-cols-4 gap-1.5 pt-1"></div>
          </div>

          <!-- Ranking de Mandatos de la Semana -->
          <div class="glass-card rounded-2xl p-3 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">🏛️ Mandatos de la Semana</span>
              <span id="mn-res-coins" class="text-[11px] font-black text-amber-300"></span>
            </div>
            <div id="mn-leaderboard" class="space-y-1.5 max-h-40 overflow-y-auto thin-scroll"></div>
          </div>
        </div>

        <div class="space-y-2">
          <button id="mn-double-ad-btn" type="button"
            class="hidden w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500/20 to-amber-500/20 hover:brightness-110 border border-emerald-400/45 text-emerald-200 font-display font-extrabold text-xs transition active:scale-[0.98]">
            🎬 Duplicar premio (+65 ⚡ extra)
          </button>
          <button id="mn-share-btn" type="button"
            class="btn-hero w-full py-3.5 px-4 rounded-xl text-white font-display font-extrabold text-sm transition active:scale-[0.98]">
            📰 Mandar mi portada al grupo
          </button>
          <div class="grid grid-cols-2 gap-2">
            <button id="mn-replay-btn" type="button" class="py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-200">🔄 Reintentar gestión</button>
            <button id="mn-hub-btn" type="button" class="py-2.5 rounded-xl glass-subtle text-xs font-bold text-slate-200">⊞ F3nix Hub</button>
          </div>
        </div>
      </section>
    </div>
  `;

  const q = (s) => container.querySelector(s);

  function renderStatsBar(previewEffects = null) {
    q('#mn-stats-bar').innerHTML = STAT_META.map((m) => {
      const val = stats[m.key];
      const delta = previewEffects ? Number(previewEffects[m.key] || 0) : 0;
      const dot =
        delta !== 0
          ? `<span class="w-2 h-2 rounded-full ${Math.abs(delta) >= 14 ? 'bg-amber-300 scale-125' : 'bg-white/70'} animate-pulse"></span>`
          : '<span class="w-2 h-2 rounded-full bg-transparent"></span>';
      const lowDanger = val <= 20 ? 'text-rose-400 animate-pulse' : 'text-white';
      return `
        <div class="rounded-xl bg-tg-bg/75 border border-white/8 p-2 flex flex-col items-center gap-1">
          <div class="w-full flex items-center justify-between text-[10px]">
            <span>${m.icon}</span>
            ${dot}
          </div>
          <div class="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div class="h-full rounded-full bg-gradient-to-r ${m.color} transition-all duration-300" style="width:${val}%"></div>
          </div>
          <span class="text-[10px] font-black ${lowDanger} tabular-nums">${val}</span>
        </div>
      `;
    }).join('');
  }

  function startRun() {
    stats = { econ: 50, mood: 50, tech: 50, pop: 50 };
    cardIdx = 0;
    choices = [];
    locked = false;
    usedRescue = false;
    q('#mn-loading').classList.add('hidden');
    q('#mn-results').classList.add('hidden');
    q('#mn-rescue-overlay').classList.add('hidden');
    q('#mn-game').classList.remove('hidden');
    q('#mn-flash-bar').classList.add('hidden');
    q('#mn-theme-title').textContent = edition.themeTitle;
    loadCard(0);
  }

  function loadCard(i) {
    cardIdx = i;
    locked = false;
    const c = edition.cards[i];
    const cardEl = q('#mn-card');
    cardEl.style.transform = '';
    q('#mn-preview-banner').style.opacity = '0';

    q('#mn-turn-pill').textContent = `Carta ${i + 1}/${edition.cards.length}`;
    q('#mn-role').textContent = c.role;
    q('#mn-speaker').textContent = c.speaker;
    q('#mn-scene-svg').innerHTML = SCENE_ART[c.scene] || SCENE_ART.media;
    q('#mn-dilemma').textContent = c.dilemma;
    q('#mn-hint-left').textContent = `← ${c.leftLabel}`;
    q('#mn-hint-right').textContent = `${c.rightLabel} →`;
    q('#mn-btn-left-txt').textContent = c.leftLabel;
    q('#mn-btn-right-txt').textContent = c.rightLabel;
    renderStatsBar(null);
  }

  function makeChoice(dir) {
    if (locked || destroyed) return;
    locked = true;
    soundEngine.play('card');
    triggerHaptic('medium');

    const c = edition.cards[cardIdx];
    const eff = dir === 'right' ? c.rightEffects : c.leftEffects;
    choices.push(dir);

    stats.econ = Math.max(0, Math.min(100, stats.econ + Number(eff.econ || 0)));
    stats.mood = Math.max(0, Math.min(100, stats.mood + Number(eff.mood || 0)));
    stats.tech = Math.max(0, Math.min(100, stats.tech + Number(eff.tech || 0)));
    stats.pop = Math.max(0, Math.min(100, stats.pop + Number(eff.pop || 0)));
    renderStatsBar(null);

    const flash = q('#mn-flash-bar');
    flash.textContent = `📰 ${dir === 'right' ? c.rightResult : c.leftResult}`;
    flash.classList.remove('hidden');

    const cardEl = q('#mn-card');
    cardEl.style.transform = `translateX(${dir === 'right' ? 140 : -140}px) rotate(${dir === 'right' ? 12 : -12}deg)`;

    const crashed = stats.econ <= 0 || stats.mood <= 0 || stats.tech <= 0 || stats.pop <= 0;

    setTimeout(() => {
      if (destroyed) return;
      if (crashed && !usedRescue && cardIdx + 1 < edition.cards.length) {
        q('#mn-rescue-overlay').classList.remove('hidden');
      } else if (crashed || cardIdx + 1 >= edition.cards.length) {
        finishRun();
      } else {
        loadCard(cardIdx + 1);
      }
    }, 340);
  }

  async function finishRun() {
    soundEngine.play('stamp');
    try {
      const res = await api.submitMando({
        choices,
        playerName: ctx.getPlayerName(),
        chatInstance: ctx.state.tgCtx?.chatInstance,
      });
      if (destroyed) return;
      if (res.profile) ctx.updateProfile(res.profile);
      leaderboard = res.leaderboard || [];
      renderResults(res);
      if (!res.fallenStat) launchConfetti({ particleCount: 45 });
    } catch (err) {
      ctx.showToast(err.message, '⚠️');
    }
  }

  function renderResults(res) {
    q('#mn-loading').classList.add('hidden');
    q('#mn-game').classList.add('hidden');
    q('#mn-results').classList.remove('hidden');

    q('#mn-res-week').textContent = `SEMANA ${weekKey}`;
    q('#mn-res-headline').textContent = `“${res.headline}”`;
    q('#mn-res-grade-val').textContent = res.grade || 'B';
    q('#mn-res-sub').textContent = res.fallenStat
      ? `Mandato interrumpido tras ${res.survived} de ${res.totalCards} decisiones · Crisis: ${edition.themeTitle}`
      : `¡Mandato completado (${res.survived}/${res.totalCards})! · Crisis: ${edition.themeTitle}`;
    q('#mn-res-coins').textContent = res.coinsAward > 0 ? `+${res.coinsAward} ⚡` : '';

    const fs = res.finalStats || stats;
    q('#mn-final-stats').innerHTML = STAT_META.map(
      (m) => `
      <div class="rounded-lg bg-stone-900 text-amber-100 p-2 text-center">
        <p class="text-[10px] font-bold">${m.icon} ${m.label}</p>
        <p class="font-display text-sm font-black ${fs[m.key] <= 0 ? 'text-rose-400' : 'text-amber-300'} tabular-nums">${fs[m.key]}</p>
      </div>
    `
    ).join('');

    const myId = ctx.state.profile?.id;
    q('#mn-leaderboard').innerHTML = leaderboard
      .map((r) => {
        const isMe = r.userId === myId;
        return `
          <div class="px-3 py-2 rounded-xl ${isMe ? 'bg-amber-500/15 border border-amber-400/40' : 'bg-tg-bg/65'} flex items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="text-xs font-extrabold ${isMe ? 'text-amber-300' : 'text-white'} truncate">${escapeHTML(r.playerName)} · Nota ${escapeHTML(r.grade)}</p>
              <p class="text-[10px] text-slate-400 truncate">${escapeHTML(r.headline)}</p>
            </div>
            <span class="text-[11px] font-black text-amber-300 shrink-0">${r.survivedCards}/6</span>
          </div>
        `;
      })
      .join('');

    attachDoubleRewardButton(q('#mn-double-ad-btn'), ctx, {
      baseCoins: Math.max(35, res.coinsAward || 55),
    });

    q('#mn-share-btn').onclick = async () => {
      soundEngine.play('click');
      const shareUrl = buildAppShareUrl({
        startParam: 'mando',
        botUsername: ctx.state.config.botUsername,
        appShortName: ctx.state.config.appShortName,
        fallbackQuery: { app: 'mando' },
      });
      const text = `🏛️ AL MANDO POR 5 MINUTOS (F3nix Hub)\n📰 PORTADA FINAL (Nota ${res.grade}):\n“${res.headline}”\n💰${fs.econ} · 😊${fs.mood} · 💻${fs.tech} · ⭐${fs.pop}\n¿Cuánto durás vos al mando esta semana? 👇`;
      await copyToClipboard(`${text}\n${shareUrl}`);
      shareViaTelegram({ shareUrl, text });
      ctx.showToast('Portada lista para mandar al grupo', '📰');
    };
  }

  // Arrastre interactivo con inclinación y vista previa de indicadores afectados
  const cardEl = q('#mn-card');
  let dragStartX = null;
  let dx = 0;

  cardEl.addEventListener('pointerdown', (e) => {
    if (locked) return;
    dragStartX = e.clientX;
    dx = 0;
    cardEl.style.transition = 'none';
    cardEl.setPointerCapture?.(e.pointerId);
  });

  cardEl.addEventListener('pointermove', (e) => {
    if (dragStartX === null || locked) return;
    dx = e.clientX - dragStartX;
    const rot = Math.max(-13, Math.min(13, dx * 0.08));
    cardEl.style.transform = `translateX(${dx}px) rotate(${rot}deg)`;
    const c = edition.cards[cardIdx];
    const banner = q('#mn-preview-banner');
    if (dx > 22) {
      banner.textContent = `${c.rightLabel} →`;
      banner.style.opacity = String(Math.min(1, dx / 75));
      renderStatsBar(c.rightEffects);
    } else if (dx < -22) {
      banner.textContent = `← ${c.leftLabel}`;
      banner.style.opacity = String(Math.min(1, -dx / 75));
      renderStatsBar(c.leftEffects);
    } else {
      banner.style.opacity = '0';
      renderStatsBar(null);
    }
  });

  function finishDrag() {
    if (dragStartX === null) return;
    const finalDx = dx;
    dragStartX = null;
    dx = 0;
    cardEl.style.transition = 'transform 0.18s ease-out';
    if (finalDx > 70) {
      makeChoice('right');
    } else if (finalDx < -70) {
      makeChoice('left');
    } else {
      cardEl.style.transform = '';
      q('#mn-preview-banner').style.opacity = '0';
      renderStatsBar(null);
    }
  }
  cardEl.addEventListener('pointerup', finishDrag);
  cardEl.addEventListener('pointercancel', finishDrag);

  q('#mn-btn-left').addEventListener('click', () => makeChoice('left'));
  q('#mn-btn-right').addEventListener('click', () => makeChoice('right'));
  q('#mn-rescue-accept').addEventListener('click', async () => {
    soundEngine.play('click');
    const btn = q('#mn-rescue-accept');
    btn.disabled = true;
    try {
      await ctx.watchRewardedAd('revive');
      usedRescue = true;
      stats.econ = Math.max(35, stats.econ);
      stats.mood = Math.max(35, stats.mood);
      stats.tech = Math.max(35, stats.tech);
      stats.pop = Math.max(35, stats.pop);
      q('#mn-rescue-overlay').classList.add('hidden');
      loadCard(cardIdx + 1);
    } catch (err) {
      btn.disabled = false;
      ctx.showToast(err?.message || err?.description || 'Anuncio cancelado', '⚠️');
    }
  });
  q('#mn-rescue-skip').addEventListener('click', () => {
    q('#mn-rescue-overlay').classList.add('hidden');
    finishRun();
  });
  q('#mn-replay-btn').addEventListener('click', () => {
    soundEngine.play('click');
    startRun();
  });
  q('#mn-hub-btn').addEventListener('click', () => {
    soundEngine.play('click');
    ctx.openApp('hub');
  });

  // Cargar edición semanal
  api
    .getMandoWeek()
    .then((res) => {
      if (destroyed) return;
      edition = res.edition;
      weekKey = res.weekKey;
      leaderboard = res.leaderboard || [];
      if (res.profile) ctx.updateProfile(res.profile);
      startRun();
    })
    .catch((err) => {
      ctx.showToast(err.message || 'No se pudo cargar la crisis semanal.', '⚠️');
      ctx.openApp('hub');
    });

  return {
    unmount() {
      destroyed = true;
    },
  };
}
