// Emberfall Tactics — enemy decision making.
// Scores every reachable destination × every target in range from it:
// expected damage, kill bonus, counter risk, terrain safety, and how
// much the move pressures the heroes (or guards the objective).

import { CLASSES, abilityOf } from './config.js';
import { terrainAt } from './map.js';
import { reachableTiles, targetsFrom, manhattan } from './pathfinding.js';
import { forecastAttack } from './combat.js';
import { livingUnits } from './state.js';

function destinationSafety(state, unit, x, y) {
  const terrain = terrainAt(state.map, x, y);
  return terrain.defense * 1.6 + terrain.evade * 0.06;
}

function nearestHeroDistance(state, x, y) {
  const heroes = livingUnits(state, 'player');
  if (heroes.length === 0) return 99;
  return Math.min(...heroes.map((h) => manhattan(x, y, h.x, h.y)));
}

function scoreAttack(state, unit, dest, target) {
  // Forecast as if the unit already stood on dest (terrain bonuses follow).
  const saved = { x: unit.x, y: unit.y };
  unit.x = dest.x;
  unit.y = dest.y;
  const forecast = forecastAttack(state, unit, target);
  unit.x = saved.x;
  unit.y = saved.y;

  let score = (forecast.damage * forecast.hit) / 10;
  if (forecast.lethal) score += 26; // secure the kill
  score += (1 - target.hp / target.maxHp) * 7; // focus the wounded
  if (target.cls === 'cleric') score += 5; // silence the healer
  if (target.cls === 'mage' || target.cls === 'archer') score += 3;
  score -= (forecast.counterDamage * forecast.counterHit) / 14; // fear counters
  score += destinationSafety(state, unit, dest.x, dest.y);
  if (CLASSES[unit.cls].ranged) score += 2; // prefer shooting from safety
  return { score, forecast };
}

// Returns a plan: { action, destination, path, targetId, reason }
export function chooseEnemyAction(state, unit) {
  const reachable = reachableTiles(state, unit);
  const ability = abilityOf(unit);
  const desperate = unit.hp <= unit.maxHp * 0.3;
  let best = null;

  for (const dest of reachable.values()) {
    const targets = targetsFrom(state, unit, dest.x, dest.y);
    for (const target of targets) {
      const { score, forecast } = scoreAttack(state, unit, dest, target);
      // A ready ability that pierces armor is worth using on tough targets.
      const useAbility = ability && unit.cooldown === 0
        && manhattan(dest.x, dest.y, target.x, target.y) <= ability.range
        && (forecast.damage <= 4 || forecast.lethal);
      const total = score + (useAbility ? 4 : 0) - dest.cost * 0.15;
      if (!best || total > best.score) {
        best = {
          action: useAbility ? 'ability' : 'attack',
          destination: { x: dest.x, y: dest.y },
          path: dest.path,
          targetId: target.id,
          score: total,
          reason: forecast.lethal
            ? `${unit.name} moves in for the kill on ${target.name}.`
            : `${unit.name} targets ${target.name} (${forecast.damage} dmg, ${forecast.hit}% hit).`,
        };
      }
    }
  }

  // A badly hurt hexer/bowman with no kill available falls back to cover.
  if (desperate && CLASSES[unit.cls].ranged && (!best || best.score < 30)) {
    let retreat = null;
    for (const dest of reachable.values()) {
      const score = nearestHeroDistance(state, dest.x, dest.y) * 3
        + destinationSafety(state, unit, dest.x, dest.y) * 2;
      if (!retreat || score > retreat.score) {
        retreat = {
          action: 'retreat',
          destination: { x: dest.x, y: dest.y },
          path: dest.path,
          targetId: null,
          score,
          reason: `${unit.name} is badly hurt and retreats to cover.`,
        };
      }
    }
    if (retreat) return retreat;
  }

  if (best) return best;

  // No attack available: advance toward the nearest hero, preferring cover.
  // On the seize map, one defender camps the fort gate instead of charging.
  const objective = state.map.objective;
  let advance = null;
  for (const dest of reachable.values()) {
    let score = -nearestHeroDistance(state, dest.x, dest.y) * 3
      + destinationSafety(state, unit, dest.x, dest.y)
      - dest.cost * 0.2;
    if (objective.type === 'seize' && unit.cls === 'brute') {
      score = -manhattan(dest.x, dest.y, objective.tile.x, objective.tile.y) * 5
        + destinationSafety(state, unit, dest.x, dest.y);
    }
    if (!advance || score > advance.score) {
      advance = {
        action: 'advance',
        destination: { x: dest.x, y: dest.y },
        path: dest.path,
        targetId: null,
        score,
        reason: `${unit.name} advances.`,
      };
    }
  }
  return advance || {
    action: 'wait',
    destination: { x: unit.x, y: unit.y },
    path: [{ x: unit.x, y: unit.y }],
    targetId: null,
    score: 0,
    reason: `${unit.name} holds position.`,
  };
}
