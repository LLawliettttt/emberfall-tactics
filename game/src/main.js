// Emberfall Tactics — bootstrap, animation loop, sidebar UI, turn flow.
// Initiative order: each unit activates once per round, fastest first.
// A hero activation is move (optional) + one action: attack, ability, wait.

import { GRID_W, GRID_H, TILE, CLASSES, abilityOf } from './config.js';
import { terrainAt } from './map.js';
import {
  createGameState, startNextBattle, activeUnit, getUnit, unitAt,
  livingUnits, upcomingTurns, advanceQueue, beginActivation,
  checkBattleEnd, addLog, addParticles,
} from './state.js';
import { reachableTiles, attackTiles, targetsFrom, tileKey, manhattan } from './pathfinding.js';
import {
  forecastAttack, resolveAttack, applyAbility, abilityTargetTiles,
  isValidAbilityPick, validAbilityTargets, effectiveAtk, effectiveDef,
  terrainBonusText,
} from './combat.js';
import { chooseEnemyAction } from './ai.js';
import { drawGame } from './render.js';
import { createInput } from './input.js';
import { createAudioEngine } from './audio.js';
import { applyShotScene } from './shots.js';

const canvas = document.getElementById('boardCanvas');
const ctx = canvas.getContext('2d');
const els = {
  battleTitle: document.getElementById('battleTitle'),
  objectiveText: document.getElementById('objectiveText'),
  roundText: document.getElementById('roundText'),
  enemyCount: document.getElementById('enemyCount'),
  phaseText: document.getElementById('phaseText'),
  hintText: document.getElementById('hintText'),
  turnOrder: document.getElementById('turnOrder'),
  unitCard: document.getElementById('unitCard'),
  forecastPanel: document.getElementById('forecastPanel'),
  battleLog: document.getElementById('battleLog'),
  attackBtn: document.getElementById('attackBtn'),
  abilityBtn: document.getElementById('abilityBtn'),
  waitBtn: document.getElementById('waitBtn'),
  endTurnBtn: document.getElementById('endTurnBtn'),
  undoBtn: document.getElementById('undoBtn'),
  muteBtn: document.getElementById('muteBtn'),
  nextBtn: document.getElementById('nextBtn'),
  restartBtn: document.getElementById('restartBtn'),
};

const audio = createAudioEngine();
let state = null;
let shotMode = false;
let animating = false;
let pendingTargetId = null;
let hoverTile = null;
let lastSide = null;
let activationToken = 0;
let overlays = { reachable: null, attack: null, ability: null };

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isPlayerTurn = () => {
  const unit = activeUnit(state);
  return Boolean(unit && unit.side === 'player' && !state.winner);
};

// --- Overlays --------------------------------------------------------------

function computeOverlays() {
  overlays = { reachable: null, attack: null, ability: null };
  const unit = activeUnit(state);
  if (!unit || state.winner) return;
  if (unit.side !== 'player' && !shotMode) return;
  if (state.mode === 'move' || state.showBothRanges) {
    overlays.reachable = reachableTiles(state, unit);
  }
  if (state.mode === 'action' || state.mode === 'target-attack' || state.showBothRanges) {
    overlays.attack = attackTiles(state, unit);
  }
  if (state.mode === 'target-ability') {
    overlays.ability = abilityTargetTiles(state, unit);
  }
}

function currentPathPreview() {
  const unit = activeUnit(state);
  if (!unit || state.mode !== 'move' || !overlays.reachable) return null;
  const tile = hoverTile || state.cursor;
  if (!tile) return null;
  const node = overlays.reachable.get(tileKey(tile.x, tile.y));
  return node && node.path.length > 1 ? node.path : null;
}

// --- Sidebar ---------------------------------------------------------------

function forecastTarget() {
  const unit = activeUnit(state);
  if (!unit) return null;
  const tile = hoverTile || state.cursor;
  if (tile) {
    const hovered = unitAt(state, tile.x, tile.y);
    if (hovered && hovered.side !== unit.side) return hovered;
  }
  const remembered = getUnit(state, state.forecastTargetId);
  return remembered && remembered.hp > 0 ? remembered : null;
}

