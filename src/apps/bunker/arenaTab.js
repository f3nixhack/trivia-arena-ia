/**
 * Búnker IA — Pestaña "Arena" (3 Minijuegos + Puente Multijugador):
 * 1) Cazador de Estafas Contrarreloj (Simulador interactivo de chats, 15s por pantalla)
 * 2) La Palabra del Día (Wordle de actualidad en español con Ñ + pista Adsgram + historia)
 * 3) ¿Qué Pasó Primero? (Línea de Tiempo semanal contrarreloj)
 */
import { api } from '../../apiClient.js';
import { soundEngine } from '../../audio.js';
import { escapeHTML, getInitial, formatNum } from '../../core/utils.js';
import { attachDoubleRewardButton } from '../../core/monetize.js';
import { launchConfetti } from '../../confetti.js';
import { triggerHaptic, buildAppShareUrl, shareViaTelegram, copyToClipboard } from '../../telegram.js';

const ARENA_MODES = [
  { id: 'hunter', icon: '🎯', label: 'Cazador' },
  { id: 'wordle', icon: '🔤', label: 'Palabra' },
  { id: 'timeline', icon: '⏳', label: 'Línea' },
];

// Banco curado de 12 casos del Cazador de Estafas (rota automáticamente 4 casos distintos por día)
const HUNTER_BANK = [
  {
    id: 'h1',
    channel: 'WhatsApp',
    channelBadge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
    sender: '+54 9 11 4022-8810 · "Soporte MercadoPago"',
    time: '10:42',
    isLegit: false,
    correctZone: 'code',
    explain: 'Ningún soporte oficial te escribe desde un celular común ni te pide el código de 6 dígitos por WhatsApp.',
    zones: [
      { id: 'sender', label: 'Remitente', text: 'Soporte MercadoPago (Número sin tilde verificado)' },
      { id: 'intro', label: 'Mensaje', text: 'Detectamos un acceso extraño en tu cuenta. Para bloquearlo te enviamos un SMS.' },
      { id: 'code', label: 'Pedido crítico', text: 'Reenvianos ahora el código de 6 dígitos que te llegó o perdés el saldo en 5 min.' },
    ],
  },
  {
    id: 'h2',
    channel: 'SMS Correo',
    channelBadge: 'bg-amber-500/20 text-amber-200 border-amber-400/35',
    sender: 'Envios-AR',
    time: '12:15',
    isLegit: false,
    correctZone: 'link',
    explain: 'El dominio termina en ".xyz" imitando al Correo Oficial: es una web falsa para robar datos de tarjeta.',
    zones: [
      { id: 'intro', label: 'Aviso', text: 'Tu paquete #AR-8921 está demorado en sucursal por dirección incompleta.' },
      { id: 'link', label: 'Enlace adjunto', text: 'Actualizá y pagá $1.350 en: http://correoargentino-pagos.xyz/retiro' },
      { id: 'footer', label: 'Cierre', text: 'Gracias por utilizar nuestro servicio postal.' },
    ],
  },
  {
    id: 'h3',
    channel: 'Telegram',
    channelBadge: 'bg-sky-500/20 text-sky-200 border-sky-400/35',
    sender: 'Grupo Familia · Mamá',
    time: '14:05',
    isLegit: true,
    correctZone: 'legit',
    explain: '¡Es un mensaje normal! No pide plata urgente, no pide códigos ni tiene enlaces sospechosos.',
    zones: [
      { id: 'sender', label: 'Contacto conocido', text: 'Mamá (en el grupo familiar de siempre)' },
      { id: 'intro', label: 'Mensaje', text: 'Chicos el domingo hacemos pastas a las 13hs, confirmen quién viene así compro.' },
      { id: 'footer', label: 'Cierre', text: 'Traigan bebida si pueden ❤️' },
    ],
  },
  {
    id: 'h4',
    channel: 'Email Banco',
    channelBadge: 'bg-violet-500/20 text-violet-200 border-violet-400/35',
    sender: 'seguridad@banco-nacion-alertas.top',
    time: '16:28',
    isLegit: false,
    correctZone: 'sender',
    explain: 'Fijate en el dominio del remitente ("banco-nacion-alertas.top"): no corresponde al dominio oficial del banco.',
    zones: [
      { id: 'sender', label: 'Remitente Email', text: 'De: seguridad@banco-nacion-alertas.top' },
      { id: 'intro', label: 'Asunto', text: 'Actualización obligatoria de Token de Seguridad' },
      { id: 'footer', label: 'Cuerpo', text: 'Ingresá a tu Home Banking habitual para revisar tus movimientos.' },
    ],
  },
  {
    id: 'h5',
    channel: 'SMS Tránsito',
    channelBadge: 'bg-amber-500/20 text-amber-200 border-amber-400/35',
    sender: 'Multas-Vial',
    time: '09:18',
    isLegit: false,
    correctZone: 'link',
    explain: 'Las multas oficiales nunca se cobran desde acortadores bit.ly ni amenazan con embargos en 2 horas.',
    zones: [
      { id: 'intro', label: 'Notificación', text: 'Infracción por exceso de velocidad registrada hoy. Descuento 50% por 2 horas.' },
      { id: 'link', label: 'Pago rápido', text: 'Aboná con tarjeta en: https://bit.ly/multa-urgente-ar99' },
      { id: 'footer', label: 'Aviso', text: 'Evite recargos judiciales.' },
    ],
  },
  {
    id: 'h6',
    channel: 'WhatsApp',
    channelBadge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
    sender: '+54 9 11 6712-3309 · "Primo Lucas (nuevo cel)"',
    time: '19:40',
    isLegit: false,
    correctZone: 'code',
    explain: 'Clásica estafa del "cambié de celular": piden transferencia urgente a un CBU ajeno sin atender llamada de voz.',
    zones: [
      { id: 'sender', label: 'Contacto', text: 'Número desconocido con foto genérica' },
      { id: 'intro', label: 'Excusa', text: 'Hola! Se me rompió el celu y este es mi número nuevo. Estoy trabado en el banco.' },
      { id: 'code', label: 'Transferencia', text: '¿Me prestás $85.000 al alias juan.perez.mp32? Te devuelvo en 1 hora, no me llames.' },
    ],
  },
  {
    id: 'h7',
    channel: 'WhatsApp',
    channelBadge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
    sender: 'Fútbol 5 · Nico',
    time: '18:10',
    isLegit: true,
    correctZone: 'legit',
    explain: 'Mensaje legítimo de un contacto conocido coordinando un partido normal sin enlaces raros ni apuros financieros.',
    zones: [
      { id: 'sender', label: 'Contacto', text: 'Nico (Grupo Fútbol Jueves)' },
      { id: 'intro', label: 'Mensaje', text: 'Che reservé cancha 2 para mañana a las 20hs, somos 9 por ahora.' },
      { id: 'footer', label: 'Cierre', text: 'Si alguien tiene un amigo arquero que avise!' },
    ],
  },
  {
    id: 'h8',
    channel: 'Telegram',
    channelBadge: 'bg-sky-500/20 text-sky-200 border-sky-400/35',
    sender: '@Telegram_Security_Bot_99',
    time: '11:02',
    isLegit: false,
    correctZone: 'sender',
    explain: 'Telegram oficial nunca te escribe desde bots con números al final ni amenaza con borrar tu cuenta en 24hs.',
    zones: [
      { id: 'sender', label: 'Usuario', text: '@Telegram_Security_Bot_99 (sin tilde oficial)' },
      { id: 'intro', label: 'Alerta', text: 'Tu cuenta fue reportada por actividad inusual y será eliminada hoy.' },
      { id: 'footer', label: 'Acción', text: 'Verificá tu identidad iniciando sesión en el portal de soporte.' },
    ],
  },
  {
    id: 'h9',
    channel: 'Email Streaming',
    channelBadge: 'bg-violet-500/20 text-violet-200 border-violet-400/35',
    sender: 'pagos@netflix-renovar-cuenta.click',
    time: '21:15',
    isLegit: false,
    correctZone: 'link',
    explain: 'El dominio ".click" no pertenece a Netflix: busca que ingreses los datos de tu tarjeta de crédito.',
    zones: [
      { id: 'intro', label: 'Asunto', text: 'No pudimos procesar tu último pago mensual.' },
      { id: 'link', label: 'Botón', text: 'Actualizá tu tarjeta ahora en https://netflix-renovar-cuenta.click/billing' },
      { id: 'footer', label: 'Cierre', text: 'Tu cuenta seguirá suspendida hasta confirmar.' },
    ],
  },
  {
    id: 'h10',
    channel: 'WhatsApp',
    channelBadge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
    sender: '+54 9 351 209-4411 · "Comprador Marketplace"',
    time: '15:22',
    isLegit: false,
    correctZone: 'code',
    explain: 'Para recibir una transferencia jamás necesitás ir a un cajero ni pasar claves Token ni aprobar solicitudes de débito.',
    zones: [
      { id: 'intro', label: 'Oferta', text: 'Te compro la bici ya mismo! Te transferí de más por error desde cuenta empresa.' },
      { id: 'code', label: 'Pedido trampa', text: 'Para liberar el pago andá al cajero o pasame el código Token de tu Home Banking.' },
      { id: 'footer', label: 'Presión', text: 'Hacelo rápido que mi contador ya cierra.' },
    ],
  },
  {
    id: 'h11',
    channel: 'Email Trabajo',
    channelBadge: 'bg-violet-500/20 text-violet-200 border-violet-400/35',
    sender: 'sofia.gomez@empresa-tuya.com',
    time: '10:05',
    isLegit: true,
    correctZone: 'legit',
    explain: 'Correo laboral normal de una compañera conocida sobre una reunión habitual, sin links externos ni pedidos de claves.',
    zones: [
      { id: 'sender', label: 'Remitente', text: 'De: sofia.gomez@empresa-tuya.com' },
      { id: 'intro', label: 'Asunto', text: 'Minuta de la reunión del martes' },
      { id: 'footer', label: 'Cuerpo', text: 'Te dejé los comentarios en el documento compartido de siempre. Avisame si podés revisarlo mañana.' },
    ],
  },
  {
    id: 'h12',
    channel: 'Instagram DM',
    channelBadge: 'bg-pink-500/20 text-pink-200 border-pink-400/35',
    sender: '@sorteo_iphone_oficial_2026',
    time: '20:50',
    isLegit: false,
    correctZone: 'link',
    explain: 'Los sorteos truchos te piden pagar un "envío mínimo" en dominios .buzz/.xyz para clonar tu tarjeta.',
    zones: [
      { id: 'intro', label: 'Premio', text: '🎉 ¡GANASTE un celular último modelo en nuestro sorteo aniversario!' },
      { id: 'link', label: 'Reclamo', text: 'Solo aboná $2.500 de envío en: https://premios-entrega-ya.buzz/reclamar' },
      { id: 'footer', label: 'Urgencia', text: 'Tenés 30 minutos o sorteamos otro ganador.' },
    ],
  },
];

