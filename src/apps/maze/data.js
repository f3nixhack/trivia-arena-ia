/**
 * Datos maestros de Cyber Maze 82 · Edición PAC-MAN 256:
 * - 6 laberintos progresivos para Modo Clásico (niveles 1..256+) + 8 frutas arcade.
 * - Bandas modulares 19x6 garantizadas conectadas para generación vertical infinita en Modo 256.
 * - Temas por Sector (1..256+ con Sector 256 Glitch Arcoíris), Power-Ups reales y skins.
 */

export const COLS = 19;
export const ROWS = 21;
export const TILE = 19;
export const W = COLS * TILE; // 361
export const H = ROWS * TILE; // 399

export const MAZES = [
  {
    name: '🌆 Sector Neón 82',
    wallColor: '#38BDF8',
    wallFill: '#0C1E38',
    grid: [
      '###################',
      '#........#........#',
      '#o##.###.#.###.##o#',
      '#.................#',
      '#.##.#.#####.#.##.#',
      '#....#...#...#....#',
      '####.### # ###.####',
      '####.#       #.####',
      '####.# ##G## #.####',
      '    .  #   #  .    ',
      '####.# ##### #.####',
      '####.#       #.####',
      '####.# ##### #.####',
      '#........#........#',
      '#.##.###.#.###.##.#',
      '#o.#..... .....#.o#',
      '##.#.#.#####.#.#.##',
      '#....#...#...#....#',
      '#.######.#.######.#',
      '#.................#',
      '###################',
    ],
  },
  {
    name: '⚡ Matriz Synthwave',
    wallColor: '#E879F9',
    wallFill: '#241038',
    grid: [
      '###################',
      '#o.......#.......o#',
      '#.##.###.#.###.##.#',
      '#.................#',
      '#.##.#.#####.#.##.#',
      '#....#...#...#....#',
      '####.### # ###.####',
      '####.#       #.####',
      '####.# ##G## #.####',
      '    .  #   #  .    ',
      '####.# ##### #.####',
      '####.#       #.####',
      '####.# ##### #.####',
      '#....#...#...#....#',
      '#.##.###.#.###.##.#',
      '#........ ........#',
      '#.##.#.#####.#.##.#',
      '#o...#...#...#...o#',
      '#.###.##.#.##.###.#',
      '#.................#',
      '###################',
    ],
  },
  {
    name: '🔋 Bóveda Esmeralda',
    wallColor: '#34D399',
    wallFill: '#0B2B26',
    grid: [
      '###################',
      '#.................#',
      '#o##.##.###.##.##o#',
      '#....#.......#....#',
      '#.##.#.#####.#.##.#',
      '#....#...#...#....#',
      '####.### # ###.####',
      '####.#       #.####',
      '####.# ##G## #.####',
      '    .  #   #  .    ',
      '####.# ##### #.####',
      '####.#       #.####',
      '####.# ##### #.####',
      '#........#........#',
      '#.##.##.###.##.##.#',
      '#o.#..... .....#.o#',
      '##.#.#.#####.#.#.##',
      '#....#...#...#....#',
      '#.##.###.#.###.##.#',
      '#.................#',
      '###################',
    ],
  },
  {
    name: '🔥 Circuito Inferno',
    wallColor: '#FB923C',
    wallFill: '#33140A',
    grid: [
      '###################',
      '#o...#.......#...o#',
      '#.##.#.#####.#.##.#',
      '#.................#',
      '###.##...#...##.###',
      '#......#.#.#......#',
      '####.### # ###.####',
      '####.#       #.####',
      '####.# ##G## #.####',
      '    .  #   #  .    ',
      '####.# ##### #.####',
      '####.#       #.####',
      '####.# ##### #.####',
      '#......#...#......#',
      '#.####.#.#.#.####.#',
      '#o....... .......o#',
      '#.##.###.#.###.##.#',
      '#....#.......#....#',
      '#.####.#####.####.#',
      '#.................#',
      '###################',
    ],
  },
  {
    name: '❄️ Nexo Polar',
    wallColor: '#60A5FA',
    wallFill: '#0E1F3A',
    grid: [
      '###################',
      '#........#........#',
      '#o###.##.#.##.###o#',
      '#.....#.....#.....#',
      '#.##.###.#.###.##.#',
      '#........ ........#',
      '####.### # ###.####',
      '####.#       #.####',
      '####.# ##G## #.####',
      '    .  #   #  .    ',
      '####.# ##### #.####',
      '####.#       #.####',
      '####.# ##### #.####',
      '#........#........#',
      '#.###.##.#.##.###.#',
      '#o....#.. ..#....o#',
      '#.##.#.#####.#.##.#',
      '#....#.......#....#',
      '#.##.###.#.###.##.#',
      '#.................#',
      '###################',
    ],
  },
  {
    name: '👑 Trono 256',
    wallColor: '#FACC15',
    wallFill: '#292008',
    grid: [
      '###################',
      '#o.......#.......o#',
      '#.##.###.#.###.##.#',
      '#..#...........#..#',
      '##.#.##.###.##.#.##',
      '#.................#',
      '####.### # ###.####',
      '####.#       #.####',
      '####.# ##G## #.####',
      '    .  #   #  .    ',
      '####.# ##### #.####',
      '####.#       #.####',
      '####.# ##### #.####',
      '#....#.......#....#',
      '#.##.#.#####.#.##.#',
      '#o....... .......o#',
      '#.##.###.#.###.##.#',
      '#..#.....#.....#..#',
      '#.##.###.#.###.##.#',
      '#.................#',
      '###################',
    ],
  },
];

