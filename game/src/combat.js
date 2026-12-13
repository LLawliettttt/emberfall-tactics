// Emberfall Tactics — damage forecasts, attack resolution, abilities.
// All randomness flows through one seeded generator so screenshot scenes
// and replays stay deterministic.

import { CLASSES, ABILITIES, abilityOf } from './config.js';
import { terrainAt, terrainKeyAt } from './map.js';
import { manhattan, inWeaponRange } from './pathfinding.js';
import { addFloater, addLog, addParticles, unitAt } from './state.js';

// mulberry32 step, kept in state so undo/snapshots stay consistent.
export function nextRandom(state) {
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function effectiveAtk(state, unit) {
  const def = CLASSES[unit.cls];
  const hillBonus = def.ranged && terrainKeyAt(state.map, unit.x, unit.y) === 'hill' ? 2 : 0;
  return def.atk + (unit.atkBuff || 0) + hillBonus;
}

export function effectiveDef(state, unit) {
  const terrain = terrainAt(state.map, unit.x, unit.y);
  return CLASSES[unit.cls].def + terrain.defense + (unit.shieldTurns > 0 ? 4 : 0);
}

export function terrainBonusText(state, unit) {
  const terrain = terrainAt(state.map, unit.x, unit.y);
  const parts = [];
  if (terrain.defense) parts.push(`+${terrain.defense} DEF`);
  if (terrain.evade) parts.push(`+${terrain.evade} evade`);
  if (unit.shieldTurns > 0) parts.push('+4 DEF (Aegis)');
  return parts.length ? `${terrain.name}: ${parts.join(', ')}` : `${terrain.name}: no bonus`;
}

// Pure preview — never mutates. opts: { pierce, halfDef, damageBonus, noCounter }
export function forecastAttack(state, attacker, defender, opts = {}) {
  const atk = effectiveAtk(state, attacker) + (opts.damageBonus || 0);
  let def = effectiveDef(state, defender);
  if (opts.pierce) def = 0;
  else if (opts.halfDef) def = Math.floor(def / 2);
  const damage = Math.max(1, atk - def);

  const terrain = terrainAt(state.map, defender.x, defender.y);
  const speedGap = CLASSES[defender.cls].spd - CLASSES[attacker.cls].spd;
  const hit = Math.max(50, Math.min(98, 92 - terrain.evade - speedGap * 2));
  const crit = Math.max(0, Math.min(30, 6 + (CLASSES[attacker.cls].spd - CLASSES[defender.cls].spd) * 2));

  let counterDamage = 0;
  let counterHit = 0;
  const canCounter = !opts.noCounter
    && defender.hp > damage
    && inWeaponRange(state, defender, defender.x, defender.y, attacker.x, attacker.y);
  if (canCounter) {
    counterDamage = Math.max(1, effectiveAtk(state, defender) - effectiveDef(state, attacker));
    const atkTerrain = terrainAt(state.map, attacker.x, attacker.y);
    counterHit = Math.max(50, Math.min(98, 92 - atkTerrain.evade));
  }

  return {
    damage, hit, crit, counterDamage, counterHit,
    lethal: damage >= defender.hp,
    defenderTerrain: terrainBonusText(state, defender),
    attackerTerrain: terrainBonusText(state, attacker),
  };
}

function strikeOnce(state, attacker, defender, opts, events, label) {
  const forecast = forecastAttack(state, attacker, defender, { ...opts, noCounter: true });
  const roll = nextRandom(state) * 100;
  if (roll > forecast.hit) {
    const terrain = terrainAt(state.map, defender.x, defender.y);
    const why = terrain.evade > 0
      ? `${terrain.name} evade +${terrain.evade}`
      : 'swift footwork';
    addFloater(state, defender.x, defender.y, `MISS — ${why}`, '#cfd8dc');
    addLog(state, `${attacker.name}'s ${label} misses ${defender.name} (${why}, ${forecast.hit}% to hit).`, 'miss');
    events.push({ kind: 'miss', targetId: defender.id, x: defender.x, y: defender.y, amount: 0 });
    return false;
  }
  const isCrit = nextRandom(state) * 100 < forecast.crit;
  const damage = isCrit ? Math.ceil(forecast.damage * 1.5) : forecast.damage;
  defender.hp = Math.max(0, defender.hp - damage);
  defender.flash = 1;
  addFloater(state, defender.x, defender.y, isCrit ? `CRIT ${damage}` : `${damage}`,
    isCrit ? '#ffd54f' : '#ff8a65');
  addParticles(state, defender.x, defender.y, isCrit ? '#ffd54f' : '#ff7043', isCrit ? 16 : 10);
  addLog(state,
    `${attacker.name} ${label} ${defender.name} for ${damage}${isCrit ? ' (critical!)' : ''}.`
    + (defender.hp <= 0 ? ` ${defender.name} falls!` : ` ${defender.name} at ${defender.hp}/${defender.maxHp} HP.`),
    defender.hp <= 0 ? 'kill' : 'hit');
  events.push({
    kind: isCrit ? 'crit' : 'hit', targetId: defender.id,
    x: defender.x, y: defender.y, amount: damage, killed: defender.hp <= 0,
  });
  return true;
}

// Full exchange: attacker strikes, defender counters if able and alive.
export function resolveAttack(state, attacker, defender, opts = {}) {
  const events = [];
  strikeOnce(state, attacker, defender, opts, events, opts.label || 'strikes');
  const canCounter = !opts.noCounter
    && defender.hp > 0
    && inWeaponRange(state, defender, defender.x, defender.y, attacker.x, attacker.y);
  if (canCounter) {
    strikeOnce(state, defender, attacker, {}, events, 'counters');
  } else if (defender.hp > 0 && !opts.noCounter) {
    addLog(state, `${defender.name} cannot counter from that range.`);
  }
  return events;
}

// --- Abilities -----------------------------------------------------------

export function abilityTargetTiles(state, caster) {
  const ability = abilityOf(caster);
  const tiles = new Map();
  if (!ability) return tiles;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 12; x++) {
      if (manhattan(caster.x, caster.y, x, y) <= ability.range) {
        tiles.set(`${x},${y}`, { x, y });
      }
    }
  }
  return tiles;
}