function renderForecast() {
  const unit = activeUnit(state);
  if (!unit) {
    els.forecastPanel.innerHTML = '<span class="fc-hint">No active unit.</span>';
    return;
  }
  const ability = abilityOf(unit);

  if (state.mode === 'target-ability' && ability) {
    const tile = hoverTile || state.cursor;
    if (ability.id === 'volley' && tile) {
      const victims = livingUnits(state, 'enemy')
        .filter((e) => manhattan(tile.x, tile.y, e.x, e.y) <= ability.radius);
      const lines = victims.map((victim) => {
        const f = forecastAttack(state, unit, victim, { damageBonus: -2, noCounter: true });
        return `${victim.name}: <span class="fc-big">${f.damage} dmg</span> · ${f.hit}% hit`
          + (f.lethal ? '<span class="fc-lethal">WILL DEFEAT</span>' : '');
      });
      els.forecastPanel.innerHTML =
        `<div class="fc-title">★ ${ability.name} — tile (${tile.x + 1},${tile.y + 1})</div>`
        + (lines.length ? lines.join('<br>') : '<span class="fc-hint">No enemies in the cross. Pick a clustered knot.</span>')
        + '<div class="fc-hint">Click to loose the volley · Esc to cancel</div>';
      return;
    }
    const target = tile ? unitAt(state, tile.x, tile.y) : null;
    if (target && isValidAbilityPick(state, unit, target.x, target.y)) {
      let detail = '';
      if (ability.id === 'mend') detail = `Heal ${Math.min(16, target.maxHp - target.hp)} HP and grant +2 ATK.`;
      else if (ability.id === 'aegis') detail = '+4 DEF until their next activation ends.';
      else {
        const f = forecastAttack(state, unit, target, {
          pierce: ability.id === 'pierce', halfDef: ability.id === 'dash', noCounter: true,
        });
        detail = `<span class="fc-big">${f.damage} dmg</span> · ${f.hit}% hit · ${f.crit}% crit`
          + (f.lethal ? '<span class="fc-lethal">WILL DEFEAT</span>' : '');
      }
      els.forecastPanel.innerHTML =
        `<div class="fc-title">★ ${ability.name} → ${target.name}</div>${detail}`
        + '<div class="fc-hint">Click to confirm · Esc to cancel</div>';
      return;
    }
    els.forecastPanel.innerHTML =
      `<div class="fc-title">★ ${ability.name}</div>${ability.desc}`
      + '<div class="fc-hint">Gold tiles are in range. Click a valid target.</div>';
    return;
  }

  const target = forecastTarget();
  if (!target) {
    els.forecastPanel.innerHTML =
      '<span class="fc-hint">Hover an enemy to preview damage, hit chance, crit and counter before you commit.</span>';
    return;
  }
  const f = forecastAttack(state, unit, target);
  const inRange = targetsFrom(state, unit).some((t) => t.id === target.id);
  els.forecastPanel.innerHTML =
    `<div class="fc-title">${unit.name} → ${target.name} (${target.hp}/${target.maxHp} HP)</div>`
    + `<span class="fc-big">${f.damage} dmg</span> · ${f.hit}% hit · ${f.crit}% crit`
    + (f.lethal ? '<span class="fc-lethal">WILL DEFEAT</span>' : '')
    + (f.counterDamage > 0
      ? `<div class="fc-counter">Counter: ${f.counterDamage} dmg · ${f.counterHit}% hit</div>`
      : '<div class="fc-counter">No counter from this range.</div>')
    + `<div class="fc-terrain">${target.name} on ${f.defenderTerrain}</div>`
    + `<div class="fc-hint">${inRange
      ? (pendingTargetId === target.id ? 'Click again to strike!' : 'Click the enemy to lock this forecast, click again to strike.')
      : 'Out of weapon range from here — move closer or use an ability.'}</div>`;
}

