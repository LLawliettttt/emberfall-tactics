// Emberfall Tactics — deterministic screenshot scenes (?shot=cover etc).
// Each scene stages a real mid-battle state: units placed, ranges and
// forecast live, turn order and log filled — no menu over the board.

import { createGameState, addLog, addFloater, addParticles, checkBattleEnd, sortByInitiative } from './state.js';

function hero(state, cls) {
  return state.units.find((u) => u.side === 'player' && u.cls === cls);
}

function foes(state) {
  return state.units.filter((u) => u.side === 'enemy');
}

function place(unit, x, y, hp = null) {
  unit.x = x;
  unit.y = y;
  unit.renderX = x;
  unit.renderY = y;
  if (hp != null) unit.hp = hp;
  return unit;
}

// Put `first` at the head of the initiative queue, rest in SPD order.
function setActive(state, first) {
  const rest = sortByInitiative(state.units.filter((u) => u.hp > 0 && u.id !== first.id));
  state.queue = [first.id, ...rest.map((u) => u.id)];
  state.activeId = first.id;
  state.selectedId = first.id;
  state.cursor = { x: first.x, y: first.y };
}

function freshLog(state, lines) {
  state.log = [];
  for (const [text, kind] of lines) addLog(state, text, kind || 'info');
}

// Mid-battle at the ford: Wren the archer holds a hill (+1 range, +2 ATK),
// blue move range and red attack range both up, forecast vs the raider.
function coverScene() {
  const state = createGameState(0, null, 1);
  const [raiderA, raiderB, bowmanA, bowmanB, hexer, brute] = foes(state);
  place(hero(state, 'archer'), 1, 3); // on the hill
  place(hero(state, 'knight'), 2, 4, 29);
  place(hero(state, 'lancer'), 3, 5, 24);
  place(hero(state, 'mage'), 2, 6);
  place(hero(state, 'cleric'), 1, 5, 21);
  place(raiderA, 3, 3, 18);
  place(brute, 6, 5, 38);
  place(hexer, 7, 4);
  place(raiderB, 8, 3, 22);
  place(bowmanA, 9, 1);
  place(bowmanB, 10, 6, 16);
  state.round = 2;
  setActive(state, hero(state, 'archer'));
  state.mode = 'move';
  state.showBothRanges = true;
  state.forecastTargetId = raiderA.id;
  state.hover = { x: raiderA.x, y: raiderA.y };
  freshLog(state, [
    ['Battle I — Cinderwood Ford. Defeat every raider at the ford.', 'objective'],
    ['Corin dash-strikes Raider 1 — armor half ignored.', 'hit'],
    ['Mira mends Bram for 9 HP (+2 ATK next activation).', 'heal'],
    ['Wren holds the Ashen Hill: +1 range, +2 ATK for ranged shots.'],
  ]);
  return state;
}

// Ember Volley targeting: gold AoE overlay over a clustered enemy knot.
function abilityScene() {
  const state = createGameState(0, null, 1);
  const [raiderA, raiderB, bowmanA, bowmanB, hexer, brute] = foes(state);
  place(hero(state, 'archer'), 3, 3);
  place(hero(state, 'knight'), 2, 4, 26);
  place(hero(state, 'lancer'), 1, 6);
  place(hero(state, 'mage'), 2, 6, 17);
  place(hero(state, 'cleric'), 1, 5);
  place(raiderA, 6, 3, 20);
  place(brute, 6, 4, 35);
  place(raiderB, 7, 4, 25);
  place(hexer, 8, 4);
  place(bowmanA, 9, 2);
  place(bowmanB, 10, 6);
  state.round = 3;
  const archer = hero(state, 'archer');
  archer.cooldown = 0;
  setActive(state, archer);
  state.mode = 'target-ability';
  state.moved = true;
  state.forecastTargetId = brute.id;
  state.hover = { x: 6, y: 4 };
  state.cursor = { x: 6, y: 4 };
  freshLog(state, [
    ['Battle I — Cinderwood Ford. Defeat every raider at the ford.', 'objective'],
    ['The raiders bunch up at the ford — a perfect volley target.'],
    ['Sable pierces the Gate Brute, ignoring his armor.', 'hit'],
    ['Wren readies Ember Volley (cross-shaped AoE, range 4).'],
  ]);
  return state;
}

