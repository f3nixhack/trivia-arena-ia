/**
 * Motor de Noticias Reales de F3nix Hub ($0):
 * - Lee feeds RSS públicos de Google News en español (Deportes, Tecnología, Entretenimiento, Ciencia/Economía)
 * - Filtra estrictamente noticias trágicas o sensibles
 * - Genera con Gemini IA las ediciones cacheadas para:
 *   1) "¿Real o Chamuyo?" (10 tarjetas: 5 reales + 5 chamuyo)
 *   2) "Al Mando por 5 Minutos" (6 cartas semanales estilo Reigns)
 *   3) "Edición Ayer" (7 preguntas rápidas con sección)
 */
import { callGeminiJson } from '../gemini.js';

const RSS_FEEDS = [
  { section: 'Deportes', url: 'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=es-419&gl=AR&ceid=AR:es-419' },
  { section: 'Tech', url: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=es-419&gl=AR&ceid=AR:es-419' },
  { section: 'Cultura', url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=es-419&gl=AR&ceid=AR:es-419' },
  { section: 'Ciencia', url: 'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=es-419&gl=AR&ceid=AR:es-419' },
];

const TRAGEDY_FILTER =
  /(asesin|homicid|femicid|crimen|muert|falleci|mat[oó]|tiroteo|balacera|guerra|bombarde|atentad|suicid|abuso|violaci|tragedia|choque\s+fatal|cad[aá]ver|secuestr|narcot|terroris|masacre)/i;

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchOneFeed(feed) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), 3200);
  try {
    const res = await fetch(feed.url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'F3nixHubNewsBot/1.0' },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = [];
    const re = /<item>([\s\S]*?)<\/item>/gi;
    let m;
    while ((m = re.exec(xml)) !== null && items.length < 8) {
      const block = m[1];
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
      if (!titleMatch) continue;
      let rawTitle = decodeXmlEntities(titleMatch[1]);
      // Separar "Titular - Medio"
      const parts = rawTitle.split(' - ');
      const source = parts.length > 1 ? parts.pop().trim() : 'Prensa';
      const headline = parts.join(' - ').trim();
      if (headline.length < 22 || headline.length > 170) continue;
      if (TRAGEDY_FILTER.test(headline)) continue;
      items.push({ section: feed.section, headline, source: source.slice(0, 32) });
    }
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(tid);
  }
}

