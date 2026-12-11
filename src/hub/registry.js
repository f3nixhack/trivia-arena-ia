/**
 * Registro declarativo de apps de F3nix Hub.
 * Para sumar una nueva app en el futuro solo agregás una entrada acá y su módulo en `src/apps/`.
 */
export const HUB_APPS = [
  {
    id: 'trivia',
    name: 'Trivia Arena IA',
    shortName: 'Trivia IA',
    category: 'game',
    categoryLabel: 'Juego · IA',
    icon: '⚡',
    badge: '🔥 Más jugado',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/35',
    cardClass: 'glass-featured',
    accentGrad: 'from-tg-primary to-tg-accent',
    themeHex: '#070B14',
    tagline: '10 preguntas creadas por IA sobre cualquier tema + podio real en grupos.',
  },
  {
    id: 'runner',
    name: 'Roof Runner',
    shortName: 'Runner',
    category: 'game',
    categoryLabel: 'Arcade · 60fps',
    icon: '🌆',
    badge: '🆕 Nuevo',
    badgeClass: 'bg-pink-500/20 text-pink-300 border-pink-400/35',
    cardClass: 'glass-synth',
    accentGrad: 'from-pink-500 to-cyan-400',
    themeHex: '#090614',
    tagline: 'Carrera synthwave de 1 toque en pista diaria con fantasmas de tus amigos.',
  },
  {
    id: 'quorum',
    name: 'Quórum Express',
    shortName: 'Quórum',
    category: 'utility',
    categoryLabel: 'Utilidad · Grupos',
    icon: '⚽',
    badge: '✨ Grupos',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
    cardClass: 'glass-emerald',
    accentGrad: 'from-emerald-500 to-sky-400',
    themeHex: '#06100E',
    tagline: 'Armá fútbol 5, asados o salidas con cupos, suplentes y división automática.',
  },
  {
    id: 'escudo',
    name: 'Escudo Chat',
    shortName: 'Escudo',
    category: 'utility',
    categoryLabel: 'Seguridad · IA',
    icon: '🛡️',
    badge: '🛡️ IA Activa',
    badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/35',
    cardClass: 'glass-shield',
    accentGrad: 'from-sky-500 to-cyan-300',
    themeHex: '#060D19',
    tagline: 'Detectá estafas, links trampa y phishing en segundos con semáforo claro.',
  },
];

export function getAppMeta(appId) {
  return HUB_APPS.find((a) => a.id === appId) || null;
}