// Enemy activation frozen mid-strike: banner, damage number, particles.
function enemyScene() {
  const state = createGameState(0, null, 1);
  const [raiderA, raiderB, bowmanA, bowmanB, hexer, brute] = foes(state);
  place(hero(state, 'knight'), 7, 3, 20);
  place(hero(state, 'archer'), 3, 2);
  place(hero(state, 'lancer'), 6, 6, 22);
  place(hero(state, 'mage'), 2, 6);
  place(hero(state, 'cleric'), 6, 5, 19);
  place(raiderA, 6, 3, 21);
  place(brute, 8, 5, 40);
  place(hexer, 9, 4);
  place(raiderB, 9, 2, 18);
  place(bowmanA, 10, 1);
  place(bowmanB, 11, 6);
  state.round = 2;
  setActive(state, raiderA);
  state.mode = 'action';
  state.forecastTargetId = hero(state, 'knight').id;
  state.hover = { x: 7, y: 3 };
  state.banner = { title: 'ENEMY PHASE', sub: 'Raider 1 strikes Bram', age: 1 };
  const floater = { x: 7, y: 3, text: '9', color: '#ff8a65', age: 0.2, life: 1.6 };
  state.floaters.push(floater);
  addFloater(state, 7, 3, 'Bram 20/34', '#ffffff');
  state.floaters[state.floaters.length - 1].age = 0.2;
  state.floaters[state.floaters.length - 1].life = 1.6;
  addParticles(state, 7, 3, '#ff7043', 12);
  for (const p of state.particles) p.age = 0.12;
  hero(state, 'knight').flash = 0.7;
  freshLog(state, [
    ['Battle I — Cinderwood Ford. Defeat every raider at the ford.', 'objective'],
    ['Wren volleys the ford — two raiders caught in the cross.', 'hit'],
    ['Raider 1 strikes Bram for 9. Bram at 20/34 HP.', 'hit'],
    ['Bram braces for his counter-strike.'],
  ]);
  return state;
}

// Fort seized in Battle II: victory banner, board and survivors visible.
function victoryScene() {
  const state = createGameState(1, null, 1);
  const [raiderA, raiderB, bowmanA, hexer, brute, bowmanB, raiderC] = foes(state);
  place(hero(state, 'knight'), 11, 3, 24); // on the fort gate
  place(hero(state, 'lancer'), 9, 3, 19);
  place(hero(state, 'archer'), 8, 2, 18);
  place(hero(state, 'mage'), 7, 4, 14);
  place(hero(state, 'cleric'), 8, 5, 21);
  place(brute, 10, 4, 17);
  place(hexer, 9, 5, 12);
  place(bowmanA, 10, 1, 15);
  place(raiderA, 7, 3, 0);
  place(raiderB, 8, 6, 0);
  place(bowmanB, 11, 6, 0);
  place(raiderC, 6, 1, 0);
  state.round = 5;
  setActive(state, hero(state, 'knight'));
  addFloater(state, 11, 3, 'FORT SEIZED!', '#ffd54f');
  state.floaters[state.floaters.length - 1].age = 0.15;
  state.floaters[state.floaters.length - 1].life = 1.8;
  addParticles(state, 11, 3, '#ffd54f', 16);
  for (const p of state.particles) p.age = 0.1;
  freshLog(state, [
    ['Battle II — Seize Fort Emberfall.', 'objective'],
    ['Mira mends Corin for 12 HP (+2 ATK next activation).', 'heal'],
    ['Corin dash-strikes past the Gate Brute, opening the gate.', 'hit'],
    ['Bram steps onto the fort gate — Fort Emberfall is seized!', 'objective'],
  ]);
  checkBattleEnd(state); // sets winner + VICTORY banner
  if (state.banner) state.banner.age = 1;
  state.selectedId = hero(state, 'knight').id;
  state.cursor = { x: 11, y: 3 };
  state.hover = { x: 11, y: 3 };
  return state;
}

export function applyShotScene(shotName) {
  switch (shotName) {
    case 'cover': return coverScene();
    case 'ability': return abilityScene();
    case 'enemy': return enemyScene();
    case 'victory': return victoryScene();
    default: return null;
  }
}
