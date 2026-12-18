/**
 * Capa de persistencia dual de F3nix Hub:
 * - Producción ($0): Supabase Postgres vía REST API (0 dependencias, Cloudflare Workers)
 * - Desarrollo local sin Supabase: Store en memoria durante `npm run dev`
 */

const FREE_DAILY_CREATIONS = 3;
const FREE_DAILY_ESCUDO_SCANS = 3;
export const MAX_DAILY_ADS = 10;
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const LAB_IDEAS = [
  {
    id: 'oraculo',
    title: 'Oráculo 24h',
    category: 'Noticias · Predicciones',
    badge: '🔮 24 horas',
    description: '5 preguntas Sí/No sobre lo que va a pasar mañana en deportes, tech y cultura. Apostá F3nix Coins.',
  },
  {
    id: 'impostor',
    title: 'Impostor en el Grupo',
    category: 'Party Game',
    badge: '🕵️ 3–12 jugadores',
    description: 'Todos reciben la misma palabra secreta menos 1 impostor. Chamuyá y sobreviví la votación.',
  },
  {
    id: 'palabra',
    title: 'Palabra Secreta 1v1',
    category: 'Puzzle Diario',
    badge: '🔤 Racha',
    description: 'Una palabra diaria en español compartible sin spoilers + duelos directos contra amigos.',
  },
];

export const RUNNER_SKINS = {
  cyan: { id: 'cyan', name: 'Cian Neón', priceCoins: 0, proOnly: false, primary: '#22D3EE', glow: '#2AABEE' },
  magenta: { id: 'magenta', name: 'Synth Magenta', priceCoins: 150, proOnly: false, primary: '#F472B6', glow: '#EC4899' },
  matrix: { id: 'matrix', name: 'Esmeralda Cyber', priceCoins: 250, proOnly: false, primary: '#34D399', glow: '#10B981' },
  gold: { id: 'gold', name: 'Fénix Dorado', priceCoins: 450, proOnly: false, primary: '#FBBF24', glow: '#F59E0B' },
};

export const TURBO_CARS = {
  gt84: {
    id: 'gt84',
    name: 'GT Clásico 84',
    tag: 'Equilibrado',
    priceCoins: 0,
    proFree: true,
    body: '#EF4444',
    accent: '#FCA5A5',
    stripe: '#FFFFFF',
    style: 'gt',
    topSpeed: 320,
    handling: 1.0,
    nitroCharge: 1.0,
    fuelRate: 1.0,
  },
  f1_88: {
    id: 'f1_88',
    name: 'F1 Turbo 88',
    tag: 'Manejo Pro',
    priceCoins: 150,
    proFree: true,
    body: '#F8FAFC',
    accent: '#EF4444',
    stripe: '#DC2626',
    style: 'f1',
    topSpeed: 335,
    handling: 1.22,
    nitroCharge: 1.05,
    fuelRate: 0.98,
  },
  interceptor: {
    id: 'interceptor',
    name: 'Interceptor',
    tag: 'Balizas + Vel.',
    priceCoins: 250,
    proFree: true,
    body: '#1E293B',
    accent: '#F8FAFC',
    stripe: '#38BDF8',
    style: 'police',
    topSpeed: 345,
    handling: 1.08,
    nitroCharge: 1.1,
    fuelRate: 0.96,
  },
  cyber: {
    id: 'cyber',
    name: 'Cyber Drift',
    tag: '+25% Nitro',
    priceCoins: 350,
    proFree: true,
    body: '#D946EF',
    accent: '#22D3EE',
    stripe: '#67E8F9',
    style: 'gt',
    topSpeed: 342,
    handling: 1.16,
    nitroCharge: 1.28,
    fuelRate: 0.95,
  },
  gold_gt: {
    id: 'gold_gt',
    name: 'Dorado Apex',
    tag: '+15% Tanque',
    priceCoins: 500,
    proFree: true,
    body: '#F59E0B',
    accent: '#FEF08A',
    stripe: '#1E293B',
    style: 'gt',
    topSpeed: 352,
    handling: 1.14,
    nitroCharge: 1.18,
    fuelRate: 0.85,
  },
  fenix_pro: {
    id: 'fenix_pro',
    name: 'Hyper Fénix',
    tag: 'PRO · 365 km/h',
    priceCoins: 900,
    proFree: true,
    body: '#0EA5E9',
    accent: '#F97316',
    stripe: '#FDE047',
    style: 'hyper',
    topSpeed: 365,
    handling: 1.25,
    nitroCharge: 1.3,
    fuelRate: 0.82,
  },
};

export const APEX_CARS = {
  red90: {
    id: 'red90',
    name: 'Scuderia 90',
    tag: 'Clásico',
    priceCoins: 0,
    proFree: true,
    body: '#DC2626',
    wing: '#111827',
    accent: '#FACC15',
    topSpeed: 1.0,
    grip: 1.0,
    driftBoost: 1.0,
  },
  senna: {
    id: 'senna',
    name: 'MP4 Turbo',
    tag: '+Agilidad',
    priceCoins: 150,
    proFree: true,
    body: '#F8FAFC',
    wing: '#EF4444',
    accent: '#EF4444',
    topSpeed: 1.02,
    grip: 1.08,
    driftBoost: 1.05,
  },
  williams: {
    id: 'williams',
    name: 'Blue Aero 92',
    tag: '+Velocidad',
    priceCoins: 250,
    proFree: true,
    body: '#2563EB',
    wing: '#FACC15',
    accent: '#FFFFFF',
    topSpeed: 1.05,
    grip: 1.04,
    driftBoost: 1.06,
  },
  lotus: {
    id: 'lotus',
    name: 'Black Gold 86',
    tag: '+Drift Boost',
    priceCoins: 400,
    proFree: true,
    body: '#111827',
    wing: '#F59E0B',
    accent: '#FBBF24',
    topSpeed: 1.04,
    grip: 1.07,
    driftBoost: 1.14,
  },
  fenix_f1: {
    id: 'fenix_f1',
    name: 'F3nix Hyper GP',
    tag: 'PRO · Tope',
    priceCoins: 800,
    proFree: true,
    body: '#06B6D4',
    wing: '#F97316',
    accent: '#FDE047',
    topSpeed: 1.07,
    grip: 1.1,
    driftBoost: 1.18,
  },
};

export const PHOENIX_SHIPS = {
  mk88: {
    id: 'mk88',
    name: 'Phoenix 88',
    tag: 'Equilibrada',
    priceCoins: 0,
    proFree: true,
    hull: '#F8FAFC',
    wing: '#EF4444',
    glow: '#38BDF8',
    fireRate: 1.0,
    startDrones: 0,
    startBombs: 1,
    startShield: false,
    startWeapon: 'normal',
  },
  viper: {
    id: 'viper',
    name: 'Viper Cian',
    tag: '+20% Cadencia',
    priceCoins: 150,
    proFree: true,
    hull: '#22D3EE',
    wing: '#0284C7',
    glow: '#67E8F9',
    fireRate: 1.2,
    startDrones: 0,
    startBombs: 1,
    startShield: false,
    startWeapon: 'normal',
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'Valkyrie Gold',
    tag: '1 Dron inicial',
    priceCoins: 300,
    proFree: true,
    hull: '#FACC15',
    wing: '#1E293B',
    glow: '#FDE047',
    fireRate: 1.1,
    startDrones: 1,
    startBombs: 1,
    startShield: false,
    startWeapon: 'normal',
  },
  spectre: {
    id: 'spectre',
    name: 'Spectre Void',
    tag: 'Escudo + 2 PEM',
    priceCoins: 450,
    proFree: true,
    hull: '#C084FC',
    wing: '#6D28D9',
    glow: '#F472B6',
    fireRate: 1.14,
    startDrones: 0,
    startBombs: 2,
    startShield: true,
    startWeapon: 'normal',
  },
  solar_pro: {
    id: 'solar_pro',
    name: 'Solar Fénix',
    tag: 'PRO · Triple',
    priceCoins: 900,
    proFree: true,
    hull: '#F97316',
    wing: '#FACC15',
    glow: '#38BDF8',
    fireRate: 1.22,
    startDrones: 1,
    startBombs: 2,
    startShield: true,
    startWeapon: 'triple',
  },
};

export const MAZE_SKINS = {
  cyber: { id: 'cyber', name: 'Gold 82', tag: 'Clásico', priceCoins: 0, proFree: true, color: '#FACC15', glow: '#FDE047' },
  tron: { id: 'tron', name: 'Cian Tron', tag: 'Neón', priceCoins: 150, proFree: true, color: '#22D3EE', glow: '#67E8F9' },
  plasma: { id: 'plasma', name: 'Magenta', tag: 'Synth', priceCoins: 250, proFree: true, color: '#F472B6', glow: '#EC4899' },
  matrix: { id: 'matrix', name: 'Matrix', tag: 'Hacker', priceCoins: 400, proFree: true, color: '#34D399', glow: '#10B981' },
  phoenix_pro: { id: 'phoenix_pro', name: 'Fénix PRO', tag: 'PRO', priceCoins: 800, proFree: true, color: '#FB923C', glow: '#FDE047' },
};