export async function fetchSafeRecentHeadlines() {
  const results = await Promise.all(RSS_FEEDS.map(fetchOneFeed));
  const merged = [];
  const seen = new Set();
  for (const list of results) {
    for (const item of list) {
      const key = item.headline.toLowerCase().slice(0, 45);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }
  return merged.slice(0, 20);
}

export function getIsoWeekKey() {
  const d = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc - yearStart) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function shuffleDeterministic(arr, seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    h = (Math.imul(h ^ (h >>> 15), 1 | h) + 0x6d2b79f5) >>> 0;
    const j = h % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ============================================================================
// 1. "¿REAL O CHAMUYO?" — 5 noticias reales + 5 inventadas creíbles
// ============================================================================
export async function generateChamuyoEdition({ dateKey, env }) {
  const headlines = await fetchSafeRecentHeadlines();

  try {
    const contextText = headlines.length
      ? headlines.map((h, i) => `${i + 1}. [${h.section}] ${h.headline} (${h.source})`).join('\n')
      : 'Usa eventos recientes verídicos y populares de deportes, tecnología, cine, música y ciencia.';

    const ai = await callGeminiJson({
      env,
      temperature: 0.8,
      systemInstruction: `Eres el editor ingenioso de "¿Real o Chamuyo?", un juego diario en español rioplatense/latino sobre noticias actuales.
Reglas obligatorias:
1. PROHIBIDO incluir noticias trágicas (crímenes, guerras, fallecimientos, catástrofes). Solo Deportes, Tecnología, Cultura/Cine, Ciencia, Economía cotidiana o curiosidades.
2. Genera exactamente 10 tarjetas:
   - 5 tarjetas con isReal: true basadas en las noticias REALES entregadas (redactadas como titular periodístico llamativo pero fiel a la realidad, máx 115 caracteres).
   - 5 tarjetas con isReal: false (CHAMUYO): inventa titulares falsos pero MUY creíbles y entretenidos inspirados en temas actuales, con estilo periodístico convincente (máx 115 caracteres).
3. Mezcla el orden para que no estén agrupados.
4. 'section' debe ser uno de: "Deportes", "Tech", "Cultura", "Ciencia", "Insólito".
5. 'sourceLabel' es el medio (real para las reales, o un nombre plausible/estilo diario para las falsas).
6. 'explanation' explica en 1 frase corta (máx 110 caracteres) por qué es real o cuál es la trampa del chamuyo.`,
      userPrompt: `Fecha de la edición: ${dateKey}.
Titulares reales recientes disponibles:
${contextText}

Devuelve las 10 tarjetas mezcladas (5 reales + 5 chamuyo).`,
      responseSchema: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            headline: { type: 'STRING' },
            section: { type: 'STRING' },
            sourceLabel: { type: 'STRING' },
            isReal: { type: 'BOOLEAN' },
            explanation: { type: 'STRING' },
          },
          required: ['headline', 'section', 'sourceLabel', 'isReal', 'explanation'],
        },
      },
    });

    if (Array.isArray(ai) && ai.length >= 8) {
      const cards = shuffleDeterministic(
        ai.slice(0, 10).map((c, idx) => ({
          id: idx,
          headline: String(c.headline || '').trim().slice(0, 140),
          section: String(c.section || 'Cultura').trim().slice(0, 20),
          sourceLabel: String(c.sourceLabel || 'Redacción F3nix').trim().slice(0, 32),
          isReal: Boolean(c.isReal),
          explanation: String(c.explanation || '').trim().slice(0, 140),
        })),
        dateKey
      ).map((c, idx) => ({ ...c, id: idx }));

      return {
        source: headlines.length ? 'rss+ai' : 'ai',
        title: `Edición ${dateKey}`,
        cards,
      };
    }
  } catch (err) {
    console.error('[Chamuyo Generator Error]', err);
  }

  return {
    source: 'demo',
    title: `Edición ${dateKey}`,
    cards: FALLBACK_CHAMUYO_CARDS,
  };
}

