// Emberfall Tactics — game state, unit factory, initiative queue, win/lose.

import { CLASSES, PLAYER_NAMES } from './config.js';
import { MAPS, terrainAt } from './map.js';

let nextUnitId = 1;

export function makeUnit(cls, x, y, options = {}) {
  const def = CLASSES[cls];
  const maxHp = options.boss ? def.hp + 18 : def.hp;
  return {
    id: nextUnitId++,
    cls,
    side: def.side,
    name: options.name || PLAYER_NAMES[cls] || def.name,
    x, y,
    renderX: x, renderY: y,
    hp: options.hp != null ? Math.min(maxHp, options.hp) : maxHp,
    maxHp,
    boss: Boolean(options.boss),
    cooldown: 0,
    shieldTurns: 0,
    atkBuff: 0,
    atkBuffTurns: 0,
    flash: 0,
  };
}

export function getUnit(state, id) {
  return state.units.find((u) => u.id === id) || null;
}

export function livingUnits(state, side = null) {
  return state.units.filter((u) => u.hp > 0 && (!side || u.side === side));
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

export function activeUnit(state) {
  return getUnit(state, state.activeId);
}

// Initiative: fastest first; heroes win ties so the player opens most rounds.
export function sortByInitiative(units) {
  return [...units].sort((a, b) => {
    const bySpeed = CLASSES[b.cls].spd - CLASSES[a.cls].spd;
    if (bySpeed !== 0) return bySpeed;
    if (a.side !== b.side) return a.side === 'player' ? -1 : 1;
    return a.id - b.id;
  });
}

export function buildQueue(state) {
  return sortByInitiative(livingUnits(state)).map((u) => u.id);
}

// The next `count` activations, wrapping into the following round if needed.
export function upcomingTurns(state, count = 8) {
  const alive = new Set(livingUnits(state).map((u) => u.id));
  const queued = state.queue.filter((id) => alive.has(id));
  const nextRound = buildQueue(state).filter((id) => !queued.includes(id));
  return [...queued, ...nextRound, ...buildQueue(state)]
    .slice(0, count)
    .map((id) => getUnit(state, id))
    .filter(Boolean);
}

export function addLog(state, text, kind = 'info') {
  state.log.push({ text, kind });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

export function addFloater(state, x, y, text, color = '#ffffff') {
  state.floaters.push({ x, y, text, color, age: 0, life: 1.25 });
}

export function addParticles(state, x, y, color, count = 10) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (state.particles.length % 5) * 0.3;
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * (0.8 + (i % 3) * 0.45),
      vy: Math.sin(angle) * (0.8 + (i % 4) * 0.35) - 0.7,
      color, age: 0, life: 0.55 + (i % 3) * 0.12,
    });
  }
}

export function createGameState(battleIndex = 0, carryHpByClass = null, seed = 1) {
  nextUnitId = 1;
  const map = MAPS[battleIndex];
  const units = [];
  for (const spot of map.players) {
    let hp = null;
    if (carryHpByClass && carryHpByClass[spot.cls] != null) {
      hp = carryHpByClass[spot.cls];
    }
    units.push(makeUnit(spot.cls, spot.x, spot.y, { hp }));
  }
  const enemyCounts = {};
  for (const spot of map.enemies) {
    enemyCounts[spot.cls] = (enemyCounts[spot.cls] || 0) + 1;
    const base = CLASSES[spot.cls].name;
    const name = spot.name || `${base} ${enemyCounts[spot.cls]}`;
    units.push(makeUnit(spot.cls, spot.x, spot.y, { boss: spot.boss, name }));
  }

  const state = {
    battleIndex,
    map,
    units,
    round: 1,
    queue: [],
    activeId: null,
    selectedId: null,
    mode: 'move', // move | action | target-attack | target-ability | over
    moved: false,
    acted: false,
    winner: null, // 'player' | 'enemy'
    campaignWon: false,
    log: [],
    floaters: [],
    particles: [],
    banner: null, // { title, sub, age }
    cursor: { x: 1, y: 3 },
    hover: null,
    forecastTargetId: null,
    showBothRanges: false,
    rngState: (seed * 2654435761) >>> 0 || 1,
    undoSnapshot: null,
  };
  state.queue = buildQueue(state);
  state.activeId = state.queue[0];
  state.selectedId = state.activeId;
  const first = activeUnit(state);
  if (first) state.cursor = { x: first.x, y: first.y };
  addLog(state, `${map.title}. ${map.objective.text}.`, 'objective');
  addLog(state, 'Turn order follows SPD — fastest acts first each round.');
  return state;
}

