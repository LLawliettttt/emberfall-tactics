// Emberfall Tactics — canvas rendering.
// Procedural terrain, big readable class silhouettes, translucent range
// overlays that never hide the board, floating combat text and particles.

import { GRID_W, GRID_H, TILE, CLASSES } from './config.js';
import { terrainKeyAt, terrainAt } from './map.js';
import { tileKey } from './pathfinding.js';

// Deterministic per-tile jitter so decoration is stable between frames.
function tileNoise(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function drawTerrainTile(ctx, state, x, y, time) {
  const key = terrainKeyAt(state.map, x, y);
  const terrain = terrainAt(state.map, x, y);
  const px = x * TILE;
  const py = y * TILE;
  ctx.fillStyle = (x + y) % 2 === 0 ? terrain.color : terrain.dark;
  ctx.fillRect(px, py, TILE, TILE);

  if (key === 'plain') {
    ctx.strokeStyle = 'rgba(60,50,20,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + tileNoise(x, y, i) * (TILE - 20);
      const gy = py + TILE - 10 - tileNoise(y, x, i) * 14;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 9);
      ctx.moveTo(gx + 4, gy);
      ctx.lineTo(gx + 7, gy - 8);
      ctx.stroke();
    }
  } else if (key === 'forest') {
    for (let i = 0; i < 3; i++) {
      const tx = px + 16 + tileNoise(x, y, i + 3) * (TILE - 32);
      const ty = py + 22 + tileNoise(y, x, i + 5) * (TILE - 34);
      const s = 0.85 + tileNoise(x, y, i + 8) * 0.4;
      ctx.fillStyle = '#4a3520';
      ctx.fillRect(tx - 2.5 * s, ty + 8 * s, 5 * s, 10 * s);
      ctx.fillStyle = i === 1 ? '#2f4d2a' : '#37592f';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 20 * s);
      ctx.lineTo(tx - 13 * s, ty + 10 * s);
      ctx.lineTo(tx + 13 * s, ty + 10 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,170,80,0.5)';
      ctx.beginPath();
      ctx.arc(tx + 5 * s, ty - 4 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (key === 'hill') {
    ctx.strokeStyle = 'rgba(70,48,24,0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const inset = 8 + i * 11;
      ctx.beginPath();
      ctx.arc(px + TILE / 2, py + TILE - 6, TILE / 2 - inset + 8, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2 - 9, py + 20);
    ctx.lineTo(px + TILE / 2, py + 8);
    ctx.lineTo(px + TILE / 2 + 9, py + 20);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'water') {
    ctx.strokeStyle = 'rgba(190,230,245,0.55)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 20 + Math.sin(time * 1.6 + x + i) * 2;
      ctx.beginPath();
      for (let wx = 6; wx <= TILE - 6; wx += 6) {
        const yy = wy + Math.sin((wx / TILE) * Math.PI * 2 + time * 2 + i) * 2.5;
        if (wx === 6) ctx.moveTo(px + wx, yy);
        else ctx.lineTo(px + wx, yy);
      }
      ctx.stroke();
    }
  } else if (key === 'fort') {
    ctx.fillStyle = '#8d8478';
    ctx.fillRect(px + 7, py + 18, TILE - 14, TILE - 24);
    ctx.fillStyle = '#6d6459';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 9 + i * 15, py + 9, 10, 12);
    ctx.fillStyle = '#4c443b';
    ctx.fillRect(px + TILE / 2 - 8, py + TILE - 30, 16, 24);
    ctx.fillStyle = '#c9b896';
    ctx.fillRect(px + 13, py + 28, 7, 10);
    ctx.fillRect(px + TILE - 20, py + 28, 7, 10);
  } else if (key === 'ruins') {
    ctx.fillStyle = '#9a8d7a';
    const pillars = [[14, 30], [34, 18], [52, 36]];
    for (const [ox, h] of pillars) {
      ctx.fillRect(px + ox, py + TILE - 10 - h, 9, h);
      ctx.fillRect(px + ox - 2, py + TILE - 13 - h, 13, 5);
    }
    ctx.fillStyle = 'rgba(40,34,26,0.5)';
    ctx.fillRect(px + 10, py + TILE - 12, TILE - 20, 5);
  }

  // Terrain bonus tag in the corner — readable at thumbnail size.
  if (terrain.defense > 0 || terrain.evade > 0) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(20,16,10,0.55)';
    const label = `+${terrain.defense}D ${terrain.evade ? `+${terrain.evade}E` : ''}`.trim();
    ctx.fillRect(px + 3, py + 3, ctx.measureText(label).width + 7, 15);
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText(label, px + 6, py + 14.5);
  }
}

