// Emberfall Tactics — Dijkstra movement range and attack-range tiles.

import { GRID_W, GRID_H, CLASSES } from './config.js';
import { isInside, isPassable, terrainAt, terrainKeyAt } from './map.js';
import { unitAt } from './state.js';

export function tileKey(x, y) {
  return `${x},${y}`;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Every tile the unit can end its move on, with the cheapest path to it.
// Terrain costs apply; enemy units block passage entirely, allies may be
// passed through but not stopped on. The start tile is included (cost 0).
export function reachableTiles(state, unit) {
  const movePoints = CLASSES[unit.cls].move;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(tileKey(unit.x, unit.y), start);
  const frontier = [start];

  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const current = frontier.shift();
    if (best.get(tileKey(current.x, current.y)).cost < current.cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!isPassable(state.map, nx, ny)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // enemies block
      const cost = current.cost + terrainAt(state.map, nx, ny).moveCost;
      if (cost > movePoints) continue;
      const key = tileKey(nx, ny);
      const known = best.get(key);
      if (known && known.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...current.path, { x: nx, y: ny }] };
      best.set(key, node);
      frontier.push(node);
    }
  }

  // Cannot stop on a tile another living unit occupies (start tile exempt).
  for (const [key, node] of [...best.entries()]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(key);
  }
  return best;
}

// Weapon range from a given tile. Ranged units on a hill reach one farther.
export function effectiveRange(state, unit, fromX = unit.x, fromY = unit.y) {
  const def = CLASSES[unit.cls];
  const hillBonus = def.ranged && terrainKeyAt(state.map, fromX, fromY) === 'hill' ? 1 : 0;
  return { min: def.rangeMin, max: def.rangeMax + hillBonus, hillBonus };
}

export function inWeaponRange(state, unit, fromX, fromY, targetX, targetY) {
  const range = effectiveRange(state, unit, fromX, fromY);
  const dist = manhattan(fromX, fromY, targetX, targetY);
  return dist >= range.min && dist <= range.max;
}

// All tiles the unit could strike from (fromX, fromY) — for the red overlay.
export function attackTiles(state, unit, fromX = unit.x, fromY = unit.y) {
  const range = effectiveRange(state, unit, fromX, fromY);
  const tiles = new Map();
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      if (!isInside(x, y)) continue;
      const dist = manhattan(fromX, fromY, x, y);
      if (dist >= range.min && dist <= range.max) {
        tiles.set(tileKey(x, y), { x, y });
      }
    }
  }
  return tiles;
}

// Living opponents the unit could attack standing on (fromX, fromY).
export function targetsFrom(state, unit, fromX = unit.x, fromY = unit.y) {
  return state.units.filter(
    (other) => other.hp > 0
      && other.side !== unit.side
      && inWeaponRange(state, unit, fromX, fromY, other.x, other.y),
  );
}