// Start-of-activation upkeep: fort healing, cooldowns, buff expiry.
// Returns log-ready event strings.
export function beginActivation(state, unit) {
  const events = [];
  if (!unit || unit.hp <= 0) return events;
  if (unit.cooldown > 0) unit.cooldown -= 1;
  if (unit.shieldTurns > 0) unit.shieldTurns -= 1;
  if (unit.atkBuffTurns > 0) {
    unit.atkBuffTurns -= 1;
    if (unit.atkBuffTurns === 0) unit.atkBuff = 0;
  }
  const terrain = terrainAt(state.map, unit.x, unit.y);
  if (terrain.heal > 0 && unit.hp < unit.maxHp) {
    const healed = Math.min(terrain.heal, unit.maxHp - unit.hp);
    unit.hp += healed;
    events.push(`${unit.name} rests in the fort and recovers ${healed} HP.`);
    addFloater(state, unit.x, unit.y, `+${healed}`, '#8fe388');
  }
  return events;
}

// Remove the finished unit from the queue and promote the next one.
// Refills the queue (new round) when everyone has acted.
export function advanceQueue(state) {
  const alive = new Set(livingUnits(state).map((u) => u.id));
  state.queue = state.queue.filter((id) => id !== state.activeId && alive.has(id));
  let newRound = false;
  if (state.queue.length === 0 && alive.size > 0) {
    state.round += 1;
    state.queue = buildQueue(state);
    newRound = true;
  }
  state.activeId = state.queue[0] ?? null;
  state.selectedId = state.activeId;
  state.moved = false;
  state.acted = false;
  state.mode = 'move';
  state.forecastTargetId = null;
  state.undoSnapshot = null;
  const unit = activeUnit(state);
  if (unit) state.cursor = { x: unit.x, y: unit.y };
  return { unit, newRound };
}

export function checkBattleEnd(state) {
  if (state.winner) return state.winner;
  const heroes = livingUnits(state, 'player');
  const foes = livingUnits(state, 'enemy');
  const objective = state.map.objective;
  let winner = null;
  if (heroes.length === 0) winner = 'enemy';
  else if (objective.type === 'defeatAll' && foes.length === 0) winner = 'player';
  else if (objective.type === 'defeatBoss' && !foes.some((u) => u.boss)) winner = 'player';
  else if (
    objective.type === 'seize' &&
    heroes.some((u) => u.x === objective.tile.x && u.y === objective.tile.y)
  ) winner = 'player';

  if (winner) {
    state.winner = winner;
    state.mode = 'over';
    state.campaignWon = winner === 'player' && state.battleIndex === MAPS.length - 1;
    state.banner = {
      title: winner === 'player'
        ? (state.campaignWon ? 'CAMPAIGN VICTORY' : 'VICTORY')
        : 'DEFEAT',
      sub: winner === 'player'
        ? 'Objective complete'
        : 'The ember line has fallen',
      age: 0,
    };
    addLog(state, winner === 'player' ? 'Objective complete — victory!' : 'All heroes have fallen.', 'objective');
  }
  return winner;
}

// Carry heroes into the next battle: mend 60% of missing HP, revive the
// fallen at 40% so the campaign stays winnable but wounds still matter.
export function startNextBattle(state) {
  const carry = {};
  for (const hero of state.units.filter((u) => u.side === 'player')) {
    if (hero.hp <= 0) carry[hero.cls] = Math.ceil(hero.maxHp * 0.4);
    else carry[hero.cls] = hero.hp + Math.ceil((hero.maxHp - hero.hp) * 0.6);
  }
  return createGameState(state.battleIndex + 1, carry, state.rngState % 997 + 7);
}