function drawOverlayTiles(ctx, tiles, fill, stroke) {
  if (!tiles) return;
  for (const tile of tiles.values()) {
    const px = tile.x * TILE;
    const py = tile.y * TILE;
    ctx.fillStyle = fill;
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
  }
}

function drawPathPreview(ctx, path) {
  if (!path || path.length < 2) return;
  ctx.strokeStyle = 'rgba(255,241,180,0.95)';
  ctx.fillStyle = 'rgba(255,241,180,0.95)';
  ctx.lineWidth = 4;
  ctx.setLineDash([2, 7]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  path.forEach((step, i) => {
    const cx = step.x * TILE + TILE / 2;
    const cy = step.y * TILE + TILE / 2;
    if (i === 0) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const last = path[path.length - 1];
  const prev = path[path.length - 2];
  const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
  const tipX = last.x * TILE + TILE / 2;
  const tipY = last.y * TILE + TILE / 2;
  ctx.beginPath();
  ctx.moveTo(tipX + Math.cos(angle) * 13, tipY + Math.sin(angle) * 13);
  ctx.lineTo(tipX + Math.cos(angle + 2.5) * 11, tipY + Math.sin(angle + 2.5) * 11);
  ctx.lineTo(tipX + Math.cos(angle - 2.5) * 11, tipY + Math.sin(angle - 2.5) * 11);
  ctx.closePath();
  ctx.fill();
}

function drawObjectiveMarker(ctx, state, time) {
  const objective = state.map.objective;
  if (objective.type !== 'seize' || state.winner) return;
  const { x, y } = objective.tile;
  const px = x * TILE;
  const py = y * TILE;
  const pulse = 0.55 + Math.sin(time * 3.2) * 0.3;
  ctx.strokeStyle = `rgba(255,213,79,${pulse})`;
  ctx.lineWidth = 4;
  ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
  // Banner flag above the gate.
  ctx.strokeStyle = '#3a2c18';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px + TILE / 2, py + 26);
  ctx.lineTo(px + TILE / 2, py + 4);
  ctx.stroke();
  ctx.fillStyle = '#ffb300';
  ctx.beginPath();
  ctx.moveTo(px + TILE / 2, py + 4);
  ctx.lineTo(px + TILE / 2 + 18, py + 10);
  ctx.lineTo(px + TILE / 2, py + 17);
  ctx.closePath();
  ctx.fill();
}

// One distinct silhouette per class — sword+shield, bow, staff, horse,
// cross, axe, hood, horns. Drawn big so classes read in a thumbnail.
function drawUnitShape(ctx, unit, cx, cy, time) {
  const def = CLASSES[unit.cls];
  const bob = Math.sin(time * 2.4 + unit.id * 1.7) * 1.6;
  const y = cy + bob;
  const big = unit.boss ? 1.22 : 1;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(big, big);
  ctx.lineJoin = 'round';

  const robe = (color, accent) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(15, 20);
    ctx.lineTo(-15, 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(-15, 13, 30, 6);
  };
  const head = (skin = '#e8b98d') => {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -24, 8.5, 0, Math.PI * 2);
    ctx.fill();
  };
  const staff = (orbColor) => {
    ctx.strokeStyle = '#5a4028';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(15, 20);
    ctx.lineTo(19, -26);
    ctx.stroke();
    ctx.fillStyle = orbColor;
    ctx.beginPath();
    ctx.arc(19.5, -30, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(17.5, -32, 2, 0, Math.PI * 2);
    ctx.fill();
  };
  const bow = (color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(13, -4, 19, -1.25, 1.25);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)';
    ctx.lineWidth = 1.6;
    const topX = 13 + Math.cos(-1.25) * 19;
    const topY = -4 + Math.sin(-1.25) * 19;
    const botX = 13 + Math.cos(1.25) * 19;
    const botY = -4 + Math.sin(1.25) * 19;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.lineTo(botX, botY);
    ctx.stroke();
    ctx.strokeStyle = '#d8c9a3';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(26, -4);
    ctx.stroke();
  };

  switch (def.silhouette) {
    case 'knight': {
      ctx.fillStyle = def.color;
      ctx.fillRect(-13, -16, 26, 34);
      ctx.fillStyle = def.accent;
      ctx.fillRect(-13, 4, 26, 6);
      head('#d9d9d9');
      ctx.fillStyle = '#b03a2e';
      ctx.fillRect(-2.5, -40, 5, 11); // plume
      // Tower shield with ember sigil.
      ctx.fillStyle = '#8a6a35';
      ctx.beginPath();
      ctx.moveTo(-24, -14);
      ctx.lineTo(-8, -14);
      ctx.lineTo(-8, 8);
      ctx.lineTo(-16, 20);
      ctx.lineTo(-24, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffb300';
      ctx.beginPath();
      ctx.arc(-16, -2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      // Sword.
      ctx.strokeStyle = '#e8edf2';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(14, 8);
      ctx.lineTo(25, -22);
      ctx.stroke();
      break;
    }
    case 'archer': {
      robe(def.color, def.accent);
      head();
      ctx.fillStyle = def.accent;
      ctx.beginPath();
      ctx.arc(0, -26, 9.5, Math.PI, Math.PI * 2);
      ctx.fill();
      bow('#6b4a2a');
      break;
    }
    case 'mage': {
      robe(def.color, def.accent);
      head();
      ctx.fillStyle = def.accent;
      ctx.beginPath(); // pointed hat
      ctx.moveTo(-12, -28);
      ctx.lineTo(3, -48);
      ctx.lineTo(12, -28);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-14, -30, 28, 5);
      staff('#ff7043');
      break;
    }
    case 'lancer': {
      // Horse body, neck, legs, tail.
      ctx.fillStyle = '#8a6844';
      ctx.beginPath();
      ctx.ellipse(-2, 8, 21, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.lineTo(24, -14);
      ctx.lineTo(30, -8);
      ctx.lineTo(18, 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6e5233';
      ctx.lineWidth = 4.5;
      for (const lx of [-16, -8, 8, 15]) {
        ctx.beginPath();
        ctx.moveTo(lx, 14);
        ctx.lineTo(lx + (lx < 0 ? -3 : 3), 24);
        ctx.stroke();
      }
      ctx.strokeStyle = '#4a3520';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-22, 2);
      ctx.quadraticCurveTo(-30, 12, -26, 22);
      ctx.stroke();
      // Rider + couched lance.
      ctx.fillStyle = def.color;
      ctx.fillRect(-8, -18, 14, 18);
      head();
      ctx.strokeStyle = '#e8edf2';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-14, -8);
      ctx.lineTo(32, -16);
      ctx.stroke();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(6, -14);
      ctx.lineTo(18, -15);
      ctx.lineTo(7, -5);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'cleric': {
      robe(def.color, def.accent);
      head();
      ctx.strokeStyle = def.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -36, 6, 0, Math.PI * 2);
      ctx.stroke();
      staff('#ffe082');
      ctx.strokeStyle = '#b08a3e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 4);
      ctx.moveTo(-6, -8);
      ctx.lineTo(6, -8);
      ctx.stroke();
      break;
    }
    case 'raider': {
      ctx.fillStyle = def.color;
      ctx.fillRect(-13, -14, 26, 32);
      ctx.fillStyle = def.accent;
      ctx.fillRect(-13, 6, 26, 7);
      head('#d99a6c');
      ctx.fillStyle = '#3a2a20';
      ctx.fillRect(-9, -34, 18, 7);
      // Big axe.
      ctx.strokeStyle = '#5a4028';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(12, 14);
      ctx.lineTo(24, -20);
      ctx.stroke();
      ctx.fillStyle = '#c7ccd4';
      ctx.beginPath();
      ctx.moveTo(24, -24);
      ctx.quadraticCurveTo(38, -14, 30, -2);
      ctx.lineTo(22, -8);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'bowman': {
      robe(def.color, def.accent);
      head('#c98f5f');
      ctx.fillStyle = def.accent;
      ctx.beginPath();
      ctx.arc(0, -25, 11, Math.PI * 0.9, Math.PI * 2.1);
      ctx.lineTo(9, -16);
      ctx.lineTo(-9, -16);
      ctx.closePath();
      ctx.fill();
      bow('#4a3520');
      break;
    }
    case 'hexer': {
      robe(def.color, def.accent);
      head('#d8c8e8');
      ctx.fillStyle = def.accent;
      ctx.beginPath();
      ctx.moveTo(-13, -27);
      ctx.lineTo(-4, -44);
      ctx.lineTo(6, -30);
      ctx.lineTo(13, -40);
      ctx.lineTo(12, -26);
      ctx.closePath();
      ctx.fill();
      staff('#b388ff');
      break;
    }
    case 'brute': {
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.ellipse(0, 2, 19, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = def.accent;
      ctx.fillRect(-17, 8, 34, 8);
      head('#c98f5f');
      // Horned helm.
      ctx.fillStyle = '#4a4038';
      ctx.beginPath();
      ctx.arc(0, -26, 10, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8c9a3';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-9, -30);
      ctx.quadraticCurveTo(-20, -36, -19, -24);
      ctx.moveTo(9, -30);
      ctx.quadraticCurveTo(20, -36, 19, -24);
      ctx.stroke();
      // Club.
      ctx.strokeStyle = '#5a4028';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(16, 12);
      ctx.lineTo(27, -16);
      ctx.stroke();
      if (unit.boss) {
        ctx.fillStyle = '#ffd54f';
        ctx.beginPath();
        ctx.moveTo(-9, -40);
        ctx.lineTo(-9, -48);
        ctx.lineTo(-4, -42);
        ctx.lineTo(0, -50);
        ctx.lineTo(4, -42);
        ctx.lineTo(9, -48);
        ctx.lineTo(9, -40);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    default:
      robe(def.color, def.accent);
      head();
  }
  ctx.restore();
}

function drawUnit(ctx, state, unit, view, time) {
  const def = CLASSES[unit.cls];
  const cx = (unit.renderX + 0.5) * TILE;
  const cy = (unit.renderY + 0.55) * TILE;
  const isActive = unit.id === state.activeId && !state.winner;
  const isSelected = unit.id === state.selectedId;
  const isTarget = unit.id === view.targetId;
  const acted = unit.hp > 0 && !state.queue.includes(unit.id) && !isActive;

  // Ground shadow + side ring.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 24, 24, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#ffd54f' : '#ef5350';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 23, 25, 9, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (isActive) {
    const pulse = 30 + Math.sin(time * 4) * 3;
    ctx.strokeStyle = 'rgba(255,235,150,0.95)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy - 4, pulse, 0, Math.PI * 2);
    ctx.stroke();
    // Bouncing arrow over the active unit.
    const ay = cy - 58 + Math.sin(time * 4) * 3;
    ctx.fillStyle = '#ffecb3';
    ctx.beginPath();
    ctx.moveTo(cx - 8, ay);
    ctx.lineTo(cx + 8, ay);
    ctx.lineTo(cx, ay + 11);
    ctx.closePath();
    ctx.fill();
  }
  if (isSelected && !isActive) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (isTarget) {
    ctx.strokeStyle = '#ff5252';
    ctx.lineWidth = 3.5;
    const r = 32;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * r, cy - 4 + sy * (r - 12));
      ctx.lineTo(cx + sx * r, cy - 4 + sy * r);
      ctx.lineTo(cx + sx * (r - 12), cy - 4 + sy * r);
      ctx.stroke();
    }
  }

  ctx.save();
  if (acted) ctx.globalAlpha = 0.55;
  drawUnitShape(ctx, unit, cx, cy, time);
  ctx.restore();

  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,60,40,${unit.flash * 0.45})`;
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 27, 0, Math.PI * 2);
    ctx.fill();
  }
  if (unit.shieldTurns > 0) {
    ctx.strokeStyle = 'rgba(255,224,130,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 29, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
  }

  // Class badge + HP bar — both sized to survive a small screenshot.
  ctx.fillStyle = unit.side === 'player' ? '#2e4a2a' : '#5e211a';
  ctx.strokeStyle = '#f5e6c4';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx - 26, cy - 34, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff8e1';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(def.icon, cx - 26, cy - 30);

  const barW = 54;
  const barX = cx - barW / 2;
  const barY = cy + 29;
  ctx.fillStyle = 'rgba(10,8,6,0.75)';
  ctx.fillRect(barX - 1.5, barY - 1.5, barW + 3, 10);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#ffb300' : '#ef5350';
  ctx.fillRect(barX, barY, barW * frac, 7);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.fillText(`${unit.hp}`, cx, barY + 6.5);

  if (acted) {
    ctx.fillStyle = 'rgba(20,16,10,0.8)';
    ctx.beginPath();
    ctx.arc(cx + 26, cy - 34, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a5d6a7';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + 21.5, cy - 34);
    ctx.lineTo(cx + 24.5, cy - 30.5);
    ctx.lineTo(cx + 30.5, cy - 38);
    ctx.stroke();
  }
  if (unit.cooldown === 0 && def.ability && unit.side === 'player' && !acted) {
    ctx.fillStyle = '#ffe082';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('★', cx + 26, cy - 28);
  }
}

function drawCursor(ctx, view, time) {
  const tile = view.hover || view.cursor;
  if (!tile) return;
  const px = tile.x * TILE;
  const py = tile.y * TILE;
  ctx.strokeStyle = view.hover ? 'rgba(255,255,255,0.95)' : 'rgba(255,213,79,0.95)';
  ctx.lineWidth = 3;
  const arm = 15;
  const inset = 2.5 + Math.sin(time * 5) * 1.2;
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const cornerX = px + (sx ? TILE - inset : inset);
    const cornerY = py + (sy ? TILE - inset : inset);
    ctx.beginPath();
    ctx.moveTo(cornerX + (sx ? -arm : arm), cornerY);
    ctx.lineTo(cornerX, cornerY);
    ctx.lineTo(cornerX, cornerY + (sy ? -arm : arm));
    ctx.stroke();
  }
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  const width = GRID_W * TILE;
  const alpha = Math.min(1, state.banner.age * 3);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(24,16,10,0.82)';
  const boxW = 460;
  const boxX = (width - boxW) / 2;
  ctx.beginPath();
  ctx.roundRect(boxX, 14, boxW, 64, 12);
  ctx.fill();
  ctx.strokeStyle = '#ffb300';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe082';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(state.banner.title, width / 2, 48);
  ctx.fillStyle = '#f5e6c4';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(state.banner.sub, width / 2, 69);
  ctx.restore();
}

function drawFloatersAndParticles(ctx, state) {
  for (const p of state.particles) {
    const alpha = 1 - p.age / p.life;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc((p.x + 0.5) * TILE, (p.y + 0.45) * TILE, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const floater of state.floaters) {
    const rise = floater.age * 34;
    const alpha = floater.age > floater.life - 0.3
      ? Math.max(0, (floater.life - floater.age) / 0.3)
      : 1;
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 19px system-ui, sans-serif';
    const fx = (floater.x + 0.5) * TILE;
    const fy = floater.y * TILE + 6 - rise;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15,10,6,0.85)';
    ctx.strokeText(floater.text, fx, fy);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, fx, fy);
  }
  ctx.globalAlpha = 1;
}

// view: { reachable, attack, ability, path, hover, cursor, targetId, time }
export function drawGame(ctx, state, view) {
  const time = view.time || 0;
  ctx.clearRect(0, 0, GRID_W * TILE, GRID_H * TILE);

  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) drawTerrainTile(ctx, state, x, y, time);
  }

  drawOverlayTiles(ctx, view.reachable, 'rgba(66,140,255,0.30)', 'rgba(140,190,255,0.75)');
  drawOverlayTiles(ctx, view.attack, 'rgba(255,70,50,0.22)', 'rgba(255,120,95,0.8)');
  drawOverlayTiles(ctx, view.ability, 'rgba(255,183,0,0.26)', 'rgba(255,213,79,0.9)');

  // Highlight tiles that actually hold a targetable enemy more strongly.
  if (view.attack) {
    for (const unit of state.units) {
      if (unit.hp > 0 && view.attack.has(tileKey(unit.x, unit.y))) {
        ctx.strokeStyle = 'rgba(255,82,82,0.95)';
        ctx.lineWidth = 3;
        ctx.strokeRect(unit.x * TILE + 4, unit.y * TILE + 4, TILE - 8, TILE - 8);
      }
    }
  }

  drawObjectiveMarker(ctx, state, time);
  drawPathPreview(ctx, view.path);

  const sorted = [...state.units]
    .filter((u) => u.hp > 0)
    .sort((a, b) => a.renderY - b.renderY);
  for (const unit of sorted) drawUnit(ctx, state, unit, view, time);

  // Grid lines on top, light enough to keep terrain readable.
  ctx.strokeStyle = 'rgba(25,18,10,0.38)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = 0; x <= GRID_W; x++) {
    ctx.moveTo(x * TILE, 0);
    ctx.lineTo(x * TILE, GRID_H * TILE);
  }
  for (let y = 0; y <= GRID_H; y++) {
    ctx.moveTo(0, y * TILE);
    ctx.lineTo(GRID_W * TILE, y * TILE);
  }
  ctx.stroke();

  drawCursor(ctx, view, time);
  drawFloatersAndParticles(ctx, state);
  drawBanner(ctx, state);
}