// ============================================================================
// 2. "AL MANDO POR 5 MINUTOS" — Crisis semanal estilo Reigns (6 cartas)
// ============================================================================
export async function generateMandoEdition({ weekKey, env }) {
  const headlines = await fetchSafeRecentHeadlines();

  try {
    const contextText = headlines.length
      ? headlines.slice(0, 10).map((h, i) => `${i + 1}. [${h.section}] ${h.headline}`).join('\n')
      : 'Temas actuales de tecnología, IA, economía cotidiana, transporte urbano y grandes torneos deportivos.';

    const ai = await callGeminiJson({
      env,
      temperature: 0.82,
      systemInstruction: `Eres el guionista satírico de "Al Mando por 5 Minutos", un simulador de crisis estilo Reigns para grupos de Telegram en español.
Reglas obligatorias:
1. Inspírate en UNA tendencia real, ligera y comentada de las noticias recientes (tecnología/IA, inflación/precios cotidianos, transporte, organización de un mega torneo deportivo o redes sociales). Prohibido tragedias, violencia o partidos políticos reales con nombre propio.
2. Arma una historia interactiva de exactamente 6 cartas conectadas donde el jugador es el/la Jefe de Crisis.
3. Cada carta tiene 2 decisiones (leftLabel y rightLabel, máx 26 caracteres cada una) que afectan 4 indicadores (econ, mood, tech, pop) con enteros entre -22 y +22 (cada opción debe subir al menos uno y bajar al menos otro para crear tensión real!).
4. 'scene' solo puede ser: "tech", "economy", "crowd", "sports", "media" o "energy".
5. 'leftResult' y 'rightResult' son titulares cortitos graciosos (máx 85 caracteres) sobre la consecuencia inmediata.`,
      userPrompt: `Semana: ${weekKey}.
Noticias actuales para inspirar la crisis de esta semana:
${contextText}`,
      responseSchema: {
        type: 'OBJECT',
        properties: {
          themeTitle: { type: 'STRING' },
          introSummary: { type: 'STRING' },
          newsReference: { type: 'STRING' },
          cards: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                speaker: { type: 'STRING' },
                role: { type: 'STRING' },
                scene: { type: 'STRING' },
                dilemma: { type: 'STRING' },
                leftLabel: { type: 'STRING' },
                rightLabel: { type: 'STRING' },
                leftEffects: {
                  type: 'OBJECT',
                  properties: {
                    econ: { type: 'INTEGER' },
                    mood: { type: 'INTEGER' },
                    tech: { type: 'INTEGER' },
                    pop: { type: 'INTEGER' },
                  },
                  required: ['econ', 'mood', 'tech', 'pop'],
                },
                rightEffects: {
                  type: 'OBJECT',
                  properties: {
                    econ: { type: 'INTEGER' },
                    mood: { type: 'INTEGER' },
                    tech: { type: 'INTEGER' },
                    pop: { type: 'INTEGER' },
                  },
                  required: ['econ', 'mood', 'tech', 'pop'],
                },
                leftResult: { type: 'STRING' },
                rightResult: { type: 'STRING' },
              },
              required: [
                'speaker', 'role', 'scene', 'dilemma', 'leftLabel', 'rightLabel',
                'leftEffects', 'rightEffects', 'leftResult', 'rightResult',
              ],
            },
          },
        },
        required: ['themeTitle', 'introSummary', 'newsReference', 'cards'],
      },
    });

    if (ai && Array.isArray(ai.cards) && ai.cards.length >= 6) {
      const clampEff = (obj = {}) => ({
        econ: Math.max(-24, Math.min(24, Math.round(Number(obj.econ || 0)))),
        mood: Math.max(-24, Math.min(24, Math.round(Number(obj.mood || 0)))),
        tech: Math.max(-24, Math.min(24, Math.round(Number(obj.tech || 0)))),
        pop: Math.max(-24, Math.min(24, Math.round(Number(obj.pop || 0)))),
      });
      const validScenes = ['tech', 'economy', 'crowd', 'sports', 'media', 'energy'];
      return {
        source: headlines.length ? 'rss+ai' : 'ai',
        weekKey,
        themeTitle: String(ai.themeTitle || 'Crisis de la Semana').slice(0, 75),
        introSummary: String(ai.introSummary || 'Equilibrá los 4 indicadores durante 6 decisiones clave.').slice(0, 170),
        newsReference: String(ai.newsReference || 'Actualidad semanal').slice(0, 80),
        cards: ai.cards.slice(0, 6).map((c, idx) => ({
          id: idx,
          speaker: String(c.speaker || 'Asesor').slice(0, 32),
          role: String(c.role || 'Gabinete').slice(0, 36),
          scene: validScenes.includes(c.scene) ? c.scene : 'media',
          dilemma: String(c.dilemma || '').slice(0, 190),
          leftLabel: String(c.leftLabel || 'Rechazar').slice(0, 30),
          rightLabel: String(c.rightLabel || 'Aprobar').slice(0, 30),
          leftEffects: clampEff(c.leftEffects),
          rightEffects: clampEff(c.rightEffects),
          leftResult: String(c.leftResult || 'Decisión tomada.').slice(0, 100),
          rightResult: String(c.rightResult || 'Decisión tomada.').slice(0, 100),
        })),
      };
    }
  } catch (err) {
    console.error('[Mando Generator Error]', err);
  }

  return {
    source: 'demo',
    weekKey,
    ...FALLBACK_MANDO_EDITION,
  };
}