function pickDailyHunterCases(dateKey) {
  const seedStr = String(dateKey || new Date().toISOString().slice(0, 10));
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const scams = HUNTER_BANK.filter((c) => !c.isLegit);
  const legits = HUNTER_BANK.filter((c) => c.isLegit);

  const pickedScams = [];
  const used = new Set();
  for (let step = 0; step < 3; step += 1) {
    let idx = ((h >>> (step * 5)) + step * 3) % scams.length;
    while (used.has(idx)) idx = (idx + 1) % scams.length;
    used.add(idx);
    pickedScams.push(scams[idx]);
  }
  const legitPick = legits[h % legits.length];
  const insertAt = h % 4;
  const combined = [...pickedScams];
  combined.splice(insertAt, 0, legitPick);
  return combined;
}

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'],
  ['✓', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', '⌫'],
];

function evaluateWordleGuess(guess, target) {
  const res = Array(target.length).fill('absent');
  const counts = {};
  for (let i = 0; i < target.length; i += 1) {
    if (guess[i] === target[i]) {
      res[i] = 'correct';
    } else {
      counts[target[i]] = (counts[target[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < target.length; i += 1) {
    if (res[i] === 'correct') continue;
    const ch = guess[i];
    if (counts[ch] > 0) {
      res[i] = 'present';
      counts[ch] -= 1;
    }
  }
  return res;
}

export function renderArenaTab(stage, bunkerCtx, opts = {}) {
  const ctx = bunkerCtx.hubCtx;
  const data = bunkerCtx.state.data || {};
  let activeMode = ['hunter', 'wordle', 'timeline'].includes(opts.game) ? opts.game : 'hunter';
  let activeTimer = null;
  let keydownHandler = null;

  function clearActiveResources() {
    if (activeTimer) {
      clearInterval(activeTimer);
      activeTimer = null;
    }
    if (keydownHandler) {
      window.removeEventListener('keydown', keydownHandler);
      keydownHandler = null;
    }
  }

  function render() {
    clearActiveResources();
    stage.innerHTML = `
      <div class="screen-enter space-y-3">
        <!-- Selector 3 Minijuegos de Búnker Arena -->
        <div class="grid grid-cols-3 gap-1.5">
          ${ARENA_MODES.map(
            (m) => `
            <button type="button" data-arena-mode="${m.id}"
              class="py-2 px-1.5 rounded-xl text-[11px] font-extrabold transition flex items-center justify-center gap-1 ${
                activeMode === m.id
                  ? 'bg-teal-500/20 text-teal-200 border border-teal-400/45 shadow-sm'
                  : 'glass-subtle text-slate-400 hover:text-white'
              }">
              <span>${m.icon}</span>
              <span>${m.label}</span>
            </button>
          `
          ).join('')}
        </div>

        <div id="arena-game-stage"></div>

        <!-- Puente rápido a los Juegos Grupales del Hub -->
        <div class="grid grid-cols-2 gap-2 pt-1">
          <button type="button" data-hub-jump="trivia"
            class="glass-featured rounded-xl p-2.5 text-left hover:brightness-110 transition active:scale-95">
            <p class="text-xs font-extrabold text-white">⚡ Trivia Arena</p>
            <p class="text-[10px] text-sky-200/80">En vivo + Edición Ayer</p>
          </button>
          <button type="button" data-hub-jump="chamuyo"
            class="glass-tabloid rounded-xl p-2.5 text-left hover:brightness-110 transition active:scale-95">
            <p class="text-xs font-extrabold text-white">🗞️ Real o Chamuyo</p>
            <p class="text-[10px] text-orange-200/80">Titulares del día</p>
          </button>
        </div>
      </div>
    `;

    stage.querySelectorAll('[data-arena-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        triggerHaptic('selection');
        activeMode = btn.dataset.arenaMode;
        render();
      });
    });

    stage.querySelectorAll('[data-hub-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.play('click');
        ctx.openApp(btn.dataset.hubJump);
      });
    });

    const gameStage = stage.querySelector('#arena-game-stage');
    if (activeMode === 'hunter') mountHunterGame(gameStage);
    else if (activeMode === 'wordle') mountWordleGame(gameStage);
    else mountTimelineGame(gameStage);
  }

  // ============================================================================
  // MINIJUEGO 1: CAZADOR DE ESTAFAS CONTRARRELOJ (15s POR PANTALLA)
  // ============================================================================
  function mountHunterGame(host) {
    const todayCases = pickDailyHunterCases(bunkerCtx.state.dateKey);
    let phase = 'intro'; // intro | play | finish
    let idx = 0;
    let timeLeft = 15;
    let score = 0;
    let hits = 0;
    let answered = false;

    function renderHunter() {
      clearActiveResources();

      if (phase === 'intro') {
        const board = bunkerCtx.state.hunterBoard || [];
        host.innerHTML = `
          <div class="glass-card rounded-2xl p-4 space-y-3 border border-rose-400/25">
            <div class="flex items-center gap-3">
              <div class="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-2xl shrink-0">🎯</div>
              <div>
                <h3 class="font-display text-base font-extrabold text-white leading-tight">Cazador de Estafas</h3>
                <p class="text-[11px] text-slate-300">Tocá directamente la zona trampa del chat en 15s (o marcá si es legítimo).</p>
              </div>
            </div>
            <button id="hunter-start-btn" type="button"
              class="btn-hero-bunker w-full py-3 rounded-xl text-white font-display font-extrabold text-sm active:scale-95 transition">
              🎯 Iniciar cacería (4 chats)
            </button>
            ${
              board.length
                ? `
              <div class="pt-2 border-t border-white/8 space-y-1.5">
                <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">🏆 Top Cazadores Hoy</p>
                ${board
                  .slice(0, 5)
                  .map(
                    (b, i) => `
                  <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-tg-bg/65 text-xs">
                    <span class="font-bold text-slate-200 truncate">${i === 0 ? '👑' : `#${i + 1}`} ${escapeHTML(b.player_name)}</span>
                    <span class="font-black text-teal-300 tabular-nums shrink-0">${formatNum(b.score)} pts</span>
                  </div>
                `
                  )
                  .join('')}
              </div>`
                : ''
            }
          </div>
        `;
        host.querySelector('#hunter-start-btn')?.addEventListener('click', () => {
          soundEngine.play('click');
          triggerHaptic('medium');
          idx = 0;
          score = 0;
          hits = 0;
          phase = 'play';
          renderHunter();
        });
        return;
      }

      if (phase === 'finish') {
        host.innerHTML = `
          <div class="glass-card rounded-2xl p-4 space-y-3 border border-teal-400/35 text-center">
            <p class="text-3xl">${hits === todayCases.length ? '🏆' : '🎯'}</p>
            <div>
              <h3 class="font-display text-lg font-extrabold text-white">${formatNum(score)} puntos</h3>
              <p class="text-xs text-teal-200 font-bold">Acertaste ${hits}/${todayCases.length} casos sospechosos</p>
              <p id="hunter-coins-note" class="text-[11px] text-amber-300 font-bold mt-1">Guardando puntuación...</p>
            </div>

            <button id="hunter-double-btn" type="button"
              class="hidden w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500/25 to-teal-500/25 border border-emerald-400/45 text-emerald-200 font-display font-extrabold text-xs">
            </button>

            <div class="grid grid-cols-2 gap-2">
              <button id="hunter-share-btn" type="button"
                class="btn-hero-bunker py-2.5 px-3 rounded-xl text-xs font-extrabold text-white">
                📣 Retar al grupo
              </button>
              <button id="hunter-replay-btn" type="button"
                class="py-2.5 px-3 rounded-xl glass-subtle text-xs font-bold text-slate-200">
                🔄 Jugar otra vez
              </button>
            </div>

            <div id="hunter-board-live" class="text-left space-y-1.5 pt-2 border-t border-white/8"></div>
          </div>
        `;

        if (hits >= 3) launchConfetti({ particleCount: 45 });

        api
          .submitBunkerScore({
            minigame: 'hunter',
            score,
            detail: `${hits}/${todayCases.length} cazadas`,
            playerName: ctx.getPlayerName(),
            chatInstance: ctx.state.tgCtx?.chatInstance,
          })
          .then((res) => {
            if (res.profile) ctx.updateProfile(res.profile);
            if (res.leaderboard) bunkerCtx.setHunterBoard(res.leaderboard);
            const note = host.querySelector('#hunter-coins-note');
            if (note) {
              note.textContent = res.coinsAward > 0 ? `+${res.coinsAward} ⚡ F3nix Coins acreditados` : 'Puntuación diaria actualizada ✓';
            }
            attachDoubleRewardButton(host.querySelector('#hunter-double-btn'), ctx, {
              baseCoins: Math.max(35, res.coinsAward || 40),
            });
            const bl = host.querySelector('#hunter-board-live');
            if (bl && res.leaderboard?.length) {
              bl.innerHTML =
                '<p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">🏆 Ranking Hoy</p>' +
                res.leaderboard
                  .slice(0, 5)
                  .map(
                    (b, i) => `
                  <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-tg-bg/65 text-xs">
                    <span class="font-bold text-slate-200 truncate">${i === 0 ? '👑' : `#${i + 1}`} ${escapeHTML(b.player_name)}</span>
                    <span class="font-black text-teal-300 tabular-nums shrink-0">${formatNum(b.score)} pts</span>
                  </div>
                `
                  )
                  .join('');
            }
          })
          .catch(() => {});

        host.querySelector('#hunter-share-btn')?.addEventListener('click', async () => {
          const shareUrl = buildAppShareUrl({
            startParam: 'bunker_arena',
            botUsername: ctx.state.config.botUsername,
            appShortName: ctx.state.config.appShortName,
            fallbackQuery: { app: 'bunker', tab: 'arena' },
          });
          const text = `🎯 Cazador de Estafas (Búnker IA): hice ${formatNum(score)} pts (${hits}/${todayCases.length}) detectando trampas en chats. ¿Vos caés o las cazás? 👇`;
          await copyToClipboard(`${text}\n${shareUrl}`);
          shareViaTelegram({ shareUrl, text });
        });

        host.querySelector('#hunter-replay-btn')?.addEventListener('click', () => {
          idx = 0;
          score = 0;
          hits = 0;
          phase = 'play';
          renderHunter();
        });
        return;
      }

      // Pantalla de juego activo
      const item = todayCases[idx];
      timeLeft = 15;
      answered = false;

      host.innerHTML = `
        <div class="glass-card rounded-2xl p-3.5 space-y-3 border border-white/12">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${item.channelBadge}">
              ${escapeHTML(item.channel)} · Caso ${idx + 1}/${todayCases.length}
            </span>
            <span id="hunter-timer" class="text-xs font-black text-amber-300 tabular-nums px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/35">
              ⏱ 15s
            </span>
          </div>

          <p class="text-[11px] font-bold text-slate-300">
            👆 Tocá directamente la zona sospechosa del chat (o marcá si es seguro):
          </p>

          <!-- Simulador de Chat Interactivo -->
          <div class="rounded-2xl bg-[#0B1220] border border-slate-700/80 p-3 space-y-2 shadow-inner">
            <div class="flex items-center justify-between text-[10px] text-slate-400 pb-1.5 border-b border-white/8">
              <span class="font-bold truncate">${escapeHTML(item.sender)}</span>
              <span class="shrink-0">${item.time}</span>
            </div>
            <div class="space-y-1.5">
              ${item.zones
                .map(
                  (z) => `
                <button type="button" data-hunt-zone="${z.id}"
                  class="hunt-zone-btn w-full text-left p-2.5 rounded-xl bg-slate-800/85 hover:bg-slate-700/90 border border-white/10 transition active:scale-[0.99]">
                  <span class="block text-[9px] font-extrabold uppercase tracking-wider text-slate-400 mb-0.5">${escapeHTML(z.label)}</span>
                  <span class="block text-xs text-slate-100 leading-snug break-words">${escapeHTML(z.text)}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>

          <button type="button" data-hunt-zone="legit"
            class="hunt-zone-btn w-full py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-xs font-extrabold text-emerald-200 transition active:scale-95">
            ✓ Es un mensaje legítimo (sin estafa)
          </button>

          <div id="hunter-fb" class="hidden"></div>
        </div>
      `;

      function resolveChoice(chosenZone) {
        if (answered) return;
        answered = true;
        clearActiveResources();

        const isCorrect = chosenZone === item.correctZone;
        if (isCorrect) {
          hits += 1;
          score += 400 + timeLeft * 40;
          soundEngine.play('correct');
          triggerHaptic('success');
        } else {
          soundEngine.play('wrong');
          triggerHaptic('error');
        }

        host.querySelectorAll('.hunt-zone-btn').forEach((btn) => {
          btn.disabled = true;
          const z = btn.dataset.huntZone;
          if (z === item.correctZone) {
            btn.className = 'w-full text-left p-2.5 rounded-xl bg-emerald-500/25 border-2 border-emerald-400 text-emerald-100 text-xs font-bold';
          } else if (z === chosenZone && !isCorrect) {
            btn.className = 'w-full text-left p-2.5 rounded-xl bg-rose-500/25 border-2 border-rose-400 text-rose-100 text-xs';
          } else {
            btn.classList.add('opacity-45');
          }
        });

        const fb = host.querySelector('#hunter-fb');
        fb.classList.remove('hidden');
        fb.innerHTML = `
          <div class="rounded-xl border p-3 space-y-2 ${isCorrect ? 'bg-emerald-500/12 border-emerald-400/40 text-emerald-100' : 'bg-rose-500/12 border-rose-400/40 text-rose-100'}">
            <p class="text-xs font-extrabold">${chosenZone === '__timeout__' ? '⏱ ¡Se acabó el tiempo!' : isCorrect ? `✓ ¡Acertaste! (+${400 + timeLeft * 40} pts)` : '✕ ¡Caíste en la distracción!'}</p>
            <p class="text-[11px] leading-snug">${escapeHTML(item.explain)}</p>
            <button id="hunter-next-btn" type="button" class="w-full py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold text-white">
              ${idx + 1 < todayCases.length ? 'Siguiente chat →' : 'Ver puntaje final'}
            </button>
          </div>
        `;
        fb.querySelector('#hunter-next-btn')?.addEventListener('click', () => {
          soundEngine.play('click');
          idx += 1;
          if (idx >= todayCases.length) phase = 'finish';
          renderHunter();
        });
      }

      host.querySelectorAll('.hunt-zone-btn').forEach((btn) => {
        btn.addEventListener('click', () => resolveChoice(btn.dataset.huntZone));
      });

      activeTimer = setInterval(() => {
        timeLeft -= 1;
        const tEl = host.querySelector('#hunter-timer');
        if (tEl) {
          tEl.textContent = `⏱ ${Math.max(0, timeLeft)}s`;
          if (timeLeft <= 5) tEl.className = 'text-xs font-black text-rose-300 tabular-nums px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-400/45';
        }
        if (timeLeft <= 0) resolveChoice('__timeout__');
      }, 1000);
    }

    renderHunter();
  }

  // ============================================================================
  // MINIJUEGO 2: LA PALABRA DEL DÍA (WORDLE DE ACTUALIDAD CON Ñ)
  // ============================================================================
  function mountWordleGame(host) {
    const wInfo = data.wordOfTheDay || {
      word: 'ESCUDO',
      hint: 'Protección digital contra estafas',
      category: 'Ciberseguridad',
      story: 'La verificación preventiva detiene la mayoría de los intentos de phishing.',
    };
    const target = String(wInfo.word || 'ESCUDO').toUpperCase();
    const wordLen = target.length;
    const maxRows = 6;

    const guesses = []; // [{ word, states }]
    let current = '';
    let status = 'playing'; // playing | won | lost
    let revealedHintText = '';
    const keyStates = {}; // letter -> correct | present | absent

    function priorityRank(s) {
      return s === 'correct' ? 3 : s === 'present' ? 2 : s === 'absent' ? 1 : 0;
    }

    function submitRow() {
      if (status !== 'playing') return;
      if (current.length < wordLen) {
        triggerHaptic('warning');
        ctx.showToast(`Escribí ${wordLen} letras`, '🔤');
        return;
      }
      const states = evaluateWordleGuess(current, target);
      guesses.push({ word: current, states });
      for (let i = 0; i < wordLen; i += 1) {
        const ch = current[i];
        if (priorityRank(states[i]) > priorityRank(keyStates[ch])) {
          keyStates[ch] = states[i];
        }
      }

      if (current === target) {
        status = 'won';
        soundEngine.play('finish');
        triggerHaptic('success');
        launchConfetti({ particleCount: 55 });
      } else if (guesses.length >= maxRows) {
        status = 'lost';
        soundEngine.play('wrong');
        triggerHaptic('error');
      } else {
        soundEngine.play('click');
      }
      current = '';
      renderWordle();
    }

    function handleKey(k) {
      if (status !== 'playing') return;
      if (k === '⌫' || k === 'BACKSPACE') {
        current = current.slice(0, -1);
        renderWordle();
      } else if (k === '✓' || k === 'ENTER') {
        submitRow();
      } else if (/^[A-ZÑ]$/.test(k) && current.length < wordLen) {
        soundEngine.play('click');
        current += k;
        renderWordle();
      }
    }

    keydownHandler = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const k = e.key.toUpperCase();
      if (k === 'ENTER' || k === 'BACKSPACE' || /^[A-ZÑ]$/.test(k)) {
        e.preventDefault();
        handleKey(k);
      }
    };
    window.addEventListener('keydown', keydownHandler);

    function renderWordle() {
      const p = ctx.state.profile || {};
      const rowsHtml = Array.from({ length: maxRows })
        .map((_, rIdx) => {
          const past = guesses[rIdx];
          const isCurrent = rIdx === guesses.length && status === 'playing';
          const cells = Array.from({ length: wordLen })
            .map((__, cIdx) => {
              const ch = past ? past.word[cIdx] : isCurrent ? current[cIdx] || '' : '';
              const st = past ? past.states[cIdx] : '';
              const cls =
                st === 'correct'
                  ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                  : st === 'present'
                    ? 'bg-amber-400 border-amber-300 text-slate-950'
                    : st === 'absent'
                      ? 'bg-slate-800 border-slate-700 text-slate-400'
                      : ch
                        ? 'bg-tg-card border-teal-400/70 text-white'
                        : 'bg-tg-bg/80 border-white/10 text-slate-500';
              return `<div class="h-10 rounded-lg border font-display font-black text-base flex items-center justify-center ${cls}">${escapeHTML(ch)}</div>`;
            })
            .join('');
          return `<div class="grid gap-1.5" style="grid-template-columns: repeat(${wordLen}, minmax(0, 1fr))">${cells}</div>`;
        })
        .join('');

      host.innerHTML = `
        <div class="glass-card rounded-2xl p-3.5 space-y-3 border border-teal-400/25">
          <div class="flex items-center justify-between gap-2">
            <div class="min-w-0">
              <h3 class="font-display text-sm font-extrabold text-white">🔤 La Palabra del Día</h3>
              <p class="text-[11px] text-teal-200/80 truncate">${escapeHTML(wInfo.category)} · ${wordLen} letras</p>
            </div>
            ${
              status === 'playing'
                ? `<button id="wordle-hint-btn" type="button"
                    class="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-[10px] font-extrabold text-amber-200 shrink-0 active:scale-95 transition">
                    ${p.isPro ? '💡 Pista PRO' : '🎬 Pista letra'}
                  </button>`
                : ''
            }
          </div>

          <p class="text-[11px] text-slate-300 bg-tg-bg/70 rounded-xl px-3 py-2 border border-white/6">
            💡 <strong>Tema:</strong> ${escapeHTML(wInfo.hint)}
            ${revealedHintText ? `<br/><span class="text-amber-300 font-bold">${escapeHTML(revealedHintText)}</span>` : ''}
          </p>

          <!-- Cuadrícula 6 intentos -->
          <div class="space-y-1.5 max-w-[310px] mx-auto">${rowsHtml}</div>

          ${
            status !== 'playing'
              ? `
            <div class="rounded-xl border p-3 space-y-2.5 ${status === 'won' ? 'bg-emerald-500/12 border-emerald-400/45' : 'bg-rose-500/12 border-rose-400/40'}">
              <p class="font-display text-sm font-extrabold text-white text-center">
                ${status === 'won' ? `🎉 ¡Descubriste "${target}" en ${guesses.length}/6!` : `La palabra de hoy era "${target}"`}
              </p>
              <div class="rounded-lg bg-tg-bg/75 p-2.5 border border-white/8">
                <p class="text-[10px] font-extrabold uppercase text-teal-300 mb-0.5">📖 Historia detrás de la palabra</p>
                <p class="text-xs text-slate-200 leading-snug">${escapeHTML(wInfo.story)}</p>
              </div>
              <p id="wordle-reward-msg" class="text-[11px] text-center text-amber-300 font-bold"></p>
              <button id="wordle-double-btn" type="button"
                class="hidden w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500/25 to-teal-500/25 border border-emerald-400/45 text-emerald-200 font-display font-extrabold text-xs">
              </button>
              <button id="wordle-share-btn" type="button"
                class="btn-hero-bunker w-full py-2.5 rounded-xl text-xs font-extrabold text-white">
                📣 Compartir resultado sin spoilers
              </button>
            </div>
          `
              : `
            <!-- Teclado táctil español con Ñ -->
            <div class="space-y-1 pt-1">
              ${KEYBOARD_ROWS.map(
                (row) => `
                <div class="flex justify-center gap-1">
                  ${row
                    .map((k) => {
                      const st = keyStates[k];
                      const cls =
                        st === 'correct'
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : st === 'present'
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : st === 'absent'
                              ? 'bg-slate-800/80 text-slate-500 border-white/5'
                              : k === '✓'
                                ? 'bg-teal-500/30 text-teal-100 border-teal-400/45 px-2.5'
                                : k === '⌫'
                                  ? 'bg-rose-500/20 text-rose-200 border-rose-400/35 px-2.5'
                                  : 'bg-slate-800 text-white border-white/10';
                      return `<button type="button" data-wkey="${k}" class="wkey-btn flex-1 min-w-[26px] max-w-[42px] h-9 rounded-lg border text-xs font-extrabold active:scale-90 transition ${cls}">${k}</button>`;
                    })
                    .join('')}
                </div>
              `
              ).join('')}
            </div>
          `
          }
        </div>
      `;

      host.querySelectorAll('.wkey-btn').forEach((btn) => {
        btn.addEventListener('click', () => handleKey(btn.dataset.wkey));
      });

      host.querySelector('#wordle-hint-btn')?.addEventListener('click', async (e) => {
        soundEngine.play('click');
        const btn = e.currentTarget;
        const revealOne = () => {
          const solvedPos = new Set();
          guesses.forEach((g) => g.states.forEach((s, i) => { if (s === 'correct') solvedPos.add(i); }));
          const hiddenPos = Array.from({ length: wordLen }, (_, i) => i).filter((i) => !solvedPos.has(i));
          const pick = hiddenPos.length ? hiddenPos[Math.floor(Math.random() * hiddenPos.length)] : 0;
          revealedHintText = `🔑 Pista: la letra #${pick + 1} es "${target[pick]}"`;
          renderWordle();
        };

        if (p.isPro) {
          revealOne();
          return;
        }
        btn.disabled = true;
        try {
          await ctx.watchRewardedAd('revive');
          revealOne();
        } catch (err) {
          btn.disabled = false;
          ctx.showToast(err?.message || 'Anuncio cancelado', '⚠️');
        }
      });

      if (status !== 'playing') {
        const finalScore = status === 'won' ? Math.max(600, (7 - guesses.length) * 450) : 150;
        api
          .submitBunkerScore({
            minigame: 'wordle',
            score: finalScore,
            detail: status === 'won' ? `Resuelta en ${guesses.length}/6` : 'Intento completado',
            playerName: ctx.getPlayerName(),
            chatInstance: ctx.state.tgCtx?.chatInstance,
          })
          .then((res) => {
            if (res.profile) ctx.updateProfile(res.profile);
            const m = host.querySelector('#wordle-reward-msg');
            if (m) m.textContent = res.coinsAward > 0 ? `+${res.coinsAward} ⚡ F3nix Coins ganados` : 'Palabra del día registrada ✓';
            if (status === 'won') {
              attachDoubleRewardButton(host.querySelector('#wordle-double-btn'), ctx, {
                baseCoins: Math.max(35, res.coinsAward || 40),
              });
            }
          })
          .catch(() => {});

        host.querySelector('#wordle-share-btn')?.addEventListener('click', async () => {
          const grid = guesses
            .map((g) => g.states.map((s) => (s === 'correct' ? '🟩' : s === 'present' ? '🟨' : '⬛')).join(''))
            .join('\n');
          const shareUrl = buildAppShareUrl({
            startParam: 'bunker_arena',
            botUsername: ctx.state.config.botUsername,
            appShortName: ctx.state.config.appShortName,
            fallbackQuery: { app: 'bunker', tab: 'arena' },
          });
          const text = `🔤 La Palabra del Día · Búnker IA (${status === 'won' ? `${guesses.length}/6` : 'X/6'})\n${grid}\n¿La sacás sin spoilers? 👇`;
          await copyToClipboard(`${text}\n${shareUrl}`);
          shareViaTelegram({ shareUrl, text });
        });
      }
    }

    renderWordle();
  }

  // ============================================================================
  // MINIJUEGO 3: ¿QUÉ PASÓ PRIMERO? (LÍNEA DE TIEMPO SEMANAL)
  // ============================================================================
  function mountTimelineGame(host) {
    const sourceItems = Array.isArray(data.timeline) && data.timeline.length >= 4
      ? data.timeline.slice(0, 4)
      : [
          { id: 0, label: 'Lanzamiento de nuevos modelos IA locales en celulares', dateLabel: 'Hace 5 días', order: 0 },
          { id: 1, label: 'Alerta masiva por falsos SMS de aduana', dateLabel: 'Hace 3 días', order: 1 },
          { id: 2, label: 'Expansión del QR interoperable en billeteras', dateLabel: 'Anteayer', order: 2 },
          { id: 3, label: 'Pruebas de mensajería satelital directa al celular', dateLabel: 'Ayer', order: 3 },
        ];

    // Mezclar garantizando que no empiece ya resuelto
    let cards = [sourceItems[2], sourceItems[0], sourceItems[3], sourceItems[1]];
    let timeLeft = 45;
    let submitted = false;

    function startTimer() {
      clearActiveResources();
      activeTimer = setInterval(() => {
        if (submitted) return;
        timeLeft -= 1;
        const el = host.querySelector('#tl-timer');
        if (el) el.textContent = `⏱ ${Math.max(0, timeLeft)}s`;
        if (timeLeft <= 0) {
          submitted = true;
          clearActiveResources();
          renderTimeline();
        }
      }, 1000);
    }

    function renderTimeline() {
      let correctCount = 0;
      if (submitted) {
        cards.forEach((c, i) => {
          if (c.order === i) correctCount += 1;
        });
      }

      host.innerHTML = `
        <div class="glass-card rounded-2xl p-3.5 space-y-3 border border-cyan-400/25">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="font-display text-sm font-extrabold text-white">⏳ ¿Qué Pasó Primero?</h3>
              <p class="text-[11px] text-slate-400">Ordená del más antiguo (#1) al más reciente (#4)</p>
            </div>
            <span id="tl-timer" class="text-xs font-black text-cyan-200 tabular-nums px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-400/35 shrink-0">
              ${submitted ? `${correctCount}/4` : `⏱ ${timeLeft}s`}
            </span>
          </div>

          <div class="space-y-2">
            ${cards
              .map((c, i) => {
                const isRight = submitted && c.order === i;
                const borderCls = submitted
                  ? isRight
                    ? 'border-emerald-400/60 bg-emerald-500/12'
                    : 'border-rose-400/50 bg-rose-500/12'
                  : 'border-white/10 bg-tg-bg/75';
                return `
                <div class="rounded-xl border p-2.5 flex items-center justify-between gap-2.5 ${borderCls}">
                  <div class="flex items-start gap-2.5 min-w-0">
                    <span class="w-6 h-6 rounded-lg bg-white/10 text-[11px] font-black text-white flex items-center justify-center shrink-0 mt-0.5">
                      ${i + 1}
                    </span>
                    <div class="min-w-0">
                      <p class="text-xs font-bold text-white leading-snug">${escapeHTML(c.label)}</p>
                      ${
                        submitted
                          ? `<p class="text-[10px] font-extrabold mt-0.5 ${isRight ? 'text-emerald-300' : 'text-rose-200'}">
                              📅 ${escapeHTML(c.dateLabel)} · Posición real: #${c.order + 1}
                            </p>`
                          : `<p class="text-[10px] text-slate-500 mt-0.5">${i === 0 ? 'Más antiguo' : i === 3 ? 'Más reciente' : 'Intermedio'}</p>`
                      }
                    </div>
                  </div>
                  ${
                    !submitted
                      ? `
                    <div class="flex flex-col gap-1 shrink-0">
                      <button type="button" data-tl-move="${i}:-1" ${i === 0 ? 'disabled' : ''}
                        class="w-7 h-6 rounded-md bg-white/10 hover:bg-white/20 text-xs font-black text-white disabled:opacity-25">↑</button>
                      <button type="button" data-tl-move="${i}:1" ${i === cards.length - 1 ? 'disabled' : ''}
                        class="w-7 h-6 rounded-md bg-white/10 hover:bg-white/20 text-xs font-black text-white disabled:opacity-25">↓</button>
                    </div>
                  `
                      : `<span class="text-base shrink-0">${isRight ? '✅' : '❌'}</span>`
                  }
                </div>
              `;
              })
              .join('')}
          </div>

          ${
            !submitted
              ? `
            <button id="tl-confirm-btn" type="button"
              class="btn-hero-bunker w-full py-3 rounded-xl text-white font-display font-extrabold text-xs active:scale-95 transition">
              ✓ Confirmar línea de tiempo
            </button>
          `
              : `
            <div class="space-y-2 pt-1">
              <p id="tl-reward-msg" class="text-xs font-extrabold text-center text-teal-200"></p>
              <button id="tl-double-btn" type="button"
                class="hidden w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500/25 to-teal-500/25 border border-emerald-400/45 text-emerald-200 font-display font-extrabold text-xs">
              </button>
              <button id="tl-replay-btn" type="button" class="w-full py-2 rounded-xl glass-subtle text-xs font-bold text-slate-200">
                🔄 Reintentar
              </button>
            </div>
          `
          }
        </div>
      `;

      host.querySelectorAll('[data-tl-move]').forEach((btn) => {
        btn.addEventListener('click', () => {
          soundEngine.play('click');
          triggerHaptic('selection');
          const [idxStr, deltaStr] = btn.dataset.tlMove.split(':');
          const from = Number(idxStr);
          const to = from + Number(deltaStr);
          if (to < 0 || to >= cards.length) return;
          const tmp = cards[from];
          cards[from] = cards[to];
          cards[to] = tmp;
          renderTimeline();
        });
      });

      host.querySelector('#tl-confirm-btn')?.addEventListener('click', () => {
        submitted = true;
        clearActiveResources();
        let hitsNow = 0;
        cards.forEach((c, i) => {
          if (c.order === i) hitsNow += 1;
        });
        soundEngine.play(hitsNow >= 3 ? 'finish' : 'tick');
        if (hitsNow === 4) launchConfetti({ particleCount: 50 });
        renderTimeline();

        const tlScore = hitsNow * 350 + timeLeft * 15 + (hitsNow === 4 ? 400 : 0);
        api
          .submitBunkerScore({
            minigame: 'timeline',
            score: tlScore,
            detail: `${hitsNow}/4 en orden`,
            playerName: ctx.getPlayerName(),
            chatInstance: ctx.state.tgCtx?.chatInstance,
          })
          .then((res) => {
            if (res.profile) ctx.updateProfile(res.profile);
            const msg = host.querySelector('#tl-reward-msg');
            if (msg) {
              msg.textContent =
                res.coinsAward > 0
                  ? `${formatNum(tlScore)} pts · +${res.coinsAward} ⚡ Coins acreditados`
                  : `${formatNum(tlScore)} pts · ¡Línea registrada hoy!`;
            }
            if (hitsNow >= 2) {
              attachDoubleRewardButton(host.querySelector('#tl-double-btn'), ctx, {
                baseCoins: Math.max(30, res.coinsAward || 35),
              });
            }
          })
          .catch(() => {});
      });

      host.querySelector('#tl-replay-btn')?.addEventListener('click', () => {
        cards = [sourceItems[1], sourceItems[3], sourceItems[0], sourceItems[2]];
        timeLeft = 45;
        submitted = false;
        renderTimeline();
        startTimer();
      });
    }

    renderTimeline();
    startTimer();
  }

  render();

  return () => {
    clearActiveResources();
  };
}