export const BJJ_GIS = {
  classic_white: { id: 'classic_white', name: 'Gi Blanco', tag: 'Clásico', priceCoins: 0, proFree: true, primary: '#F8FAFC', trim: '#94A3B8' },
  comp_blue: { id: 'comp_blue', name: 'Gi Azul', tag: 'IBJJF', priceCoins: 150, proFree: true, primary: '#2563EB', trim: '#93C5FD' },
  ninja_black: { id: 'ninja_black', name: 'Gi Negro', tag: 'Samurai', priceCoins: 300, proFree: true, primary: '#18181B', trim: '#F43F5E' },
  nogi_crimson: { id: 'nogi_crimson', name: 'No-Gi Rojo', tag: 'Rashguard', priceCoins: 450, proFree: true, primary: '#DC2626', trim: '#FACC15' },
  fenix_pro_gi: { id: 'fenix_pro_gi', name: 'Fénix PRO', tag: 'PRO · Oro', priceCoins: 850, proFree: true, primary: '#F59E0B', trim: '#FEF08A' },
};

export const OUTRUN_CARS = {
  testa86: { id: 'testa86', name: 'Testa 86', tag: 'Clásico', priceCoins: 0, proFree: true, body: '#EF4444', trim: '#FACC15', glass: '#38BDF8', topSpeed: 330, handling: 1.0, nitroRate: 1.0 },
  miami_white: { id: 'miami_white', name: 'Miami 87', tag: '+12% Giro', priceCoins: 150, proFree: true, body: '#F8FAFC', trim: '#EC4899', glass: '#22D3EE', topSpeed: 342, handling: 1.14, nitroRate: 1.05 },
  cyber_cyan: { id: 'cyber_cyan', name: 'DeLorean 86', tag: '+25% Nitro', priceCoins: 300, proFree: true, body: '#94A3B8', trim: '#22D3EE', glass: '#0EA5E9', topSpeed: 350, handling: 1.1, nitroRate: 1.25 },
  night_purple: { id: 'night_purple', name: 'Diablo Synth', tag: '375 km/h', priceCoins: 450, proFree: true, body: '#9333EA', trim: '#F472B6', glass: '#FACC15', topSpeed: 375, handling: 1.15, nitroRate: 1.15 },
  fenix_outrun: { id: 'fenix_outrun', name: 'Fénix 86 PRO', tag: 'PRO · 390', priceCoins: 900, proFree: true, body: '#F97316', trim: '#FDE047', glass: '#38BDF8', topSpeed: 390, handling: 1.22, nitroRate: 1.3 },
};

export const FREEDOM_HEROES = {
  lion: {
    id: 'lion',
    name: 'El León de la Motosierra',
    shortName: 'El León',
    tag: 'Equilibrado',
    priceCoins: 0,
    proFree: true,
    primary: '#FACC15',
    accent: '#18181B',
    aura: '#F59E0B',
    hp: 100,
    speed: 1.0,
    fireRate: 1.0,
    meleeLabel: 'Motosierra Dorada',
    specialName: '¡AFUERA!',
    mountName: 'Tanque-León Dorado',
  },
  architect: {
    id: 'architect',
    name: 'El Arquitecto Azul',
    shortName: 'Arquitecto',
    tag: 'Dash · o 2 Ref',
    priceCoins: 250,
    proFree: true,
    referralsFree: 2,
    primary: '#38BDF8',
    accent: '#090D16',
    aura: '#22D3EE',
    hp: 95,
    speed: 1.18,
    fireRate: 1.12,
    meleeLabel: 'Cuchilla AES-256',
    specialName: 'PROTOCOLO PRIVADO',
    mountName: 'Planeador Azul',
  },
  magnate: {
    id: 'magnate',
    name: 'El Magnate X',
    shortName: 'Magnate X',
    tag: 'Jetpack + Plasma',
    priceCoins: 400,
    proFree: true,
    primary: '#A855F7',
    accent: '#0F172A',
    aura: '#E879F9',
    hp: 100,
    speed: 1.08,
    fireRate: 1.15,
    meleeLabel: 'Lanzallamas X',
    specialName: 'MISIÓN MARTE',
    mountName: 'Cyber-Camioneta Angular',
  },
  tycoon: {
    id: 'tycoon',
    name: 'El Tycoon Dorado',
    shortName: 'El Tycoon',
    tag: 'Tanque 135 HP',
    priceCoins: 600,
    proFree: true,
    primary: '#EF4444',
    accent: '#1E3A8A',
    aura: '#FBBF24',
    hp: 135,
    speed: 0.92,
    fireRate: 0.95,
    meleeLabel: 'Mazo Dorado',
    specialName: 'MEGA-TORRE',
    mountName: 'Limusina "La Bestia"',
  },
};

export const SNAKE_SKINS = {
  emerald_cyber: {
    id: 'emerald_cyber',
    name: 'Cobra Esmeralda',
    tag: 'Clásica',
    priceCoins: 0,
    proFree: true,
    head: '#34D399',
    bodyA: '#10B981',
    bodyB: '#059669',
    belly: '#A7F3D0',
    glow: '#34D399',
  },
  sapphire_tron: {
    id: 'sapphire_tron',
    name: 'Víbora Tron',
    tag: 'Neón 2.5D',
    priceCoins: 150,
    proFree: true,
    head: '#7DD3FC',
    bodyA: '#38BDF8',
    bodyB: '#0284C7',
    belly: '#E0F2FE',
    glow: '#22D3EE',
  },
  magma_viper: {
    id: 'magma_viper',
    name: 'Mamba Magma',
    tag: 'Brasa 3D',
    priceCoins: 300,
    proFree: true,
    head: '#FB923C',
    bodyA: '#EF4444',
    bodyB: '#991B1B',
    belly: '#FDE047',
    glow: '#F97316',
  },
  golden_3310: {
    id: 'golden_3310',
    name: 'Nokia 3310 Gold',
    tag: 'Retro Lujo',
    priceCoins: 450,
    proFree: true,
    head: '#FEF08A',
    bodyA: '#FACC15',
    bodyB: '#B45309',
    belly: '#FEF9C3',
    glow: '#FACC15',
  },
  fenix_prism: {
    id: 'fenix_prism',
    name: 'Dragón Fénix',
    tag: 'PRO · Prisma',
    priceCoins: 750,
    proFree: true,
    head: '#F472B6',
    bodyA: '#A855F7',
    bodyB: '#06B6D4',
    belly: '#FDE047',
    glow: '#E879F9',
  },
};

export const BLAST_SKINS = {
  crystal: { id: 'crystal', name: 'Cristal Neón', tag: 'Gratis', priceCoins: 0, proFree: true, accent: '#38BDF8', boardBg: '#0B1324' },
  obsidian: { id: 'obsidian', name: 'Obsidiana Oro', tag: '200 ⚡', priceCoins: 200, proFree: true, accent: '#FACC15', boardBg: '#161108' },
  jade: { id: 'jade', name: 'Jade Imperial', tag: '350 ⚡', priceCoins: 350, proFree: true, accent: '#34D399', boardBg: '#071B15' },
  solar_pro: { id: 'solar_pro', name: 'Forja Fénix PRO', tag: '600 ⚡ · PRO', priceCoins: 600, proFree: true, accent: '#F97316', boardBg: '#1E0B14' },
};

export const SURVIVOR_SKINS = {
  vanguard: { id: 'vanguard', name: 'Vanguardia 99', tag: 'Gratis', priceCoins: 0, proFree: true, color: '#38BDF8', hp: 100, speed: 1.0 },
  volt: { id: 'volt', name: 'Voltio Dash', tag: '200 ⚡ · +12% Vel', priceCoins: 200, proFree: true, color: '#FACC15', hp: 95, speed: 1.12 },
  pyro: { id: 'pyro', name: 'Pyro Titan', tag: '380 ⚡ · 130 HP', priceCoins: 380, proFree: true, color: '#F97316', hp: 130, speed: 0.96 },
  fenix_prime: { id: 'fenix_prime', name: 'Fénix Prime PRO', tag: '700 ⚡ · PRO', priceCoins: 700, proFree: true, color: '#E879F9', hp: 120, speed: 1.1 },
};

export const MERGE_SKINS = {
  cosmos: { id: 'cosmos', name: 'Planetas 2.5D', tag: 'Gratis', priceCoins: 0, proFree: true, accent: '#A855F7' },
  crystals: { id: 'crystals', name: 'Gemas Alquimia', tag: '200 ⚡', priceCoins: 200, proFree: true, accent: '#22D3EE' },
  crypto: { id: 'crypto', name: 'Monedas Cripto', tag: '350 ⚡', priceCoins: 350, proFree: true, accent: '#FACC15' },
  fenix_solar: { id: 'fenix_solar', name: 'Supernova PRO', tag: '650 ⚡ · PRO', priceCoins: 650, proFree: true, accent: '#F97316' },
};