function renderUnitCard() {
  const unit = getUnit(state, state.selectedId) || activeUnit(state);
  if (!unit) {
    els.unitCard.innerHTML = '';
    return;
  }
  const def = CLASSES[unit.cls];
  const ability = abilityOf(unit);
  const terrain = terrainAt(state.map, unit.x, unit.y);
  const status = [
    unit.shieldTurns > 0 ? '🛡 Aegis +4 DEF' : '',
    unit.atkBuff > 0 ? `✦ +${unit.atkBuff} ATK` : '',
    unit.boss ? '👑 BOSS' : '',
  ].filter(Boolean).join(' · ');
  els.unitCard.innerHTML =
    `<div class="unit-head"><span class="unit-name">${unit.name}</span>`
    + `<span class="unit-class">${def.name} · ${unit.side === 'player' ? 'Hero' : 'Enemy'} · ${unit.hp}/${unit.maxHp} HP</span></div>`
    + `<div class="unit-hpbar"><div style="width:${Math.max(0, (unit.hp / unit.maxHp) * 100)}%"></div></div>`
    + '<div class="stat-grid">'
    + `<div><span>ATK</span> <b>${effectiveAtk(state, unit)}</b></div>`
    + `<div><span>DEF</span> <b>${effectiveDef(state, unit)}</b></div>`
    + `<div><span>SPD</span> <b>${def.spd}</b></div>`
    + `<div><span>MOVE</span> <b>${def.move}</b></div>`
    + `<div><span>RANGE</span> <b>${def.rangeMin}–${def.rangeMax}${def.ranged && terrain.name === 'Ashen Hill' ? '+1 hill' : ''}</b></div>`
    + `<div><span>TILE</span> <b>${unit.x + 1},${unit.y + 1}</b></div>`
    + '</div>'
    + `<div class="unit-terrain">⛰ ${terrainBonusText(state, unit)} — ${terrain.desc}</div>`
    + (ability
      ? `<div class="unit-ability"><b>★ ${ability.name}</b> ${unit.cooldown > 0 ? `(ready in ${unit.cooldown})` : '(ready)'} — ${ability.desc}</div>`
      : `<div class="unit-ability">${def.desc}</div>`)
    + (status ? `<div class="unit-status">${status}</div>` : '');
}

function renderTurnOrder() {
  els.turnOrder.innerHTML = upcomingTurns(state, 8).map((unit, index) => {
    const def = CLASSES[unit.cls];
    return `<span class="turn-chip ${unit.side}${index === 0 && !state.winner ? ' active' : ''}" title="${unit.name} — ${def.name}, SPD ${def.spd}">`
      + `<span class="chip-icon">${def.icon}</span>${unit.name}<span class="chip-spd">${def.spd}</span></span>`;
  }).join('');
}

function hintForMode() {
  const unit = activeUnit(state);
  if (state.winner === 'player') {
    return state.campaignWon
      ? 'Campaign complete — Emberfall is free. Restart to play again.'
      : 'Victory! Heroes mend 60% of missing HP before the next battle.';
  }
  if (state.winner === 'enemy') return 'Defeat. Restart the campaign and use terrain, Aegis and volleys.';
  if (!unit) return '';
  if (unit.side === 'enemy') return `${unit.name} is acting — watch the log for why attacks hit or miss.`;
  switch (state.mode) {
    case 'move': return `${unit.name}: click a blue tile to move (path preview shows the route), click ${unit.name} to stay, or click an enemy in red range.`;
    case 'action': return `${unit.name}: hover an enemy for the forecast, then Attack, use ★ ability, or Wait. U undoes the move.`;
    case 'target-attack': return 'Click the locked enemy again to strike, another enemy to switch, Esc to cancel.';
    case 'target-ability': return 'Gold tiles are ability range. Click a valid target to confirm, Esc to cancel.';
    default: return '';
  }
}

