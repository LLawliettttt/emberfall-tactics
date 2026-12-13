// Emberfall Tactics — static balance data: grid, terrain, classes, abilities.

export const GRID_W = 12;
export const GRID_H = 8;
export const TILE = 72;

export const TERRAIN = {
  plain: {
    name: 'Ember Plain', moveCost: 1, defense: 0, evade: 0, heal: 0,
    color: '#8a7a4a', dark: '#77663c', label: '', desc: 'Open ground. No bonus.',
  },
  forest: {
    name: 'Cinderwood', moveCost: 2, defense: 1, evade: 20, heal: 0,
    color: '#4d6b3a', dark: '#3d5730', label: 'F', desc: '+1 DEF, +20 evade. Costs 2 move.',
  },
  hill: {
    name: 'Ashen Hill', moveCost: 2, defense: 1, evade: 10, heal: 0,
    color: '#9c7c50', dark: '#84663f', label: 'H', desc: '+1 DEF, +10 evade. Ranged units gain +1 range and +2 ATK.',
  },
  water: {
    name: 'River Silt', moveCost: Infinity, defense: 0, evade: 0, heal: 0,
    color: '#2e5f7a', dark: '#24506a', label: 'W', desc: 'Impassable.',
  },
  fort: {
    name: 'Old Fort', moveCost: 1, defense: 3, evade: 10, heal: 6,
    color: '#7d7468', dark: '#665e53', label: 'T', desc: '+3 DEF, +10 evade. Heals 6 HP at activation start.',
  },
  ruins: {
    name: 'Broken Ruins', moveCost: 2, defense: 2, evade: 15, heal: 0,
    color: '#6f6355', dark: '#5a5044', label: 'R', desc: '+2 DEF, +15 evade. Costs 2 move.',
  },
};

export const ABILITIES = {
  aegis: {
    name: 'Aegis Guard', cooldown: 3, target: 'ally', range: 2, radius: 0,
    desc: 'Shield self or an ally within 2: +4 DEF until their next activation ends. Bait attacks with a guarded tank.',
  },
  volley: {
    name: 'Ember Volley', cooldown: 3, target: 'tile', range: 4, radius: 1,
    desc: 'Rain arrows on a tile within 4: every enemy in the cross takes damage. Best on clustered foes.',
  },
  pierce: {
    name: 'Cinder Pierce', cooldown: 3, target: 'enemy', range: 3, radius: 0,
    desc: 'A lance of fire within 3 that ignores DEF and terrain. Made for brutes on forts.',
  },
  dash: {
    name: 'Dash Strike', cooldown: 3, target: 'enemy', range: 3, radius: 0,
    desc: 'Charge an enemy within 3, strike ignoring half their DEF, and land beside them.',
  },
  mend: {
    name: 'Mending Light', cooldown: 2, target: 'ally', range: 3, radius: 0,
    desc: 'Heal an ally within 3 for 16 HP and grant +2 ATK for their next activation.',
  },
  slam: {
    name: 'Gate Slam', cooldown: 3, target: 'enemy', range: 1, radius: 0,
    desc: 'A crushing blow that ignores terrain defense.',
  },
  hex: {
    name: 'Withering Hex', cooldown: 3, target: 'enemy', range: 3, radius: 0,
    desc: 'Curse a foe within 3, ignoring half their DEF.',
  },
};

export const CLASSES = {
  knight: {
    name: 'Knight', side: 'player', hp: 34, atk: 11, def: 6, spd: 5, move: 4,
    rangeMin: 1, rangeMax: 1, ranged: false, ability: 'aegis',
    color: '#d8b25c', accent: '#7a4a21', icon: 'K', silhouette: 'knight',
    desc: 'Armored wall. Holds forts and guards allies.',
  },
  archer: {
    name: 'Archer', side: 'player', hp: 22, atk: 10, def: 3, spd: 8, move: 5,
    rangeMin: 2, rangeMax: 3, ranged: true, ability: 'volley',
    color: '#7fb069', accent: '#2f5233', icon: 'A', silhouette: 'archer',
    desc: 'Long bow. Deadly from hills, helpless up close.',
  },
  mage: {
    name: 'Ember Mage', side: 'player', hp: 20, atk: 13, def: 2, spd: 7, move: 4,
    rangeMin: 1, rangeMax: 2, ranged: true, ability: 'pierce',
    color: '#e07a3f', accent: '#6e2b16', icon: 'M', silhouette: 'mage',
    desc: 'Glass cannon. Pierce melts armor.',
  },
  lancer: {
    name: 'Lancer', side: 'player', hp: 27, atk: 11, def: 4, spd: 9, move: 6,
    rangeMin: 1, rangeMax: 1, ranged: false, ability: 'dash',
    color: '#5aa9c9', accent: '#274b63', icon: 'L', silhouette: 'lancer',
    desc: 'Fastest on the field. Flanks and finishes.',
  },
  cleric: {
    name: 'Cleric', side: 'player', hp: 23, atk: 8, def: 3, spd: 6, move: 4,
    rangeMin: 1, rangeMax: 2, ranged: true, ability: 'mend',
    color: '#e8e3d3', accent: '#b08a3e', icon: 'C', silhouette: 'cleric',
    desc: 'Healer whose light also kindles +2 ATK.',
  },
  raider: {
    name: 'Raider', side: 'enemy', hp: 25, atk: 10, def: 3, spd: 8, move: 5,
    rangeMin: 1, rangeMax: 1, ranged: false, ability: null,
    color: '#b04a3a', accent: '#571f18', icon: 'R', silhouette: 'raider',
    desc: 'Axe first, questions never.',
  },
  bowman: {
    name: 'Ash Bowman', side: 'enemy', hp: 20, atk: 9, def: 2, spd: 7, move: 4,
    rangeMin: 2, rangeMax: 3, ranged: true, ability: null,
    color: '#8a5a44', accent: '#402a1e', icon: 'B', silhouette: 'bowman',
    desc: 'Shoots from cover, folds in melee.',
  },
  hexer: {
    name: 'Hexer', side: 'enemy', hp: 19, atk: 12, def: 2, spd: 6, move: 4,
    rangeMin: 1, rangeMax: 2, ranged: true, ability: 'hex',
    color: '#8e6cc8', accent: '#3d2a5e', icon: 'X', silhouette: 'hexer',
    desc: 'Fragile, but her hex bites through armor.',
  },
  brute: {
    name: 'Gate Brute', side: 'enemy', hp: 42, atk: 13, def: 6, spd: 4, move: 3,
    rangeMin: 1, rangeMax: 1, ranged: false, ability: 'slam',
    color: '#6e4a3a', accent: '#33201a', icon: 'G', silhouette: 'brute',
    desc: 'A walking gate. Pierce him or kite him.',
  },
};

export const PLAYER_CLASSES = ['knight', 'archer', 'mage', 'lancer', 'cleric'];

export const PLAYER_NAMES = {
  knight: 'Bram', archer: 'Wren', mage: 'Sable', lancer: 'Corin', cleric: 'Mira',
};

export function classOf(unit) {
  return CLASSES[unit.cls];
}

export function abilityOf(unit) {
  const id = CLASSES[unit.cls].ability;
  return id ? { id, ...ABILITIES[id] } : null;
}