// ============================================================================
// 3. "EDICIÓN AYER" — 7 preguntas ultrarrápidas de actualidad con etiquetas
// ============================================================================
export async function generateEdicionAyerQuestions({ dateKey, env }) {
  const headlines = await fetchSafeRecentHeadlines();

  try {
    const contextText = headlines.length
      ? headlines.map((h, i) => `${i + 1}. [${h.section}] ${h.headline} (${h.source})`).join('\n')
      : 'Actualidad reciente de deportes, tecnología, cine, música y ciencia.';

    const ai = await callGeminiJson({
      env,
      temperature: 0.65,
      systemInstruction: `Eres el redactor de "Edición Ayer", un quiz ultrarrápido de 7 preguntas sobre noticias recientes para grupos de Telegram.
Reglas obligatorias:
1. PROHIBIDO noticias trágicas o de violencia. Solo Deportes, Tech, Cultura y Ciencia/Mundo.
2. Genera exactamente 7 preguntas de opción múltiple en español natural basadas en los titulares entregados.
3. Cada pregunta debe tener 'section' ("⚽ Deportes", "💻 Tech", "🎬 Cultura" o "🌍 Ciencia"), 4 opciones claras, 'correctIndex' (0..3) variado y 'fact' (dato breve máx 105 caracteres).`,
      userPrompt: `Fecha: ${dateKey}.
Titulares recientes:
${contextText}`,
      responseSchema: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            section: { type: 'STRING' },
            question: { type: 'STRING' },
            options: { type: 'ARRAY', items: { type: 'STRING' } },
            correctIndex: { type: 'INTEGER' },
            fact: { type: 'STRING' },
          },
          required: ['section', 'question', 'options', 'correctIndex', 'fact'],
        },
      },
    });

    if (Array.isArray(ai) && ai.length >= 7) {
      return {
        source: headlines.length ? 'rss+ai' : 'ai',
        questions: ai.slice(0, 7).map((item) => ({
          section: String(item.section || '🌍 Actualidad').slice(0, 24),
          question: String(item.question || '').slice(0, 170),
          options:
            Array.isArray(item.options) && item.options.length >= 4
              ? item.options.slice(0, 4).map((o) => String(o).slice(0, 85))
              : ['Opción A', 'Opción B', 'Opción C', 'Opción D'],
          correctIndex:
            Number.isInteger(item.correctIndex) && item.correctIndex >= 0 && item.correctIndex <= 3
              ? item.correctIndex
              : 0,
          fact: String(item.fact || '').slice(0, 130),
        })),
      };
    }
  } catch (err) {
    console.error('[Edicion Ayer Generator Error]', err);
  }

  return {
    source: 'demo',
    questions: FALLBACK_AYER_QUESTIONS,
  };
}

// ============================================================================
// BANCOS DE RESPALDO (si no hay GEMINI_API_KEY o falla RSS en local)
// ============================================================================
const FALLBACK_CHAMUYO_CARDS = [
  { id: 0, headline: 'Un pueblo japonés instaló una pantalla negra gigante para tapar la vista del Monte Fuji a turistas', section: 'Insólito', sourceLabel: 'Prensa Internacional', isReal: true, explanation: 'Real: Fujikawaguchiko puso una malla por la invasión de fotos sobre una tienda local.' },
  { id: 1, headline: 'La FIFA analiza implementar tarjetas azules que obligan a cambiar al arquero por 5 minutos', section: 'Deportes', sourceLabel: 'Diario Deportivo', isReal: false, explanation: '¡Chamuyo! Se debatió la tarjeta azul para expulsiones temporales, nunca cambiar al arquero.' },
  { id: 2, headline: 'Científicos lograron que un hongo controle un pequeño robot mediante impulsos eléctricos naturales', section: 'Ciencia', sourceLabel: 'Cornell Tech', isReal: true, explanation: 'Real: investigadores de Cornell conectaron micelio vivo a sensores biohíbridos.' },
  { id: 3, headline: 'WhatsApp cobrará un abono mensual a quienes envíen audios de más de 4 minutos de duración', section: 'Tech', sourceLabel: 'Tech Hoy', isReal: false, explanation: '¡Chamuyo! WhatsApp nunca anunció cobros por duración de notas de voz.' },
  { id: 4, headline: 'Subastaron por más de 6 millones de dólares una obra que consiste en una banana pegada con cinta', section: 'Cultura', sourceLabel: 'Sotheby\'s News', isReal: true, explanation: 'Real: "Comedian" de Maurizio Cattelan se vendió en 6,2 millones de dólares.' },
  { id: 5, headline: 'Un club europeo multará a sus futbolistas si miran TikTok durante los 90 minutos previos al partido', section: 'Deportes', sourceLabel: 'Crónica Sport', isReal: false, explanation: '¡Chamuyo! Existen reglas internas de descanso, pero ese titular fue inventado.' },
  { id: 6, headline: 'La NASA envió un video de un gato persiguiendo un láser desde 31 millones de kilómetros en el espacio', section: 'Ciencia', sourceLabel: 'NASA JPL', isReal: true, explanation: 'Real: el gato "Taters" protagonizó la primera transmisión láser de video ultra HD.' },
  { id: 7, headline: 'Estrenarán una versión de Titanic reeditada con IA donde Jack entra cómodo en la tabla flotante', section: 'Cultura', sourceLabel: 'Cine Pop', isReal: false, explanation: '¡Chamuyo! Puro mito de internet; James Cameron incluso hizo un test científico sobre la tabla.' },
  { id: 8, headline: 'Una empresa desarrolló teclados silenciosos con aroma a café recién molido en cada tecla', section: 'Tech', sourceLabel: 'Gadget Daily', isReal: false, explanation: '¡Chamuyo! Todavía nadie fabrica teclados perfumados a espresso.' },
  { id: 9, headline: 'En Islandia existe una app oficial para que los vecinos sepan si su cita es un primo lejano', section: 'Insólito', sourceLabel: 'Mundo Curioso', isReal: true, explanation: 'Real: Íslendingabók nació como base genealógica y muchos la usan con humor.' },
];

