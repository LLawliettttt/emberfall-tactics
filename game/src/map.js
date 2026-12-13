// Emberfall Tactics — the three battlefields and tile lookups.
// Terrain rows use one char per tile: . plain  F forest  H hill
// W water  T fort  R ruins. Every row is 12 wide, every map 8 tall.

import { GRID_W, GRID_H, TERRAIN } from './config.js';

const CHAR_TO_TERRAIN = {
  '.': 'plain', F: 'forest', H: 'hill', W: 'water', T: 'fort', R: 'ruins',
};

export const MAPS = [
  {
    id: 'cinderwood-ford',
    title: 'Battle I — Cinderwood Ford',
    objective: { type: 'defeatAll', text: 'Defeat every raider at the ford' },
    rows: [
      '....FF...HH.',
      '.FF....F....',
      '....WW...FF.',
      '.H..WW..R...',
      '....WW...F..',
      '.FF.WW....H.',
      '....WW..FF..',
      '.H......R...',
    ],
    players: [
      { cls: 'knight', x: 1, y: 3 },
      { cls: 'archer', x: 0, y: 2 },
      { cls: 'mage', x: 1, y: 5 },
      { cls: 'lancer', x: 2, y: 6 },
      { cls: 'cleric', x: 0, y: 4 },
    ],
    enemies: [
      { cls: 'raider', x: 8, y: 2 },
      { cls: 'raider', x: 9, y: 5 },
      { cls: 'bowman', x: 10, y: 1 },
      { cls: 'bowman', x: 11, y: 6 },
      { cls: 'hexer', x: 10, y: 4 },
      { cls: 'brute', x: 9, y: 3 },
    ],
  },
  {
    id: 'fort-emberfall',
    title: 'Battle II — Seize Fort Emberfall',
    objective: {
      type: 'seize', tile: { x: 11, y: 3 },
      text: 'Move any hero onto the glowing fort gate (east) to seize it',
    },
    rows: [
      '.FF....R..TT',
      '....FF....T.',
      '.H.....FF...',
      '....R......T',
      '..FF....H...',
      '.....WW..FF.',
      '.R...WW.....',
      '....H....FF.',
    ],
    players: [
      { cls: 'knight', x: 1, y: 4 },
      { cls: 'archer', x: 0, y: 3 },
      { cls: 'mage', x: 1, y: 6 },
      { cls: 'lancer', x: 2, y: 2 },
      { cls: 'cleric', x: 0, y: 5 },
    ],
    enemies: [
      { cls: 'raider', x: 7, y: 3 },
      { cls: 'raider', x: 8, y: 5 },
      { cls: 'bowman', x: 10, y: 1 },
      { cls: 'hexer', x: 9, y: 4 },
      { cls: 'brute', x: 10, y: 3 },
      { cls: 'bowman', x: 11, y: 6 },
      { cls: 'raider', x: 6, y: 1 },
    ],
  },
  {
    id: 'goraths-gate',
    title: "Battle III — Gorath's Gate",
    objective: {
      type: 'defeatBoss',
      text: 'Defeat Gorath, the Gate Brute boss (crowned, east)',
    },
    rows: [
      '..FF...HH.R.',
      '.H....F.....',
      '....RR...FF.',
      '.FF..R...T..',
      '.....WW..T..',
      '.R...WW...F.',
      '....FF..HH..',
      '.H......R...',
    ],
    players: [
      { cls: 'knight', x: 1, y: 3 },
      { cls: 'archer', x: 0, y: 2 },
      { cls: 'mage', x: 1, y: 5 },
      { cls: 'lancer', x: 2, y: 6 },
      { cls: 'cleric', x: 0, y: 4 },
    ],
    enemies: [
      { cls: 'raider', x: 7, y: 2 },
      { cls: 'raider', x: 8, y: 5 },
      { cls: 'bowman', x: 10, y: 1 },
      { cls: 'hexer', x: 9, y: 3 },
      { cls: 'hexer', x: 11, y: 5 },
      { cls: 'brute', x: 10, y: 4, boss: true, name: 'Gorath' },
      { cls: 'bowman', x: 11, y: 7 },
    ],
  },
];

export function isInside(x, y) {
  return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
}

export function terrainKeyAt(map, x, y) {
  if (!isInside(x, y)) return 'water';
  return CHAR_TO_TERRAIN[map.rows[y][x]] || 'plain';
}

export function terrainAt(map, x, y) {
  return TERRAIN[terrainKeyAt(map, x, y)];
}

export function getTile(map, x, y) {
  const key = terrainKeyAt(map, x, y);
  return { x, y, key, terrain: TERRAIN[key] };
}

export function isPassable(map, x, y) {
  return isInside(x, y) && Number.isFinite(terrainAt(map, x, y).moveCost);
}