function refreshUI() {
  computeOverlays();
  const unit = activeUnit(state);
  els.battleTitle.textContent = state.map.title;
  els.objectiveText.textContent = state.winner === 'player'
    ? 'Objective complete ✓'
    : state.map.objective.text;
  els.roundText.textContent = `Round ${state.round}`;
  els.enemyCount.textContent = `Enemies left: ${livingUnits(state, 'enemy').length}`;
  const phase = state.winner
    ? (state.winner === 'player' ? 'Victory' : 'Defeat')
    : unit && unit.side === 'enemy' ? 'Enemy phase' : 'Your move';
  els.phaseText.textContent = unit && !state.winner ? `${phase} — ${unit.name}` : phase;
  els.phaseText.classList.toggle('enemy', Boolean(unit && unit.side === 'enemy' && !state.winner));
  els.hintText.textContent = hintForMode();

  renderTurnOrder();
  renderUnitCard();
  renderForecast();
  els.battleLog.innerHTML = state.log.slice(-7)
    .map((entry) => `<li class="${entry.kind}">${entry.text}</li>`).join('');

  const playerTurn = isPlayerTurn() && !animating;
  const ability = unit ? abilityOf(unit) : null;
  const targets = unit && unit.side === 'player' ? targetsFrom(state, unit) : [];
  els.attackBtn.disabled = !(playerTurn && targets.length > 0 && state.mode !== 'target-ability');
  els.attackBtn.innerHTML = `⚔ Attack${targets.length ? ` (${targets.length})` : ''} <kbd>F</kbd>`;
  els.abilityBtn.disabled = !(playerTurn && ability && unit.cooldown === 0
    && validAbilityTargets(state, unit).length > 0);
  els.abilityBtn.innerHTML = ability
    ? `★ ${ability.name}${unit.cooldown > 0 ? ` (${unit.cooldown})` : ''} <kbd>1</kbd>`
    : '★ No ability';
  els.waitBtn.disabled = !playerTurn;
  els.endTurnBtn.disabled = !playerTurn;
  els.undoBtn.disabled = !(playerTurn && state.moved && !state.acted && state.undoSnapshot);
  els.nextBtn.hidden = !(state.winner === 'player' && !state.campaignWon);
  els.restartBtn.textContent = state.campaignWon || state.winner === 'enemy'
    ? 'Restart campaign'
    : 'Restart battle';
}

// --- Animation -------------------------------------------------------------