const FALLBACK_MANDO_EDITION = {
  themeTitle: 'Apagón Digital y Fiebre de IA',
  introSummary: 'Una actualización masiva de IA saturó las redes justo antes de la final del torneo. Aguantá 6 decisiones sin fundir ningún indicador.',
  newsReference: 'Tendencia semanal: Regulación IA y conectividad',
  cards: [
    {
      id: 0,
      speaker: 'Ing. Clara',
      role: 'Directora de Redes',
      scene: 'tech',
      dilemma: 'Los servidores de IA están consumiendo el 40% de la energía urbana. ¿Limitamos su uso en horario pico o subsidiamos electricidad?',
      leftLabel: 'Limitar IA de noche',
      rightLabel: 'Subsidiar energía',
      leftEffects: { econ: 10, mood: -8, tech: -15, pop: 5 },
      rightEffects: { econ: -16, mood: 8, tech: 14, pop: 8 },
      leftResult: 'Las startups protestan, pero la luz no se corta.',
      rightResult: 'La IA vuela a máxima velocidad y el presupuesto tiembla.',
    },
    {
      id: 1,
      speaker: 'Tito',
      role: 'Vocero de Usuarios',
      scene: 'crowd',
      dilemma: 'Los memes sobre la caída del Wi-Fi son tendencia mundial. ¿Salimos a pedir disculpas en vivo o regalamos 10 GB gratis a todos?',
      leftLabel: 'Disculpa seria',
      rightLabel: 'Regalar 10 GB',
      leftEffects: { econ: 8, mood: -10, tech: 0, pop: -12 },
      rightEffects: { econ: -14, mood: 16, tech: -8, pop: 15 },
      leftResult: 'La transparencia ahorra plata, pero llueven críticas.',
      rightResult: '¡Fiesta en las redes! Las antenas echan humo.',
    },
    {
      id: 2,
      speaker: 'Sofía',
      role: 'Liga Deportiva',
      scene: 'sports',
      dilemma: 'Proponen reemplazar al árbitro VAR por una IA experimental en la final del domingo. ¿La aprobamos para hacer historia?',
      leftLabel: 'Seguir con humanos',
      rightLabel: 'Estrenar VAR-IA',
      leftEffects: { econ: 5, mood: 8, tech: -12, pop: 4 },
      rightEffects: { econ: 12, mood: -10, tech: 18, pop: -6 },
      leftResult: 'Partido clásico sin sobresaltos tecnológicos.',
      rightResult: 'El VAR-IA cobró 4 offsides milimétricos en 10 minutos.',
    },
    {
      id: 3,
      speaker: 'Dr. Marcos',
      role: 'Ministro de Economía',
      scene: 'economy',
      dilemma: 'Las billeteras virtuales piden bajar impuestos a pagos digitales para frenar la suba de precios. ¿Aceptamos la rebaja?',
      leftLabel: 'Mantener impuesto',
      rightLabel: 'Bajar impuesto',
      leftEffects: { econ: 14, mood: -12, tech: -6, pop: -10 },
      rightEffects: { econ: -12, mood: 14, tech: 10, pop: 12 },
      leftResult: 'La caja aguanta firme, pero los comercios refunfuñan.',
      rightResult: 'Explotan los pagos con QR y sube tu imagen.',
    },
    {
      id: 4,
      speaker: 'Valen',
      role: 'Jefa de Prensa',
      scene: 'media',
      dilemma: 'Circula un video deepfake tuyo bailando cumbia. ¿Lo desmentimos con un comunicado serio o te sumás al chiste en TikTok?',
      leftLabel: 'Comunicado formal',
      rightLabel: 'Sumarme al meme',
      leftEffects: { econ: 0, mood: -8, tech: 8, pop: -10 },
      rightEffects: { econ: 4, mood: 16, tech: -6, pop: 16 },
      leftResult: 'Sobrio y serio, aunque nadie leyó el comunicado.',
      rightResult: '¡3 millones de vistas! Tu popularidad se dispara.',
    },
    {
      id: 5,
      speaker: 'Ing. Clara',
      role: 'Cierre de Mandato',
      scene: 'energy',
      dilemma: 'Última decisión: llegó una inversión gigante para instalar un centro de datos solar, pero requiere cortar calles céntricas un mes.',
      leftLabel: 'Postergar obra',
      rightLabel: 'Firmar hoy mismo',
      leftEffects: { econ: -10, mood: 10, tech: -12, pop: 8 },
      rightEffects: { econ: 16, mood: -14, tech: 18, pop: -8 },
      leftResult: 'Tránsito tranquilo, pero la inversión se mudó al país vecino.',
      rightResult: '¡Obra histórica firmada entre bocinazos del centro!',
    },
  ],
};

