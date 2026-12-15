/**
 * Configuración, skins 2.5D, modos clásicos y los 5 laberintos de VIPER NEO 2.5D (La Viborita).
 */

export const GRID_COLS = 17;
export const GRID_ROWS = 17;

export const SNAKE_MODES = [
  {
    id: 'classic',
    name: 'Clásico Nokia',
    shortName: 'Clásico',
    icon: '🧱',
    desc: 'Paredes letales, fruta bonus por tiempo y velocidad creciente pura.',
    wallsKill: true,
  },
  {
    id: 'infinite',
    name: 'Sin Paredes',
    shortName: 'Infinito',
    icon: '♾️',
    desc: 'Portales en los bordes para llenar todo el tablero sin límites.',
    wallsKill: false,
  },
  {
    id: 'campaign',
    name: '5 Laberintos',
    shortName: 'Campaña',
    icon: '🏛️',
    desc: 'Superá 5 arenas con bloques 3D (subís de nivel cada 10 manzanas).',
    wallsKill: true,
  },
];

export const SNAKE_SKINS_LIST = [
  {
    id: 'emerald_cyber',
    name: 'Cobra Esmeralda',
    shortName: 'Esmeralda',
    tag: 'Gratis',
    priceCoins: 0,
    proFree: true,
    head: '#34D399',
    bodyA: '#10B981',
    bodyB: '#059669',
    belly: '#A7F3D0',
    glow: '#34D399',
    retroBlock: false,
  },
  {
    id: 'sapphire_tron',
    name: 'Víbora Tron',
    shortName: 'Tron 2.5D',
    tag: '150 ⚡',
    priceCoins: 150,
    proFree: true,
    head: '#7DD3FC',
    bodyA: '#38BDF8',
    bodyB: '#0284C7',
    belly: '#E0F2FE',
    glow: '#22D3EE',
    retroBlock: false,
  },
  {
    id: 'magma_viper',
    name: 'Mamba Magma',
    shortName: 'Magma 3D',
    tag: '300 ⚡',
    priceCoins: 300,
    proFree: true,
    head: '#FB923C',
    bodyA: '#EF4444',
    bodyB: '#991B1B',
    belly: '#FDE047',
    glow: '#F97316',
    retroBlock: false,
  },
  {
    id: 'golden_3310',
    name: 'Nokia 3310 Gold',
    shortName: 'Nokia Gold',
    tag: '450 ⚡',
    priceCoins: 450,
    proFree: true,
    head: '#FEF08A',
    bodyA: '#FACC15',
    bodyB: '#B45309',
    belly: '#FEF9C3',
    glow: '#FACC15',
    retroBlock: true,
  },
  {
    id: 'fenix_prism',
    name: 'Dragón Fénix',
    shortName: 'Fénix PRO',
    tag: '750 ⚡ · PRO',
    priceCoins: 750,
    proFree: true,
    head: '#F472B6',
    bodyA: '#A855F7',
    bodyB: '#06B6D4',
    belly: '#FDE047',
    glow: '#E879F9',
    prism: true,
    retroBlock: false,
  },
];

export const CAMPAIGN_MAZES = [
  {
    level: 1,
    name: 'Circuito Cero',
    wallColor: '#10B981',
    topColor: '#34D399',
    walls: [
      [3, 3], [4, 3], [3, 4],
      [13, 3], [12, 3], [13, 4],
      [3, 13], [4, 13], [3, 12],
      [13, 13], [12, 13], [13, 12],
    ],
  },
  {
    level: 2,
    name: 'La Cruz Neón',
    wallColor: '#0EA5E9',
    topColor: '#38BDF8',
    walls: [
      [8, 2], [8, 3], [8, 4], [8, 5],
      [8, 11], [8, 12], [8, 13], [8, 14],
      [2, 8], [3, 8], [4, 8],
      [12, 8], [13, 8], [14, 8],
    ],
  },
  {
    level: 3,
    name: 'Túneles Dobles',
    wallColor: '#F59E0B',
    topColor: '#FBBF24',
    walls: [
      [3, 4], [4, 4], [5, 4], [6, 4], [7, 4],
      [9, 4], [10, 4], [11, 4], [12, 4], [13, 4],
      [3, 12], [4, 12], [5, 12], [6, 12], [7, 12],
      [9, 12], [10, 12], [11, 12], [12, 12], [13, 12],
    ],
  },
  {
    level: 4,
    name: 'Fortaleza F3nix',
    wallColor: '#EC4899',
    topColor: '#F472B6',
    walls: [
      [5, 5], [6, 5], [7, 5], [9, 5], [10, 5], [11, 5],
      [5, 11], [6, 11], [7, 11], [9, 11], [10, 11], [11, 11],
      [5, 6], [5, 7], [11, 9], [11, 10],
      [2, 2], [14, 2], [2, 14], [14, 14],
    ],
  },
  {
    level: 5,
    name: 'Matriz Extrema',
    wallColor: '#8B5CF6',
    topColor: '#A78BFA',
    walls: [
      [3, 2], [3, 3], [3, 4], [13, 2], [13, 3], [13, 4],
      [3, 12], [3, 13], [3, 14], [13, 12], [13, 13], [13, 14],
      [6, 5], [7, 5], [8, 5], [9, 5], [10, 5],
      [6, 11], [7, 11], [8, 11], [9, 11], [10, 11],
      [1, 8], [2, 8], [14, 8], [15, 8],
    ],
  },
];

export function getSnakeSkin(skinId) {
  return SNAKE_SKINS_LIST.find((s) => s.id === skinId) || SNAKE_SKINS_LIST[0];
}