async function animateAlongPath(unit, path, token) {
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    const started = performance.now();
    const duration = 115;
    await new Promise((resolve) => {
      const step = (now) => {
        const t = Math.min(1, (now - started) / duration);
        unit.renderX = from.x + (to.x - from.x) * t;
        unit.renderY = from.y + (to.y - from.y) * t;
        if (t < 1 && token === activationToken) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    unit.x = to.x;
    unit.y = to.y;
    unit.renderX = to.x;
    unit.renderY = to.y;
  }
}

async function animateStrike(attacker, defender) {
  const def = CLASSES[attacker.cls];
  if (def.ranged) {
    const dx = defender.x - attacker.x;
    const dy = defender.y - attacker.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    state.particles.push({
      x: attacker.x, y: attacker.y - 0.25,
      vx: (dx / dist) * 7, vy: (dy / dist) * 7,
      color: '#ffe082', age: 0, life: dist / 7,
    });
    await wait(Math.min(420, dist * 95));
  } else {
    const started = performance.now();
    const duration = 260;
    await new Promise((resolve) => {
      const step = (now) => {
        const t = Math.min(1, (now - started) / duration);
        const lunge = Math.sin(t * Math.PI) * 0.34;
        attacker.renderX = attacker.x + Math.sign(defender.x - attacker.x) * lunge;
        attacker.renderY = attacker.y + Math.sign(defender.y - attacker.y) * lunge;
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    attacker.renderX = attacker.x;
    attacker.renderY = attacker.y;
  }
}

function playEventSounds(events) {
  if (events.some((e) => e.killed)) audio.play('death');
  else if (events.some((e) => e.kind === 'crit')) audio.play('crit');
  else if (events.some((e) => e.kind === 'heal')) audio.play('heal');
  else if (events.some((e) => e.kind === 'shield')) audio.play('shield');
  else if (events.some((e) => e.kind === 'hit')) audio.play('hit');
  else if (events.some((e) => e.kind === 'miss')) audio.play('miss');
}

async function performAttack(attacker, defender, token) {
  animating = true;
  refreshUI();
  await animateStrike(attacker, defender);
  if (token !== activationToken) return;
  const events = resolveAttack(state, attacker, defender);
  playEventSounds(events);
  refreshUI();
  await wait(520);
  animating = false;
}

async function performAbility(caster, tile, token) {
  animating = true;
  refreshUI();
  addParticles(state, caster.x, caster.y, '#ffe082', 10);
  await wait(240);
  if (token !== activationToken) return;
  const events = applyAbility(state, caster, tile);
  playEventSounds(events);
  refreshUI();
  await wait(520);
  animating = false;
}

// --- Turn flow -------------------------------------------------------------

function announceWinner() {
  audio.play(state.winner === 'player' ? 'victory' : 'defeat');
  refreshUI();
}

function finishActivation() {
  pendingTargetId = null;
  if (checkBattleEnd(state)) {
    announceWinner();
    return;
  }
  const { unit, newRound } = advanceQueue(state);
  if (newRound) {
    state.banner = { title: `ROUND ${state.round}`, sub: state.map.objective.text, age: 0 };
    addLog(state, `— Round ${state.round} —`, 'objective');
  }
  if (!unit) {
    refreshUI();
    return;
  }
  for (const line of beginActivation(state, unit)) addLog(state, line, 'heal');
  startActivation();
}

function startActivation() {
  const unit = activeUnit(state);
  if (!unit || state.winner) {
    refreshUI();
    return;
  }
  state.selectedId = unit.id;
  state.cursor = { x: unit.x, y: unit.y };
  if (lastSide && lastSide !== unit.side && !state.banner) {
    state.banner = unit.side === 'enemy'
      ? { title: 'ENEMY PHASE', sub: `${unit.name} acts`, age: 0 }
      : { title: 'YOUR MOVE', sub: `${unit.name} acts`, age: 0 };
  }
  lastSide = unit.side;
  audio.play(unit.side === 'enemy' ? 'enemy' : 'turn');
  refreshUI();
  if (unit.side === 'enemy' && !shotMode) {
    runEnemyTurn(unit, activationToken);
  }
}

async function runEnemyTurn(unit, token) {
  animating = true;
  refreshUI();
  await wait(700);
  if (token !== activationToken || unit.hp <= 0) return;
  const plan = chooseEnemyAction(state, unit);
  addLog(state, plan.reason);
  refreshUI();
  if (plan.path.length > 1) {
    audio.play('move');
    await animateAlongPath(unit, plan.path, token);
    if (token !== activationToken) return;
  }
  const target = getUnit(state, plan.targetId);
  if (target && target.hp > 0 && plan.action === 'attack') {
    await performAttack(unit, target, token);
  } else if (target && target.hp > 0 && plan.action === 'ability') {
    await performAbility(unit, { x: target.x, y: target.y }, token);
  } else {
    await wait(320);
  }
  if (token !== activationToken) return;
  animating = false;
  finishActivation();
}

// --- Player actions --------------------------------------------------------

async function playerMoveTo(unit, node, token) {
  state.undoSnapshot = { x: unit.x, y: unit.y };
  animating = true;
  refreshUI();
  audio.play('move');
  await animateAlongPath(unit, node.path, token);
  if (token !== activationToken) return;
  animating = false;
  state.moved = true;
  state.mode = 'action';
  state.selectedId = unit.id;
  const terrain = terrainAt(state.map, unit.x, unit.y);
  addLog(state, `${unit.name} moves to ${terrain.name} (${unit.x + 1},${unit.y + 1}).`);
  if (checkBattleEnd(state)) {
    announceWinner();
    return;
  }
  refreshUI();
}

async function playerAttack(unit, target, token) {
  state.acted = true;
  pendingTargetId = null;
  await performAttack(unit, target, token);
  if (token !== activationToken) return;
  finishActivation();
}

async function playerAbility(unit, tile, token) {
  state.acted = true;
  pendingTargetId = null;
  await performAbility(unit, tile, token);
  if (token !== activationToken) return;
  finishActivation();
}

function handleClick(tile) {
  audio.unlock();
  if (animating || state.winner || !isPlayerTurn()) return;
  const unit = activeUnit(state);
  const token = activationToken;
  state.cursor = { x: tile.x, y: tile.y };
  const clicked = unitAt(state, tile.x, tile.y);

  if (state.mode === 'target-ability') {
    if (isValidAbilityPick(state, unit, tile.x, tile.y)) {
      playerAbility(unit, tile, token);
    } else {
      state.mode = state.moved ? 'action' : 'move';
      refreshUI();
    }
    return;
  }

  // Enemy click: lock forecast first, strike on the second click.
  if (clicked && clicked.side === 'enemy') {
    const inRange = targetsFrom(state, unit).some((t) => t.id === clicked.id);
    state.forecastTargetId = clicked.id;
    state.selectedId = unit.id;
    if (inRange && pendingTargetId === clicked.id) {
      playerAttack(unit, clicked, token);
    } else if (inRange) {
      pendingTargetId = clicked.id;
      state.mode = 'target-attack';
      audio.play('select');
      refreshUI();
    } else {
      pendingTargetId = null;
      refreshUI();
    }
    return;
  }

  if (clicked && clicked.id !== unit.id) {
    state.selectedId = clicked.id; // inspect an ally
    audio.play('select');
    refreshUI();
    return;
  }

  if (state.mode === 'move') {
    if (clicked && clicked.id === unit.id) {
      state.mode = 'action'; // stay in place
      audio.play('select');
      refreshUI();
      return;
    }
    const node = overlays.reachable
      ? overlays.reachable.get(tileKey(tile.x, tile.y))
      : null;
    if (node && node.path.length > 1) {
      pendingTargetId = null;
      playerMoveTo(unit, node, token);
      return;
    }
  }

  state.selectedId = unit.id;
  pendingTargetId = null;
  if (state.mode === 'target-attack') state.mode = state.moved ? 'action' : 'move';
  refreshUI();
}

function endPlayerTurn() {
  if (animating || !isPlayerTurn()) return;
  const unit = activeUnit(state);
  addLog(state, `${unit.name} waits.`);
  state.acted = true;
  finishActivation();
}

function undoMove() {
  if (animating || !isPlayerTurn() || !state.moved || state.acted || !state.undoSnapshot) return;
  const unit = activeUnit(state);
  unit.x = state.undoSnapshot.x;
  unit.y = state.undoSnapshot.y;
  unit.renderX = unit.x;
  unit.renderY = unit.y;
  state.moved = false;
  state.mode = 'move';
  state.undoSnapshot = null;
  pendingTargetId = null;
  addLog(state, `${unit.name} takes the move back.`);
  audio.play('select');
  refreshUI();
}

function cycleTargets() {
  if (!isPlayerTurn() || animating) return;
  const unit = activeUnit(state);
  const pool = state.mode === 'target-ability'
    ? validAbilityTargets(state, unit).filter((t) => t.id != null)
    : targetsFrom(state, unit);
  if (pool.length === 0) return;
  const currentIndex = pool.findIndex((t) => t.id === pendingTargetId);
  const next = pool[(currentIndex + 1) % pool.length];
  pendingTargetId = next.id;
  state.forecastTargetId = next.id;
  state.cursor = { x: next.x, y: next.y };
  hoverTile = null;
  if (state.mode !== 'target-ability') state.mode = 'target-attack';
  audio.play('select');
  refreshUI();
}

function handleKey(action) {
  audio.unlock();
  if (action === 'mute') {
    els.muteBtn.innerHTML = `Sound: ${audio.toggleMute() ? 'off' : 'on'} <kbd>M</kbd>`;
    return;
  }
  if (animating) return;
  const cursorMoves = {
    'cursor-up': [0, -1], 'cursor-down': [0, 1],
    'cursor-left': [-1, 0], 'cursor-right': [1, 0],
  };
  if (cursorMoves[action]) {
    const [dx, dy] = cursorMoves[action];
    state.cursor = {
      x: Math.max(0, Math.min(GRID_W - 1, state.cursor.x + dx)),
      y: Math.max(0, Math.min(GRID_H - 1, state.cursor.y + dy)),
    };
    hoverTile = null;
    const hovered = unitAt(state, state.cursor.x, state.cursor.y);
    const unit = activeUnit(state);
    if (hovered && unit && hovered.side !== unit.side) state.forecastTargetId = hovered.id;
    refreshUI();
    return;
  }
  switch (action) {
    case 'confirm':
      handleClick({ ...state.cursor });
      break;
    case 'cancel':
      pendingTargetId = null;
      if (isPlayerTurn()) {
        state.mode = state.moved ? 'action' : 'move';
        state.selectedId = state.activeId;
      }
      refreshUI();
      break;
    case 'end-turn':
    case 'wait':
      endPlayerTurn();
      break;
    case 'undo':
      undoMove();
      break;
    case 'cycle-target':
      cycleTargets();
      break;
    case 'attack-mode':
      if (isPlayerTurn()) {
        const targets = targetsFrom(state, activeUnit(state));
        if (targets.length > 0) {
          state.mode = 'target-attack';
          pendingTargetId = targets[0].id;
          state.forecastTargetId = targets[0].id;
          state.cursor = { x: targets[0].x, y: targets[0].y };
          refreshUI();
        }
      }
      break;
    case 'ability':
      if (isPlayerTurn() && !els.abilityBtn.disabled) {
        state.mode = 'target-ability';
        pendingTargetId = null;
        audio.play('select');
        refreshUI();
      }
      break;
    default:
      break;
  }
}

// --- Wiring ----------------------------------------------------------------

createInput(canvas, {
  onHover(tile) {
    hoverTile = tile;
    state.hover = tile;
    if (tile) {
      const unit = activeUnit(state);
      const hovered = unitAt(state, tile.x, tile.y);
      if (unit && hovered && hovered.side !== unit.side) {
        state.forecastTargetId = hovered.id;
      }
    }
    refreshUI();
  },
  onClick: handleClick,
  onKey: handleKey,
});

els.attackBtn.addEventListener('click', () => handleKey('attack-mode'));
els.abilityBtn.addEventListener('click', () => handleKey('ability'));
els.waitBtn.addEventListener('click', endPlayerTurn);
els.endTurnBtn.addEventListener('click', endPlayerTurn);
els.undoBtn.addEventListener('click', undoMove);
els.muteBtn.addEventListener('click', () => handleKey('mute'));
els.nextBtn.addEventListener('click', () => {
  activationToken += 1;
  animating = false;
  pendingTargetId = null;
  lastSide = null;
  state = startNextBattle(state);
  state.banner = { title: state.map.title.split('—')[0].trim().toUpperCase(), sub: state.map.objective.text, age: 0 };
  audio.play('turn');
  startActivation();
});
els.restartBtn.addEventListener('click', () => {
  activationToken += 1;
  animating = false;
  pendingTargetId = null;
  lastSide = null;
  shotMode = false;
  const restartCampaign = state.campaignWon || state.winner === 'enemy';
  state = createGameState(restartCampaign ? 0 : state.battleIndex, null, 1);
  state.banner = { title: state.map.title.split('—')[0].trim().toUpperCase(), sub: state.map.objective.text, age: 0 };
  startActivation();
});

// --- Render loop -----------------------------------------------------------

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = GRID_W * TILE * dpr;
  canvas.height = GRID_H * TILE * dpr;
  return dpr;
}
let pixelRatio = fitCanvas();
window.addEventListener('resize', () => { pixelRatio = fitCanvas(); });

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  for (const floater of state.floaters) floater.age += dt;
  state.floaters = state.floaters.filter((f) => f.age < f.life);
  for (const particle of state.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 2.2 * dt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);
  for (const unit of state.units) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 2.4);
  }
  if (state.banner) {
    state.banner.age += dt;
    if (!state.winner && !shotMode && state.banner.age > 1.7) state.banner = null;
  }
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawGame(ctx, state, {
    reachable: overlays.reachable,
    attack: overlays.attack,
    ability: overlays.ability,
    path: currentPathPreview(),
    hover: hoverTile,
    cursor: state.cursor,
    targetId: pendingTargetId || state.forecastTargetId,
    time: now / 1000,
  });
  requestAnimationFrame(frame);
}

// --- Boot ------------------------------------------------------------------

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 1;
const shot = params.get('shot');
const shotState = shot ? applyShotScene(shot) : null;
if (shotState) {
  state = shotState;
  shotMode = true;
  hoverTile = state.hover;
  refreshUI();
} else {
  state = createGameState(0, null, seed);
  state.banner = { title: 'BATTLE I', sub: state.map.objective.text, age: 0 };
  startActivation();
}
requestAnimationFrame(frame);