const FALLBACK_AYER_QUESTIONS = [
  { section: '💻 Tech', question: '¿Qué tecnología permite ejecutar modelos de IA directamente en un teléfono sin internet?', options: ['Edge AI / On-Device', 'Bluetooth 2.0', 'FTP Local', 'HTML Estático'], correctIndex: 0, fact: 'Los chips NPU modernos permiten correr modelos compactos directo en el dispositivo.' },
  { section: '⚽ Deportes', question: '¿Qué competición internacional reúne a los mejores clubes de Sudamérica cada año?', options: ['Copa Libertadores', 'Eurocopa', 'Copa Davis', 'Liga de Naciones'], correctIndex: 0, fact: 'La CONMEBOL Libertadores se disputa desde 1960.' },
  { section: '🎬 Cultura', question: '¿En qué ciudad se entregan anualmente los Premios Oscar del cine?', options: ['Nueva York', 'Los Ángeles', 'Londres', 'Cannes'], correctIndex: 1, fact: 'La ceremonia se celebra en el Dolby Theatre de Hollywood, Los Ángeles.' },
  { section: '🌍 Ciencia', question: '¿Qué telescopio espacial reemplazó como sucesor infrarrojo al histórico Hubble?', options: ['Kepler', 'James Webb', 'Voyager', 'Galileo'], correctIndex: 1, fact: 'El James Webb orbita a 1,5 millones de km de la Tierra.' },
  { section: '💻 Tech', question: '¿Qué significa la sigla "URL" que aparece en la barra de tu navegador?', options: ['Uniform Resource Locator', 'Universal Radio Link', 'User Remote Login', 'Unified Routing Layer'], correctIndex: 0, fact: 'Identifica la dirección única de cada recurso en la web.' },
  { section: '⚽ Deportes', question: '¿Cuántos jugadores por equipo inician un partido oficial de fútbol 11?', options: ['9', '10', '11', '12'], correctIndex: 2, fact: 'Son 10 jugadores de campo más el arquero.' },
  { section: '🎬 Cultura', question: '¿Cuál es el formato de video vertical corto popularizado por TikTok, Reels y Shorts?', options: ['4:3', '16:9', '9:16', '21:9'], correctIndex: 2, fact: 'La proporción 9:16 aprovecha el 100% de la pantalla vertical del celular.' },
];