export const CLASSIC_FRUITS = [
  { icon: '🍒', name: 'Cereza', points: 100 },
  { icon: '🍓', name: 'Frutilla', points: 300 },
  { icon: '🍊', name: 'Naranja', points: 500 },
  { icon: '🍎', name: 'Manzana', points: 700 },
  { icon: '🍈', name: 'Melón', points: 1000 },
  { icon: '🛸', name: 'Galaxian', points: 2000 },
  { icon: '🔔', name: 'Campana', points: 3000 },
  { icon: '🔑', name: 'Llave 256', points: 5000 },
];

export const POWER_UPS_256 = [
  { id: 'laser', icon: '🔦', label: 'LÁSER', color: '#EF4444', duration: 4.5 },
  { id: 'freeze', icon: '❄️', label: 'CONGELAR', color: '#38BDF8', duration: 6.0 },
  { id: 'bomb', icon: '💣', label: 'BOMBA', color: '#F97316', duration: 1.2 },
  { id: 'tornado', icon: '🌪️', label: 'TORNADO', color: '#A855F7', duration: 5.5 },
  { id: 'magnet', icon: '🧲', label: 'IMÁN', color: '#FACC15', duration: 7.5 },
  { id: 'giant', icon: '⚡', label: 'GIGANTE', color: '#34D399', duration: 6.0 },
];

export const MULTI_FRUITS_256 = [
  { icon: '🍒', mult: 2 },
  { icon: '🍓', mult: 3 },
  { icon: '🍊', mult: 4 },
  { icon: '🍎', mult: 5 },
  { icon: '🍈', mult: 6 },
];

/**
 * Bandas de 19x6 con conectores verticales abiertos en cols 1, 4, 9, 14, 17
 * y pasillos horizontales continuos en las filas 0 y 5 de cada banda.
 * Así cualquier apilamiento infinito mantiene 100% de conectividad sin bloqueos.
 */
export const CHUNK_PATTERNS_256 = [
  [
    '#.................#',
    '#.##.##.###.##.##.#',
    '#.................#',
    ' .##.#.#####.#.##. ',
    '#....#...#...#....#',
    '#.................#',
  ],
  [
    '#.................#',
    '#.##.###.#.###.##.#',
    '#..#.....#.....#..#',
    '#.##.#.#####.#.##.#',
    '#....#.......#....#',
    '#.................#',
  ],
  [
    '#.................#',
    '#.#####..#..#####.#',
    '#.....#.....#.....#',
    ' .###.#.###.#.###. ',
    '#..#.....#.....#..#',
    '#.................#',
  ],
  [
    '#.................#',
    '#.##.#.#####.#.##.#',
    '#..#.#.......#.#..#',
    '#.##.#.##.##.#.##.#',
    '#.................#',
    '#..###.##.##.###..#',
  ],
  [
    '#.................#',
    '#..####..#..####..#',
    '#..#...........#..#',
    ' .##.###.#.###.##. ',
    '#....#.......#....#',
    '#.................#',
  ],
  [
    '#.................#',
    '#.##.##.###.##.##.#',
    '#.................#',
    '#.##.#.#.#.#.#.##.#',
    '#..#.#...#...#.#..#',
    '#.................#',
  ],
];

const SECTOR_THEMES = [
  { wall: '#38BDF8', fill: '#0C1E38', tag: 'Cian Neón' },
  { wall: '#E879F9', fill: '#241038', tag: 'Synthwave' },
  { wall: '#34D399', fill: '#0B2B26', tag: 'Esmeralda' },
  { wall: '#FACC15', fill: '#292008', tag: 'Oro 82' },
  { wall: '#FB923C', fill: '#33140A', tag: 'Inferno' },
  { wall: '#60A5FA', fill: '#0E1F3A', tag: 'Nexo Polar' },
  { wall: '#F43F5E', fill: '#2D0916', tag: 'Carmesí' },
  { wall: '#A78BFA', fill: '#1D123B', tag: 'Hiper-Ultravioleta' },
];

export function getSectorTheme(sectorNum) {
  if (sectorNum >= 256) {
    return { wall: '#FACC15', fill: '#2B0D18', tag: 'GLITCH 256+', isGlitchSector: true };
  }
  const idx = (Math.max(1, sectorNum) - 1) % SECTOR_THEMES.length;
  return SECTOR_THEMES[idx];
}

export const DEFAULT_SKINS = [
  { id: 'cyber', name: 'Gold 82', tag: 'Clásico', priceCoins: 0, proFree: true, color: '#FACC15', glow: '#FDE047' },
  { id: 'tron', name: 'Cian Tron', tag: 'Neón', priceCoins: 150, proFree: true, color: '#22D3EE', glow: '#67E8F9' },
  { id: 'plasma', name: 'Magenta', tag: 'Synth', priceCoins: 250, proFree: true, color: '#F472B6', glow: '#EC4899' },
  { id: 'matrix', name: 'Matrix', tag: 'Hacker', priceCoins: 400, proFree: true, color: '#34D399', glow: '#10B981' },
  { id: 'phoenix_pro', name: 'Fénix PRO', tag: 'PRO', priceCoins: 800, proFree: true, color: '#FB923C', glow: '#FDE047' },
];

export const DIRS = {
  left: { x: -1, y: 0, angle: Math.PI },
  right: { x: 1, y: 0, angle: 0 },
  up: { x: 0, y: -1, angle: -Math.PI / 2 },
  down: { x: 0, y: 1, angle: Math.PI / 2 },
};

export const DIR_LIST = [DIRS.up, DIRS.left, DIRS.down, DIRS.right];

export function oppositeDir(d) {
  if (d === DIRS.left) return DIRS.right;
  if (d === DIRS.right) return DIRS.left;
  if (d === DIRS.up) return DIRS.down;
  return DIRS.up;
}