export const EMPIRE_SKINS = {
  cyber_cafe: { id: 'cyber_cafe', name: 'Café & Parrilla', tag: 'Gratis', priceCoins: 0, proFree: true, accent: '#F59E0B' },
  neon_bistro: { id: 'neon_bistro', name: 'Bistró Tokio 86', tag: '220 ⚡', priceCoins: 220, proFree: true, accent: '#EC4899' },
  space_hub: { id: 'space_hub', name: 'Estación Orbital', tag: '400 ⚡', priceCoins: 400, proFree: true, accent: '#38BDF8' },
  gold_palace: { id: 'gold_palace', name: 'Imperio Fénix PRO', tag: '750 ⚡ · PRO', priceCoins: 750, proFree: true, accent: '#FACC15' },
};

export const CHECKIN_REWARDS = [
  { day: 1, coins: 30, label: '+30 ⚡' },
  { day: 2, coins: 50, label: '+50 ⚡' },
  { day: 3, coins: 80, label: '+80 ⚡' },
  { day: 4, coins: 110, label: '+110 ⚡' },
  { day: 5, coins: 150, label: '+150 ⚡' },
  { day: 6, coins: 200, label: '+200 ⚡' },
  { day: 7, coins: 300, powerups: 1, label: '+300 ⚡🎁' },
];

export function getTodayDateKey() {
  const now = new Date(Date.now() - 3 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

export function getYesterdayDateKey() {
  const now = new Date(Date.now() - 3 * 60 * 60 * 1000 - 86400 * 1000);
  return now.toISOString().slice(0, 10);
}

export function getWeekStartIso() {
  const now = new Date();
  const day = now.getUTCDay() || 7;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day + 1));
  return monday.toISOString();
}

export function generateRoomCode(length = 6) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

function isSupabaseConfigured(env) {
  return Boolean((env.SUPABASE_URL || '').trim() && (env.SUPABASE_SERVICE_ROLE_KEY || '').trim());
}

function getMemoryStore() {
  if (!globalThis.__TRIVIA_ARENA_MEM_STORE__) {
    globalThis.__TRIVIA_ARENA_MEM_STORE__ = {
      users: new Map(),
      rooms: new Map(),
      scores: [],
      topicCache: new Map(),
      payments: [],
      labVotes: [],
      escudoScans: [],
      quorumEvents: new Map(),
      quorumMembers: [],
      runnerRuns: [],
    };
  }
  const m = globalThis.__TRIVIA_ARENA_MEM_STORE__;
  if (!m.labVotes) m.labVotes = [];
  if (!m.escudoScans) m.escudoScans = [];
  if (!m.quorumEvents) m.quorumEvents = new Map();
  if (!m.quorumMembers) m.quorumMembers = [];
  if (!m.runnerRuns) m.runnerRuns = [];
  if (!m.newsEditions) m.newsEditions = new Map();
  if (!m.chamuyoPlays) m.chamuyoPlays = [];
  if (!m.mandoRuns) m.mandoRuns = [];
  if (!m.bunkerReports) m.bunkerReports = [];
  if (!m.bunkerScores) m.bunkerScores = [];
  if (!m.radioFavorites) m.radioFavorites = [];
  if (!m.turboRuns) m.turboRuns = [];
  if (!m.apexRuns) m.apexRuns = [];
  if (!m.arcadeScores) m.arcadeScores = [];
  return m;
}