// Units (or tiles, for volley) the caster may legally pick right now.
export function validAbilityTargets(state, caster) {
  const ability = abilityOf(caster);
  if (!ability || caster.cooldown > 0) return [];
  if (ability.target === 'tile') {
    return [...abilityTargetTiles(state, caster).values()];
  }
  return state.units.filter((unit) => {
    if (unit.hp <= 0) return false;
    if (manhattan(caster.x, caster.y, unit.x, unit.y) > ability.range) return false;
    if (ability.target === 'ally') return unit.side === caster.side;
    return unit.side !== caster.side;
  });
}

export function isValidAbilityPick(state, caster, x, y) {
  const ability = abilityOf(caster);
  if (!ability || caster.cooldown > 0) return false;
  if (manhattan(caster.x, caster.y, x, y) > ability.range) return false;
  if (ability.target === 'tile') return true;
  const unit = unitAt(state, x, y);
  if (!unit) return false;
  return ability.target === 'ally' ? unit.side === caster.side : unit.side !== caster.side;
}

// target: { x, y } tile pick. Returns animation events; sets the cooldown.
export function applyAbility(state, caster, target) {
  const ability = abilityOf(caster);
  const events = [];
  if (!ability) return events;
  caster.cooldown = ability.cooldown; // beginActivation ticks it down each round
  const targetUnit = unitAt(state, target.x, target.y);

  if (ability.id === 'mend' && targetUnit) {
    const healed = Math.min(16, targetUnit.maxHp - targetUnit.hp);
    targetUnit.hp += healed;
    targetUnit.atkBuff = 2;
    targetUnit.atkBuffTurns = 2;
    addFloater(state, targetUnit.x, targetUnit.y, `+${healed} HP`, '#8fe388');
    addParticles(state, targetUnit.x, targetUnit.y, '#a5d6a7', 14);
    addLog(state, `${caster.name} mends ${targetUnit.name} for ${healed} HP (+2 ATK next activation).`, 'heal');
    events.push({ kind: 'heal', targetId: targetUnit.id, x: targetUnit.x, y: targetUnit.y, amount: healed });
  } else if (ability.id === 'aegis' && targetUnit) {
    targetUnit.shieldTurns = 2;
    addFloater(state, targetUnit.x, targetUnit.y, 'AEGIS +4 DEF', '#ffe082');
    addParticles(state, targetUnit.x, targetUnit.y, '#ffe082', 12);
    addLog(state, `${caster.name} raises an Aegis over ${targetUnit.name} (+4 DEF).`, 'heal');
    events.push({ kind: 'shield', targetId: targetUnit.id, x: targetUnit.x, y: targetUnit.y, amount: 0 });
  } else if (ability.id === 'volley') {
    addLog(state, `${caster.name} looses an Ember Volley at (${target.x + 1},${target.y + 1})!`, 'hit');
    const victims = state.units.filter(
      (u) => u.hp > 0 && u.side !== caster.side
        && manhattan(target.x, target.y, u.x, u.y) <= ability.radius,
    );
    if (victims.length === 0) addLog(state, 'The volley thuds into empty ground.', 'miss');
    for (const victim of victims) {
      strikeOnce(state, caster, victim, { damageBonus: -2 }, events, 'volleys');
    }
    addParticles(state, target.x, target.y, '#ffb74d', 18);
  } else if (ability.id === 'pierce' && targetUnit) {
    strikeOnce(state, caster, targetUnit, { pierce: true }, events, 'pierces');
  } else if (ability.id === 'dash' && targetUnit) {
    // Land on a free tile beside the target, then strike.
    const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => ({ x: targetUnit.x + dx, y: targetUnit.y + dy }))
      .filter((s) => s.x >= 0 && s.y >= 0 && s.x < 12 && s.y < 8
        && !unitAt(state, s.x, s.y)
        && terrainAt(state.map, s.x, s.y).moveCost !== Infinity)
      .sort((a, b) => manhattan(caster.x, caster.y, a.x, a.y)
        - manhattan(caster.x, caster.y, b.x, b.y));
    if (spots.length > 0) {
      caster.x = spots[0].x;
      caster.y = spots[0].y;
      caster.renderX = caster.x;
      caster.renderY = caster.y;
    }
    addParticles(state, caster.x, caster.y, '#81d4fa', 12);
    strikeOnce(state, caster, targetUnit, { halfDef: true }, events, 'dash-strikes');
  } else if ((ability.id === 'slam' || ability.id === 'hex') && targetUnit) {
    strikeOnce(state, caster, targetUnit,
      { pierce: ability.id === 'slam', halfDef: ability.id === 'hex' },
      events, ability.id === 'slam' ? 'slams' : 'hexes');
  }
  return events;
}

export { ABILITIES };
