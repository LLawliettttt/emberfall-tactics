// Emberfall Tactics — mouse + keyboard input, translated into game actions.
// Handlers: onHover(tile|null), onClick(tile), onKey(action).

import { GRID_W, GRID_H } from './config.js';

export function tileFromPointer(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const px = ((event.clientX - rect.left) / rect.width) * GRID_W;
  const py = ((event.clientY - rect.top) / rect.height) * GRID_H;
  const x = Math.floor(px);
  const y = Math.floor(py);
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return null;
  return { x, y };
}

const KEY_ACTIONS = {
  ArrowUp: 'cursor-up', KeyW: 'cursor-up',
  ArrowDown: 'cursor-down', KeyS: 'cursor-down',
  ArrowLeft: 'cursor-left', KeyA: 'cursor-left',
  ArrowRight: 'cursor-right', KeyD: 'cursor-right',
  Enter: 'confirm', Space: 'confirm',
  Escape: 'cancel',
  KeyE: 'end-turn',
  KeyU: 'undo',
  Tab: 'cycle-target',
  KeyF: 'attack-mode',
  Digit1: 'ability',
  Digit2: 'attack-mode',
  Digit3: 'wait',
  KeyM: 'mute',
};

export function createInput(canvas, handlers) {
  canvas.addEventListener('mousemove', (event) => {
    handlers.onHover(tileFromPointer(canvas, event));
  });
  canvas.addEventListener('mouseleave', () => handlers.onHover(null));
  canvas.addEventListener('click', (event) => {
    const tile = tileFromPointer(canvas, event);
    if (tile) handlers.onClick(tile);
  });
  window.addEventListener('keydown', (event) => {
    const action = KEY_ACTIONS[event.code];
    if (!action) return;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
    handlers.onKey(action);
  });
}