async function sbFetch(env, path, { method = 'GET', body = null, prefer = null } = {}) {
  const baseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;

  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase ${method} ${path} -> ${res.status}: ${errText.slice(0, 240)}`);
  }

  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

function checkIsPro(user) {
  if (!user || !user.pro_until) return false;
  return new Date(user.pro_until).getTime() > Date.now();
}

export function formatPublicProfile(user) {
  const today = getTodayDateKey();
  const yesterday = getYesterdayDateKey();
  const isPro = checkIsPro(user);
  const dailyLimit = isPro ? 999 : (user.daily_creations_limit || FREE_DAILY_CREATIONS);
  const used = user.daily_creations_used || 0;
  const escudoLimit = isPro ? 999 : (user.escudo_scans_limit || FREE_DAILY_ESCUDO_SCANS);
  const escudoUsed = user.escudo_scans_used || 0;
  const missionToday = user.daily_mission_date === today;

  const claimedToday = user.checkin_last_date === today;
  const consecutive = claimedToday || user.checkin_last_date === yesterday;
  const currentCheckinDay = claimedToday
    ? Math.max(1, Math.min(7, Number(user.checkin_day || 1)))
    : consecutive
      ? Math.max(0, Math.min(7, Number(user.checkin_day || 0)))
      : 0;
  const nextCheckinDay = claimedToday ? currentCheckinDay : currentCheckinDay >= 7 ? 1 : currentCheckinDay + 1;

  const runnerSkin = user.runner_skin || 'cyan';
  const runnerUnlocked = Array.from(
    new Set(['cyan', runnerSkin, ...(Array.isArray(user.runner_unlocked) ? user.runner_unlocked : [])])
  );

  return {
    id: user.telegram_id,
    firstName: user.first_name,
    username: user.username || null,
    isPro,
    proUntil: user.pro_until || null,
    xp: user.xp || 0,
    level: 1 + Math.floor((user.xp || 0) / 500),
    coins: user.coins ?? 50,
    dailyStreak: user.daily_streak || 0,
    lastDailyDate: user.last_daily_date || null,
    dailyCreationsUsed: used,
    dailyCreationsLimit: dailyLimit,
    dailyCreationsRemaining: isPro ? 999 : Math.max(0, dailyLimit - used),
    escudoScansUsed: escudoUsed,
    escudoScansLimit: escudoLimit,
    escudoScansRemaining: isPro ? 999 : Math.max(0, escudoLimit - escudoUsed),
    adsWatchedToday: user.ads_watched_today || 0,
    maxDailyAds: MAX_DAILY_ADS,
    powerups: {
      fiftyFifty: user.powerup_5050 ?? 1,
      extraTime: user.powerup_time ?? 1,
      doublePoints: user.powerup_x2 ?? 1,
    },
    runnerSkin,
    runnerUnlocked,
    runnerBestDistance: user.runner_best_distance || 0,
    referrals: {
      count: Number(user.referral_count || 0),
      target: 5,
      proUnlocked: Boolean(user.referral_pro_claimed),
      referredBy: user.referred_by || null,
    },
    checkin: {
      claimedToday,
      currentDay: currentCheckinDay,
      nextDay: nextCheckinDay,
      lastDate: user.checkin_last_date || null,
      rewards: CHECKIN_REWARDS,
    },
    dailyMission: {
      date: today,
      triviaDone: missionToday ? Boolean(user.daily_mission_trivia) : false,
      runnerDone: missionToday ? Boolean(user.daily_mission_runner) : false,
      claimed: missionToday ? Boolean(user.daily_mission_claimed) : false,
      reward: 150,
    },
    community: {
      channelClaimed: Boolean(user.claimed_community_channel),
      groupClaimed: Boolean(user.claimed_community_group),
    },
    radioFavLimit: isPro ? 999 : (user.radio_fav_limit || 5),
    radioBonusClaimedToday: user.radio_bonus_date === today,
    turboCar: user.turbo_car || 'gt84',
    turboUnlocked: Array.isArray(user.turbo_unlocked) ? user.turbo_unlocked : ['gt84'],
    apexCar: user.apex_car || 'red90',
    apexUnlocked: Array.isArray(user.apex_unlocked) ? user.apex_unlocked : ['red90'],
    phoenixShip: user.phoenix_ship || 'mk88',
    phoenixUnlocked: Array.isArray(user.phoenix_unlocked) ? user.phoenix_unlocked : ['mk88'],
    mazeSkin: user.maze_skin || 'cyber',
    mazeUnlocked: Array.isArray(user.maze_unlocked) ? user.maze_unlocked : ['cyber'],
    bjjXp: user.bjj_xp || 0,
    bjjGi: user.bjj_gi || 'classic_white',
    bjjUnlocked: Array.isArray(user.bjj_unlocked) ? user.bjj_unlocked : ['classic_white'],
    outrunCar: user.outrun_car || 'testa86',
    outrunUnlocked: Array.isArray(user.outrun_unlocked) ? user.outrun_unlocked : ['testa86'],
    freedomHero: user.freedom_hero || 'lion',
    freedomUnlocked: (() => {
      const base = new Set(Array.isArray(user.freedom_unlocked) ? user.freedom_unlocked : ['lion']);
      if (Number(user.referral_count || 0) >= 2 || isPro) base.add('architect');
      if (isPro) {
        base.add('magnate');
        base.add('tycoon');
      }
      return [...base];
    })(),
    snakeSkin: user.snake_skin || 'emerald_cyber',
    snakeUnlocked: (() => {
      const base = new Set(Array.isArray(user.snake_unlocked) ? user.snake_unlocked : ['emerald_cyber']);
      if (isPro) Object.keys(SNAKE_SKINS).forEach((k) => base.add(k));
      return [...base];
    })(),
    blastSkin: user.blast_skin || 'crystal',
    blastUnlocked: (() => {
      const base = new Set(Array.isArray(user.blast_unlocked) ? user.blast_unlocked : ['crystal']);
      if (isPro) Object.keys(BLAST_SKINS).forEach((k) => base.add(k));
      return [...base];
    })(),
    survivorSkin: user.survivor_skin || 'vanguard',
    survivorUnlocked: (() => {
      const base = new Set(Array.isArray(user.survivor_unlocked) ? user.survivor_unlocked : ['vanguard']);
      if (isPro) Object.keys(SURVIVOR_SKINS).forEach((k) => base.add(k));
      return [...base];
    })(),
    mergeSkin: user.merge_skin || 'cosmos',
    mergeUnlocked: (() => {
      const base = new Set(Array.isArray(user.merge_unlocked) ? user.merge_unlocked : ['cosmos']);
      if (isPro) Object.keys(MERGE_SKINS).forEach((k) => base.add(k));
      return [...base];
    })(),
    empireSkin: user.empire_skin || 'cyber_cafe',
    empireUnlocked: (() => {
      const base = new Set(Array.isArray(user.empire_unlocked) ? user.empire_unlocked : ['cyber_cafe']);
      if (isPro) Object.keys(EMPIRE_SKINS).forEach((k) => base.add(k));
      return [...base];
    })(),
    empireState: user.empire_state && typeof user.empire_state === 'object' ? user.empire_state : {},
    titleBadge: user.title_badge || (isPro ? 'F3nix PRO' : null),
  };
}

export function createStore(env) {
  const useSupabase = isSupabaseConfigured(env);

  async function getOrCreateUser(tgUser) {
    const today = getTodayDateKey();

    if (!useSupabase) {
      const mem = getMemoryStore();
      let user = mem.users.get(tgUser.id);
      if (!user) {
        user = {
          telegram_id: tgUser.id,
          first_name: tgUser.firstName,
          username: tgUser.username,
          photo_url: tgUser.photoUrl,
          xp: 0,
          coins: 50,
          daily_streak: 0,
          last_daily_date: null,
          last_reset_date: today,
          daily_creations_used: 0,
          daily_creations_limit: FREE_DAILY_CREATIONS,
          escudo_scans_used: 0,
          escudo_scans_limit: FREE_DAILY_ESCUDO_SCANS,
          ads_watched_today: 0,
          powerup_5050: 2,
          powerup_time: 2,
          powerup_x2: 1,
          runner_skin: 'cyan',
          runner_unlocked: ['cyan'],
          runner_best_distance: 0,
          referred_by: null,
          referral_count: 0,
          referral_pro_claimed: false,
          checkin_day: 0,
          checkin_last_date: null,
          claimed_community_channel: false,
          claimed_community_group: false,
          daily_mission_date: today,
          daily_mission_trivia: false,
          daily_mission_runner: false,
          daily_mission_claimed: false,
          pro_until: null,
          title_badge: null,
          created_at: new Date().toISOString(),
        };
        mem.users.set(tgUser.id, user);
      } else {
        user.first_name = tgUser.firstName || user.first_name;
        user.username = tgUser.username || user.username;
        if (user.last_reset_date !== today) {
          user.last_reset_date = today;
          user.daily_creations_used = 0;
          user.daily_creations_limit = FREE_DAILY_CREATIONS;
          user.escudo_scans_used = 0;
          user.escudo_scans_limit = FREE_DAILY_ESCUDO_SCANS;
          user.ads_watched_today = 0;
          user.daily_mission_date = today;
          user.daily_mission_trivia = false;
          user.daily_mission_runner = false;
          user.daily_mission_claimed = false;
          user.powerup_5050 = Math.max(user.powerup_5050, checkIsPro(user) ? 3 : 1);
          user.powerup_time = Math.max(user.powerup_time, checkIsPro(user) ? 3 : 1);
        }
      }
      return user;
    }

    const rows = await sbFetch(env, `users?telegram_id=eq.${encodeURIComponent(tgUser.id)}&select=*`);
    let user = rows?.[0];

    if (!user) {
      const created = await sbFetch(env, 'users', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          telegram_id: tgUser.id,
          first_name: tgUser.firstName,
          username: tgUser.username,
          photo_url: tgUser.photoUrl,
          coins: 50,
          last_reset_date: today,
          daily_creations_used: 0,
          daily_creations_limit: FREE_DAILY_CREATIONS,
          escudo_scans_used: 0,
          escudo_scans_limit: FREE_DAILY_ESCUDO_SCANS,
          ads_watched_today: 0,
          powerup_5050: 2,
          powerup_time: 2,
          powerup_x2: 1,
          daily_mission_date: today,
        },
      });
      return created[0];
    }

    const updates = {};
    if (tgUser.firstName && user.first_name !== tgUser.firstName) updates.first_name = tgUser.firstName;
    if (tgUser.username !== undefined && user.username !== tgUser.username) updates.username = tgUser.username;

    if (user.last_reset_date !== today) {
      updates.last_reset_date = today;
      updates.daily_creations_used = 0;
      updates.daily_creations_limit = FREE_DAILY_CREATIONS;
      updates.escudo_scans_used = 0;
      updates.escudo_scans_limit = FREE_DAILY_ESCUDO_SCANS;
      updates.ads_watched_today = 0;
      updates.daily_mission_date = today;
      updates.daily_mission_trivia = false;
      updates.daily_mission_runner = false;
      updates.daily_mission_claimed = false;
      updates.powerup_5050 = Math.max(user.powerup_5050 || 0, checkIsPro(user) ? 3 : 1);
      updates.powerup_time = Math.max(user.powerup_time || 0, checkIsPro(user) ? 3 : 1);
    }

    if (Object.keys(updates).length > 0) {
      const patched = await sbFetch(env, `users?telegram_id=eq.${encodeURIComponent(tgUser.id)}`, {
        method: 'PATCH',
        prefer: 'return=representation',
        body: updates,
      });
      user = patched?.[0] || { ...user, ...updates };
    }

    return user;
  }

  async function getUserById(telegramId) {
    const cleanId = String(telegramId || '').trim();
    if (!cleanId) return null;
    if (!useSupabase) {
      return getMemoryStore().users.get(cleanId) || null;
    }
    const rows = await sbFetch(env, `users?telegram_id=eq.${encodeURIComponent(cleanId)}&select=*&limit=1`);
    return rows?.[0] || null;
  }

  async function updateUser(telegramId, patch) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const user = mem.users.get(telegramId);
      if (!user) return null;
      Object.assign(user, patch);
      return user;
    }

    const patched = await sbFetch(env, `users?telegram_id=eq.${encodeURIComponent(telegramId)}`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: patch,
    });
    return patched?.[0] || null;
  }

  async function getGlobalRanking(limit = 15) {
    if (!useSupabase) {
      return [...getMemoryStore().users.values()]
        .sort((a, b) => (b.xp || 0) - (a.xp || 0))
        .slice(0, limit)
        .map((u) => ({
          userId: u.telegram_id,
          name: u.first_name,
          xp: u.xp || 0,
          level: 1 + Math.floor((u.xp || 0) / 500),
          coins: u.coins ?? 50,
          isPro: checkIsPro(u),
        }));
    }

    const rows =
      (await sbFetch(
        env,
        `users?select=telegram_id,first_name,xp,coins,pro_until&order=xp.desc&limit=${limit}`
      )) || [];
    return rows.map((u) => ({
      userId: u.telegram_id,
      name: u.first_name,
      xp: u.xp || 0,
      level: 1 + Math.floor((u.xp || 0) / 500),
      coins: u.coins ?? 50,
      isPro: checkIsPro(u),
    }));
  }

  // ---- LABORATORIO (VOTACIONES) ----
  async function getLabVotesSummary(userId) {
    let rows = [];
    if (!useSupabase) {
      rows = getMemoryStore().labVotes;
    } else {
      rows = (await sbFetch(env, 'lab_votes?select=user_id,idea_id&limit=5000')) || [];
    }

    const counts = new Map();
    const myVotes = new Set();
    for (const r of rows) {
      counts.set(r.idea_id, (counts.get(r.idea_id) || 0) + 1);
      if (r.user_id === userId) myVotes.add(r.idea_id);
    }

    return LAB_IDEAS.map((idea) => ({
      ...idea,
      votes: counts.get(idea.id) || 0,
      votedByMe: myVotes.has(idea.id),
    })).sort((a, b) => b.votes - a.votes);
  }

  async function toggleLabVote(userId, ideaId) {
    if (!LAB_IDEAS.some((i) => i.id === ideaId)) return null;

    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.labVotes.findIndex((v) => v.user_id === userId && v.idea_id === ideaId);
      let voted = false;
      if (idx >= 0) {
        mem.labVotes.splice(idx, 1);
      } else {
        mem.labVotes.push({ user_id: userId, idea_id: ideaId, created_at: new Date().toISOString() });
        voted = true;
      }
      return { voted, ideas: await getLabVotesSummary(userId) };
    }

    const existing = await sbFetch(
      env,
      `lab_votes?user_id=eq.${encodeURIComponent(userId)}&idea_id=eq.${encodeURIComponent(ideaId)}&select=id&limit=1`
    );

    let voted = false;
    if (existing && existing.length > 0) {
      await sbFetch(
        env,
        `lab_votes?user_id=eq.${encodeURIComponent(userId)}&idea_id=eq.${encodeURIComponent(ideaId)}`,
        { method: 'DELETE' }
      );
    } else {
      await sbFetch(env, 'lab_votes', {
        method: 'POST',
        body: { user_id: userId, idea_id: ideaId },
      });
      voted = true;
    }
    return { voted, ideas: await getLabVotesSummary(userId) };
  }

  // ---- TRIVIA ARENA IA ----
  async function getCachedTopic(topicKey, difficulty, questionCount) {
    const cacheKey = `${topicKey}::${difficulty}::${questionCount}`;
    if (!useSupabase) {
      const entry = getMemoryStore().topicCache.get(cacheKey);
      if (!entry || Date.now() - entry.createdAt > 7 * 86400 * 1000) return null;
      return entry.questions;
    }

    const rows = await sbFetch(
      env,
      `topic_cache?cache_key=eq.${encodeURIComponent(cacheKey)}&select=questions,created_at&limit=1`
    );
    const row = rows?.[0];
    if (!row || Date.now() - new Date(row.created_at).getTime() > 7 * 86400 * 1000) return null;
    return row.questions;
  }

  async function saveCachedTopic(topicKey, difficulty, questionCount, topicLabel, questions) {
    const cacheKey = `${topicKey}::${difficulty}::${questionCount}`;
    if (!useSupabase) {
      getMemoryStore().topicCache.set(cacheKey, { questions, createdAt: Date.now() });
      return;
    }
    await sbFetch(env, 'topic_cache?on_conflict=cache_key', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates',
      body: {
        cache_key: cacheKey,
        topic_label: topicLabel,
        difficulty,
        question_count: questionCount,
        questions,
        created_at: new Date().toISOString(),
      },
    }).catch(() => {});
  }

  async function createRoom(params) {
    const record = {
      code: params.code,
      topic: params.topic,
      difficulty: params.difficulty,
      mode: params.mode,
      questions: params.questions,
      creator_id: params.creatorId,
      creator_name: params.creatorName,
      chat_instance: params.chatInstance || null,
      is_daily: Boolean(params.isDaily),
      daily_date: params.dailyDate || null,
      source: params.source || 'ai',
      created_at: new Date().toISOString(),
    };
    if (!useSupabase) {
      getMemoryStore().rooms.set(record.code, record);
      return record;
    }
    const rows = await sbFetch(env, 'rooms', {
      method: 'POST',
      prefer: 'return=representation',
      body: record,
    });
    return rows?.[0] || record;
  }

  async function getRoomByCode(code) {
    const cleanCode = String(code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleanCode) return null;
    if (!useSupabase) return getMemoryStore().rooms.get(cleanCode) || null;
    const rows = await sbFetch(env, `rooms?code=eq.${encodeURIComponent(cleanCode)}&select=*&limit=1`);
    return rows?.[0] || null;
  }

  async function getRoomLeaderboard(roomCode) {
    const cleanCode = String(roomCode || '').toUpperCase();
    if (!useSupabase) {
      return getMemoryStore()
        .scores.filter((s) => s.room_code === cleanCode)
        .sort((a, b) => b.score - a.score || a.avg_time - b.avg_time)
        .slice(0, 50);
    }
    return (
      (await sbFetch(
        env,
        `room_scores?room_code=eq.${encodeURIComponent(cleanCode)}&select=*&order=score.desc,avg_time.asc&limit=50`
      )) || []
    );
  }

  async function getUserRoomScore(roomCode, userId) {
    const cleanCode = String(roomCode || '').toUpperCase();
    if (!useSupabase) {
      return getMemoryStore().scores.find((s) => s.room_code === cleanCode && s.user_id === userId) || null;
    }
    const rows = await sbFetch(
      env,
      `room_scores?room_code=eq.${encodeURIComponent(cleanCode)}&user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`
    );
    return rows?.[0] || null;
  }

  async function saveRoomScore(scoreRecord) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.scores.findIndex(
        (s) => s.room_code === scoreRecord.room_code && s.user_id === scoreRecord.user_id
      );
      if (idx >= 0) {
        if (scoreRecord.score > mem.scores[idx].score) {
          mem.scores[idx] = { ...mem.scores[idx], ...scoreRecord };
        }
        return mem.scores[idx];
      }
      mem.scores.push(scoreRecord);
      return scoreRecord;
    }
    const rows = await sbFetch(env, 'room_scores?on_conflict=room_code,user_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: scoreRecord,
    });
    return rows?.[0] || scoreRecord;
  }

  async function getGroupWeeklyLeague(chatInstance) {
    if (!chatInstance) return [];
    const weekStart = getWeekStartIso();
    let scores = [];
    if (!useSupabase) {
      scores = getMemoryStore().scores.filter(
        (s) => s.chat_instance === chatInstance && s.created_at >= weekStart
      );
    } else {
      scores =
        (await sbFetch(
          env,
          `room_scores?chat_instance=eq.${encodeURIComponent(chatInstance)}&created_at=gte.${encodeURIComponent(weekStart)}&select=user_id,player_name,score,correct_count,is_pro&limit=500`
        )) || [];
    }

    const map = new Map();
    for (const s of scores) {
      const prev = map.get(s.user_id) || {
        userId: s.user_id,
        playerName: s.player_name,
        totalScore: 0,
        matches: 0,
        isPro: Boolean(s.is_pro),
      };
      prev.totalScore += Number(s.score || 0);
      prev.matches += 1;
      prev.playerName = s.player_name || prev.playerName;
      prev.isPro = prev.isPro || Boolean(s.is_pro);
      map.set(s.user_id, prev);
    }

    return [...map.values()].sort((a, b) => b.totalScore - a.totalScore).slice(0, 15);
  }

  // ---- ESCUDO CHAT ----
  async function saveEscudoScan(entry) {
    const record = {
      user_id: entry.userId,
      input_preview: entry.inputPreview,
      verdict: entry.verdict,
      risk_score: entry.riskScore,
      summary: entry.summary,
      red_flags: entry.redFlags || [],
      created_at: new Date().toISOString(),
    };
    if (!useSupabase) {
      getMemoryStore().escudoScans.unshift(record);
      return record;
    }
    const rows = await sbFetch(env, 'escudo_scans', {
      method: 'POST',
      prefer: 'return=representation',
      body: record,
    });
    return rows?.[0] || record;
  }

  async function getUserEscudoHistory(userId, limit = 6) {
    if (!useSupabase) {
      return getMemoryStore().escudoScans.filter((s) => s.user_id === userId).slice(0, limit);
    }
    return (
      (await sbFetch(
        env,
        `escudo_scans?user_id=eq.${encodeURIComponent(userId)}&select=*&order=created_at.desc&limit=${limit}`
      )) || []
    );
  }

function isQuorumExpired(ev, nowMs = Date.now()) {
  if (!ev) return true;
  if (ev.expires_at) {
    const expMs = new Date(ev.expires_at).getTime();
    if (!Number.isNaN(expMs)) return expMs <= nowMs;
  }
  // Eventos antiguos previos a migración 010: vencen a las 48h de creados
  if (ev.created_at) {
    const createdMs = new Date(ev.created_at).getTime();
    if (!Number.isNaN(createdMs) && nowMs - createdMs > 48 * 3600 * 1000) {
      return true;
    }
  }
  return false;
}

  // ---- QUÓRUM EXPRESS ----
  async function purgeExpiredQuorumEvents() {
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    if (!useSupabase) {
      const mem = getMemoryStore();
      for (const [code, ev] of mem.quorumEvents.entries()) {
        if (isQuorumExpired(ev, nowMs)) {
          mem.quorumEvents.delete(code);
          mem.quorumMembers = mem.quorumMembers.filter((m) => m.event_code !== code);
        }
      }
      return;
    }
    try {
      await sbFetch(env, `quorum_events?expires_at=not.is.null&expires_at=lte.${encodeURIComponent(nowIso)}`, {
        method: 'DELETE',
      });
    } catch {}
  }

  async function createQuorumEvent(ev) {
    const record = {
      code: ev.code,
      title: ev.title,
      category: ev.category || 'futbol',
      event_date: ev.eventDate || '',
      location: ev.location || '',
      max_spots: ev.maxSpots || 10,
      total_cost: ev.totalCost || 0,
      currency: ev.currency || '$',
      payment_alias: ev.paymentAlias || '',
      creator_id: ev.creatorId,
      creator_name: ev.creatorName,
      chat_instance: ev.chatInstance || null,
      expires_at: ev.expiresAt || null,
      created_at: new Date().toISOString(),
    };
    if (!useSupabase) {
      getMemoryStore().quorumEvents.set(record.code, record);
      return record;
    }
    const rows = await sbFetch(env, 'quorum_events', {
      method: 'POST',
      prefer: 'return=representation',
      body: record,
    });
    return rows?.[0] || record;
  }

  async function deleteQuorumEvent(code) {
    const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!clean) return false;
    if (!useSupabase) {
      const mem = getMemoryStore();
      mem.quorumEvents.delete(clean);
      mem.quorumMembers = mem.quorumMembers.filter((m) => m.event_code !== clean);
      return true;
    }
    await sbFetch(env, `quorum_events?code=eq.${encodeURIComponent(clean)}`, {
      method: 'DELETE',
    });
    return true;
  }

  async function getQuorumEvent(code) {
    const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!clean) return null;
    if (!useSupabase) {
      const ev = getMemoryStore().quorumEvents.get(clean) || null;
      if (ev && isQuorumExpired(ev)) {
        await deleteQuorumEvent(clean);
        return { ...ev, _expired: true };
      }
      return ev;
    }
    const rows = await sbFetch(env, `quorum_events?code=eq.${encodeURIComponent(clean)}&select=*&limit=1`);
    const ev = rows?.[0] || null;
    if (ev && isQuorumExpired(ev)) {
      await deleteQuorumEvent(clean).catch(() => {});
      return { ...ev, _expired: true };
    }
    return ev;
  }

  async function getQuorumMembers(eventCode) {
    const clean = String(eventCode || '').toUpperCase();
    if (!useSupabase) {
      return getMemoryStore()
        .quorumMembers.filter((m) => m.event_code === clean)
        .sort((a, b) => a.joined_at.localeCompare(b.joined_at));
    }
    return (
      (await sbFetch(
        env,
        `quorum_members?event_code=eq.${encodeURIComponent(clean)}&select=*&order=joined_at.asc&limit=100`
      )) || []
    );
  }

  async function upsertQuorumMember(row) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.quorumMembers.findIndex(
        (m) => m.event_code === row.event_code && m.user_id === row.user_id
      );
      if (idx >= 0) {
        mem.quorumMembers[idx] = { ...mem.quorumMembers[idx], ...row };
        return mem.quorumMembers[idx];
      }
      const created = { ...row, joined_at: row.joined_at || new Date().toISOString() };
      mem.quorumMembers.push(created);
      return created;
    }
    const rows = await sbFetch(env, 'quorum_members?on_conflict=event_code,user_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: row,
    });
    return rows?.[0] || row;
  }

  async function listRecentQuorumEvents(chatInstance, userId) {
    await purgeExpiredQuorumEvents();
    const nowMs = Date.now();
    if (!useSupabase) {
      return [...getMemoryStore().quorumEvents.values()]
        .filter((e) => !isQuorumExpired(e, nowMs) && ((chatInstance && e.chat_instance === chatInstance) || e.creator_id === userId))
        .sort((a, b) => (a.expires_at || a.created_at).localeCompare(b.expires_at || b.created_at))
        .slice(0, 8);
    }
    const filter = chatInstance
      ? `or=(chat_instance.eq.${encodeURIComponent(chatInstance)},creator_id.eq.${encodeURIComponent(userId)})`
      : `creator_id=eq.${encodeURIComponent(userId)}`;
    const rows =
      (await sbFetch(env, `quorum_events?${filter}&select=*&order=created_at.desc&limit=16`)) || [];
    return rows
      .filter((e) => !isQuorumExpired(e, nowMs))
      .sort((a, b) => (a.expires_at || a.created_at).localeCompare(b.expires_at || b.created_at))
      .slice(0, 8);
  }

  // ---- ROOF RUNNER ----
  async function getRunnerRuns(dayKey, chatInstance) {
    let rows = [];
    if (!useSupabase) {
      rows = getMemoryStore()
        .runnerRuns.filter((r) => r.day_key === dayKey)
        .sort((a, b) => b.distance - a.distance);
    } else {
      rows =
        (await sbFetch(
          env,
          `runner_runs?day_key=eq.${encodeURIComponent(dayKey)}&select=*&order=distance.desc&limit=30`
        )) || [];
    }

    // Priorizar fantasmas del mismo grupo si existen
    const groupFirst = chatInstance
      ? [
          ...rows.filter((r) => r.chat_instance === chatInstance),
          ...rows.filter((r) => r.chat_instance !== chatInstance),
        ]
      : rows;

    return {
      leaderboard: rows.slice(0, 15).map((r) => ({
        userId: r.user_id,
        playerName: r.player_name,
        avatarInitial: r.avatar_initial,
        skin: r.skin || 'cyan',
        distance: Number(r.distance || 0),
        isPro: Boolean(r.is_pro),
      })),
      ghosts: groupFirst.slice(0, 5).map((r) => ({
        userId: r.user_id,
        playerName: r.player_name,
        avatarInitial: r.avatar_initial,
        skin: r.skin || 'cyan',
        distance: Number(r.distance || 0),
        events: Array.isArray(r.ghost_events) ? r.ghost_events : [],
      })),
    };
  }

  async function getUserRunnerRun(dayKey, userId) {
    if (!useSupabase) {
      return getMemoryStore().runnerRuns.find((r) => r.day_key === dayKey && r.user_id === userId) || null;
    }
    const rows = await sbFetch(
      env,
      `runner_runs?day_key=eq.${encodeURIComponent(dayKey)}&user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`
    );
    return rows?.[0] || null;
  }

  async function saveRunnerRun(record) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.runnerRuns.findIndex(
        (r) => r.day_key === record.day_key && r.user_id === record.user_id
      );
      if (idx >= 0) {
        if (record.distance > mem.runnerRuns[idx].distance) {
          mem.runnerRuns[idx] = { ...mem.runnerRuns[idx], ...record };
        }
        return mem.runnerRuns[idx];
      }
      mem.runnerRuns.push(record);
      return record;
    }
    const rows = await sbFetch(env, 'runner_runs?on_conflict=day_key,user_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: record,
    });
    return rows?.[0] || record;
  }

  // ---- JUEGOS DE NOTICIAS REALES (CHAMUYO, AL MANDO, EDICIÓN AYER) ----
  async function getNewsEdition(editionKey) {
    if (!useSupabase) {
      return getMemoryStore().newsEditions.get(editionKey) || null;
    }
    const rows = await sbFetch(
      env,
      `news_editions?edition_key=eq.${encodeURIComponent(editionKey)}&select=*&limit=1`
    );
    return rows?.[0] || null;
  }

  async function saveNewsEdition({ editionKey, gameType, title, payload, source = 'ai' }) {
    const record = {
      edition_key: editionKey,
      game_type: gameType,
      title,
      payload,
      source,
      created_at: new Date().toISOString(),
    };
    if (!useSupabase) {
      getMemoryStore().newsEditions.set(editionKey, record);
      return record;
    }
    const rows = await sbFetch(env, 'news_editions?on_conflict=edition_key', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: record,
    });
    return rows?.[0] || record;
  }

  async function getUserChamuyoPlay(editionKey, userId) {
    if (!useSupabase) {
      return (
        getMemoryStore().chamuyoPlays.find(
          (p) => p.edition_key === editionKey && p.user_id === userId
        ) || null
      );
    }
    const rows = await sbFetch(
      env,
      `chamuyo_plays?edition_key=eq.${encodeURIComponent(editionKey)}&user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`
    );
    return rows?.[0] || null;
  }

  async function saveChamuyoPlay(record) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.chamuyoPlays.findIndex(
        (p) => p.edition_key === record.edition_key && p.user_id === record.user_id
      );
      if (idx >= 0) return mem.chamuyoPlays[idx];
      mem.chamuyoPlays.push(record);
      return record;
    }
    const rows = await sbFetch(env, 'chamuyo_plays?on_conflict=edition_key,user_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: record,
    });
    return rows?.[0] || record;
  }

  async function getChamuyoStats(editionKey, chatInstance, cards) {
    let plays = [];
    if (!useSupabase) {
      plays = getMemoryStore()
        .chamuyoPlays.filter((p) => p.edition_key === editionKey)
        .sort((a, b) => b.score - a.score);
    } else {
      plays =
        (await sbFetch(
          env,
          `chamuyo_plays?edition_key=eq.${encodeURIComponent(editionKey)}&select=*&order=score.desc&limit=100`
        )) || [];
    }

    const groupPlays = chatInstance ? plays.filter((p) => p.chat_instance === chatInstance) : [];
    const scopePlays = groupPlays.length >= 2 ? groupPlays : plays;
    const scopeLabel = groupPlays.length >= 2 ? 'de tu grupo' : 'de la comunidad';

    // Calcular en qué titular cayó más gente (más errores)
    let biggestTrap = null;
    if (scopePlays.length > 0 && Array.isArray(cards) && cards.length > 0) {
      const failsByIdx = new Array(cards.length).fill(0);
      const totalByIdx = new Array(cards.length).fill(0);
      for (const p of scopePlays) {
        const ans = Array.isArray(p.answers) ? p.answers : [];
        for (const a of ans) {
          if (typeof a.index === 'number' && a.index >= 0 && a.index < cards.length) {
            totalByIdx[a.index] += 1;
            if (!a.correct) failsByIdx[a.index] += 1;
          }
        }
      }
      let worstIdx = -1;
      let worstPct = 0;
      for (let i = 0; i < cards.length; i++) {
        if (totalByIdx[i] === 0) continue;
        const pct = Math.round((failsByIdx[i] / totalByIdx[i]) * 100);
        if (pct > worstPct) {
          worstPct = pct;
          worstIdx = i;
        }
      }
      if (worstIdx >= 0 && worstPct > 0) {
        biggestTrap = {
          cardIndex: worstIdx,
          headline: cards[worstIdx].headline,
          isReal: cards[worstIdx].isReal,
          failPct: worstPct,
          scopeLabel,
          sampleSize: scopePlays.length,
        };
      }
    }

    return {
      totalPlayers: plays.length,
      biggestTrap,
      leaderboard: plays.slice(0, 15).map((p) => ({
        userId: p.user_id,
        playerName: p.player_name,
        avatarInitial: p.avatar_initial,
        score: Number(p.score || 0),
        correctCount: Number(p.correct_count || 0),
        totalCards: Number(p.total_cards || 10),
        isPro: Boolean(p.is_pro),
      })),
    };
  }

  async function getUserMandoRun(editionKey, userId) {
    if (!useSupabase) {
      return (
        getMemoryStore().mandoRuns.find(
          (r) => r.edition_key === editionKey && r.user_id === userId
        ) || null
      );
    }
    const rows = await sbFetch(
      env,
      `mando_runs?edition_key=eq.${encodeURIComponent(editionKey)}&user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`
    );
    return rows?.[0] || null;
  }

  async function saveMandoRun(record) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.mandoRuns.findIndex(
        (r) => r.edition_key === record.edition_key && r.user_id === record.user_id
      );
      if (idx >= 0) {
        mem.mandoRuns[idx] = { ...mem.mandoRuns[idx], ...record };
        return mem.mandoRuns[idx];
      }
      mem.mandoRuns.push(record);
      return record;
    }
    const rows = await sbFetch(env, 'mando_runs?on_conflict=edition_key,user_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: record,
    });
    return rows?.[0] || record;
  }

  async function getMandoLeaderboard(editionKey) {
    let rows = [];
    if (!useSupabase) {
      rows = getMemoryStore()
        .mandoRuns.filter((r) => r.edition_key === editionKey)
        .sort((a, b) => b.survived_cards - a.survived_cards);
    } else {
      rows =
        (await sbFetch(
          env,
          `mando_runs?edition_key=eq.${encodeURIComponent(editionKey)}&select=*&order=survived_cards.desc,created_at.desc&limit=15`
        )) || [];
    }
    return rows.slice(0, 15).map((r) => ({
      userId: r.user_id,
      playerName: r.player_name,
      avatarInitial: r.avatar_initial,
      survivedCards: Number(r.survived_cards || 0),
      grade: r.grade || 'B',
      headline: r.newspaper_headline,
    }));
  }

  // ---- BÚNKER IA: MURO DE REPORTES COMUNITARIO + MINIJUEGOS ----
  async function getBunkerReportsWall() {
    let rows = [];
    if (!useSupabase) {
      rows = getMemoryStore().bunkerReports;
    } else {
      rows = (await sbFetch(env, 'bunker_reports?select=*&order=created_at.desc&limit=300')) || [];
    }

    const groups = new Map();
    for (const r of rows) {
      const prev = groups.get(r.pattern_key) || {
        patternKey: r.pattern_key,
        displayTarget: r.display_target,
        category: r.category || 'phishing',
        description: r.description,
        reportCount: 0,
        verifiedCommunity: false,
        lastReportedAt: r.created_at,
      };
      prev.reportCount += 1;
      if (prev.reportCount >= 5) prev.verifiedCommunity = true;
      groups.set(r.pattern_key, prev);
    }

    return [...groups.values()]
      .sort((a, b) => b.reportCount - a.reportCount || b.lastReportedAt.localeCompare(a.lastReportedAt))
      .slice(0, 12);
  }

  async function addBunkerReport({ patternKey, displayTarget, category, description, reporterId, reporterName }) {
    const record = {
      pattern_key: patternKey,
      display_target: displayTarget,
      category: category || 'phishing',
      description,
      reporter_id: reporterId,
      reporter_name: reporterName,
      created_at: new Date().toISOString(),
    };
    if (!useSupabase) {
      const mem = getMemoryStore();
      const exists = mem.bunkerReports.some(
        (r) => r.pattern_key === patternKey && r.reporter_id === reporterId
      );
      if (!exists) mem.bunkerReports.unshift(record);
      return { duplicated: exists, wall: await getBunkerReportsWall() };
    }

    const existing = await sbFetch(
      env,
      `bunker_reports?pattern_key=eq.${encodeURIComponent(patternKey)}&reporter_id=eq.${encodeURIComponent(reporterId)}&select=id&limit=1`
    );
    if (existing && existing.length > 0) {
      return { duplicated: true, wall: await getBunkerReportsWall() };
    }
    await sbFetch(env, 'bunker_reports', { method: 'POST', body: record });
    return { duplicated: false, wall: await getBunkerReportsWall() };
  }

  async function saveBunkerScore(record) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.bunkerScores.findIndex(
        (s) =>
          s.edition_key === record.edition_key &&
          s.minigame === record.minigame &&
          s.user_id === record.user_id
      );
      if (idx >= 0) {
        if (record.score > mem.bunkerScores[idx].score) {
          mem.bunkerScores[idx] = { ...mem.bunkerScores[idx], ...record };
        }
        return { isNew: false, row: mem.bunkerScores[idx] };
      }
      mem.bunkerScores.push(record);
      return { isNew: true, row: record };
    }

    const existing = await sbFetch(
      env,
      `bunker_scores?edition_key=eq.${encodeURIComponent(record.edition_key)}&minigame=eq.${encodeURIComponent(record.minigame)}&user_id=eq.${encodeURIComponent(record.user_id)}&select=score&limit=1`
    );
    const isNew = !(existing && existing.length > 0);
    if (!isNew && Number(existing[0].score || 0) >= record.score) {
      return { isNew: false, row: existing[0] };
    }
    const rows = await sbFetch(env, 'bunker_scores?on_conflict=edition_key,minigame,user_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: record,
    });
    return { isNew, row: rows?.[0] || record };
  }

  async function getBunkerLeaderboard(editionKey, minigame) {
    if (!useSupabase) {
      return getMemoryStore()
        .bunkerScores.filter((s) => s.edition_key === editionKey && s.minigame === minigame)
        .sort((a, b) => b.score - a.score)
        .slice(0, 12);
    }
    return (
      (await sbFetch(
        env,
        `bunker_scores?edition_key=eq.${encodeURIComponent(editionKey)}&minigame=eq.${encodeURIComponent(minigame)}&select=*&order=score.desc&limit=12`
      )) || []
    );
  }

  // ---- F3NIX RADIO FAVORITAS ----
  async function getRadioFavorites(userId) {
    if (!useSupabase) {
      return getMemoryStore()
        .radioFavorites.filter((f) => f.user_id === userId)
        .map((f) => ({
          uuid: f.station_uuid,
          name: f.name,
          streamUrl: f.stream_url,
          countryCode: f.country_code,
          country: f.country,
          favicon: f.favicon,
          tags: f.tags,
          bitrate: f.bitrate,
        }));
    }
    const rows =
      (await sbFetch(
        env,
        `radio_favorites?user_id=eq.${encodeURIComponent(userId)}&select=*&order=created_at.desc&limit=100`
      )) || [];
    return rows.map((f) => ({
      uuid: f.station_uuid,
      name: f.name,
      streamUrl: f.stream_url,
      countryCode: f.country_code,
      country: f.country,
      favicon: f.favicon,
      tags: f.tags,
      bitrate: f.bitrate,
    }));
  }

  async function toggleRadioFavorite(userId, station, maxAllowed = 5) {
    const cleanUuid = String(station.uuid || '').slice(0, 64);
    const current = await getRadioFavorites(userId);
    const exists = current.some((f) => f.uuid === cleanUuid);

    if (exists) {
      if (!useSupabase) {
        const mem = getMemoryStore();
        mem.radioFavorites = mem.radioFavorites.filter(
          (f) => !(f.user_id === userId && f.station_uuid === cleanUuid)
        );
      } else {
        await sbFetch(
          env,
          `radio_favorites?user_id=eq.${encodeURIComponent(userId)}&station_uuid=eq.${encodeURIComponent(cleanUuid)}`,
          { method: 'DELETE' }
        );
      }
      return { added: false, limitReached: false, favorites: await getRadioFavorites(userId) };
    }

    if (current.length >= maxAllowed) {
      return { added: false, limitReached: true, favorites: current };
    }

    const record = {
      user_id: userId,
      station_uuid: cleanUuid,
      name: String(station.name || 'Emisora').slice(0, 64),
      stream_url: String(station.streamUrl || '').slice(0, 350),
      country_code: String(station.countryCode || '').slice(0, 4),
      country: String(station.country || '').slice(0, 32),
      favicon: String(station.favicon || '').slice(0, 350),
      tags: String(station.tags || '').slice(0, 120),
      bitrate: Number(station.bitrate || 128),
      created_at: new Date().toISOString(),
    };

    if (!useSupabase) {
      getMemoryStore().radioFavorites.unshift(record);
    } else {
      await sbFetch(env, 'radio_favorites?on_conflict=user_id,station_uuid', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: record,
      });
    }

    return { added: true, limitReached: false, favorites: await getRadioFavorites(userId) };
  }

  // ---- TURBO RUSH 84 ----
  async function getTurboLeaderboard(dayKey, limit = 15, chatInstance = null) {
    if (!useSupabase) {
      return getMemoryStore()
        .turboRuns.filter((r) => r.day_key === dayKey && (!chatInstance || r.chat_instance === chatInstance))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
    }
    const chatFilter = chatInstance ? `&chat_instance=eq.${encodeURIComponent(chatInstance)}` : '';
    return (
      (await sbFetch(
        env,
        `turbo_runs?day_key=eq.${encodeURIComponent(dayKey)}${chatFilter}&select=*&order=score.desc&limit=${limit}`
      )) || []
    );
  }

  async function saveTurboRun(record) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.turboRuns.findIndex(
        (r) => r.day_key === record.day_key && r.user_id === record.user_id
      );
      if (idx >= 0) {
        const isRecord = record.score > mem.turboRuns[idx].score;
        if (isRecord) mem.turboRuns[idx] = { ...mem.turboRuns[idx], ...record };
        return { isRecord, row: mem.turboRuns[idx] };
      }
      mem.turboRuns.push(record);
      return { isRecord: true, row: record };
    }
    const existing = await sbFetch(
      env,
      `turbo_runs?day_key=eq.${encodeURIComponent(record.day_key)}&user_id=eq.${encodeURIComponent(record.user_id)}&select=score&limit=1`
    );
    const prevScore = existing?.[0]?.score || 0;
    if (existing?.length && prevScore >= record.score) {
      return { isRecord: false, row: existing[0] };
    }
    const rows = await sbFetch(env, 'turbo_runs?on_conflict=day_key,user_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: record,
    });
    return { isRecord: true, row: rows?.[0] || record };
  }

  // ---- APEX GP 90 (TIEMPOS Y FANTASMAS EN CIRCUITO) ----
  async function getApexLeaderboard(dayKey, limit = 15, chatInstance = null) {
    if (!useSupabase) {
      return getMemoryStore()
        .apexRuns.filter((r) => r.day_key === dayKey && (!chatInstance || r.chat_instance === chatInstance))
        .sort((a, b) => a.best_time_ms - b.best_time_ms)
        .slice(0, limit);
    }
    const chatFilter = chatInstance ? `&chat_instance=eq.${encodeURIComponent(chatInstance)}` : '';
    return (
      (await sbFetch(
        env,
        `apex_runs?day_key=eq.${encodeURIComponent(dayKey)}${chatFilter}&select=*&order=best_time_ms.asc&limit=${limit}`
      )) || []
    );
  }

  async function saveApexRun(record) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.apexRuns.findIndex(
        (r) => r.day_key === record.day_key && r.user_id === record.user_id
      );
      if (idx >= 0) {
        const isRecord = record.best_time_ms < mem.apexRuns[idx].best_time_ms;
        if (isRecord) mem.apexRuns[idx] = { ...mem.apexRuns[idx], ...record };
        return { isRecord, row: mem.apexRuns[idx] };
      }
      mem.apexRuns.push(record);
      return { isRecord: true, row: record };
    }
    const existing = await sbFetch(
      env,
      `apex_runs?day_key=eq.${encodeURIComponent(record.day_key)}&user_id=eq.${encodeURIComponent(record.user_id)}&select=best_time_ms&limit=1`
    );
    const prevMs = existing?.[0]?.best_time_ms || Number.MAX_SAFE_INTEGER;
    if (existing?.length && prevMs <= record.best_time_ms) {
      return { isRecord: false, row: existing[0] };
    }
    const rows = await sbFetch(env, 'apex_runs?on_conflict=day_key,user_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: record,
    });
    return { isRecord: true, row: rows?.[0] || record };
  }

  // ---- CLÁSICOS ARCADE (GALACTIC PHOENIX 88, CYBER MAZE 82 Y BJJ ARENA) ----
  async function getArcadeLeaderboard(dayKey, gameId, limit = 15, chatInstance = null) {
    if (!useSupabase) {
      return getMemoryStore()
        .arcadeScores.filter(
          (r) => r.day_key === dayKey && r.game_id === gameId && (!chatInstance || r.chat_instance === chatInstance)
        )
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
    }
    const chatFilter = chatInstance ? `&chat_instance=eq.${encodeURIComponent(chatInstance)}` : '';
    return (
      (await sbFetch(
        env,
        `arcade_scores?day_key=eq.${encodeURIComponent(dayKey)}&game_id=eq.${encodeURIComponent(gameId)}${chatFilter}&select=*&order=score.desc&limit=${limit}`
      )) || []
    );
  }

  async function saveArcadeScore(record) {
    if (!useSupabase) {
      const mem = getMemoryStore();
      const idx = mem.arcadeScores.findIndex(
        (r) =>
          r.day_key === record.day_key &&
          r.game_id === record.game_id &&
          r.user_id === record.user_id
      );
      if (idx >= 0) {
        const isRecord = record.score > mem.arcadeScores[idx].score;
        if (isRecord) mem.arcadeScores[idx] = { ...mem.arcadeScores[idx], ...record };
        return { isRecord, row: mem.arcadeScores[idx] };
      }
      mem.arcadeScores.push(record);
      return { isRecord: true, row: record };
    }
    const existing = await sbFetch(
      env,
      `arcade_scores?day_key=eq.${encodeURIComponent(record.day_key)}&game_id=eq.${encodeURIComponent(record.game_id)}&user_id=eq.${encodeURIComponent(record.user_id)}&select=score&limit=1`
    );
    const prevScore = existing?.[0]?.score || 0;
    if (existing?.length && prevScore >= record.score) {
      return { isRecord: false, row: existing[0] };
    }
    const rows = await sbFetch(env, 'arcade_scores?on_conflict=day_key,game_id,user_id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=representation',
      body: record,
    });
    return { isRecord: true, row: rows?.[0] || record };
  }

  // ---- PAGOS TELEGRAM STARS ----
  async function recordStarsPayment({ telegramId, chargeId, productId, starsAmount, payload }) {
    const entry = {
      telegram_id: String(telegramId),
      telegram_payment_charge_id: String(chargeId),
      product_id: productId,
      stars_amount: Number(starsAmount || 0),
      payload: payload || null,
      created_at: new Date().toISOString(),
    };
    if (!useSupabase) {
      getMemoryStore().payments.push(entry);
      return entry;
    }
    await sbFetch(env, 'stars_payments', { method: 'POST', body: entry });
    return entry;
  }

  return {
    isSupabase: useSupabase,
    getOrCreateUser,
    getUserById,
    updateUser,
    getGlobalRanking,
    getLabVotesSummary,
    toggleLabVote,
    getCachedTopic,
    saveCachedTopic,
    createRoom,
    getRoomByCode,
    getRoomLeaderboard,
    getUserRoomScore,
    saveRoomScore,
    getGroupWeeklyLeague,
    saveEscudoScan,
    getUserEscudoHistory,
    createQuorumEvent,
    deleteQuorumEvent,
    getQuorumEvent,
    getQuorumMembers,
    upsertQuorumMember,
    listRecentQuorumEvents,
    getRunnerRuns,
    getUserRunnerRun,
    saveRunnerRun,
    getNewsEdition,
    saveNewsEdition,
    getUserChamuyoPlay,
    saveChamuyoPlay,
    getChamuyoStats,
    getUserMandoRun,
    saveMandoRun,
    getMandoLeaderboard,
    getBunkerReportsWall,
    addBunkerReport,
    saveBunkerScore,
    getBunkerLeaderboard,
    getRadioFavorites,
    toggleRadioFavorite,
    getTurboLeaderboard,
    saveTurboRun,
    getApexLeaderboard,
    saveApexRun,
    getArcadeLeaderboard,
    saveArcadeScore,
    recordStarsPayment,
  };
}
