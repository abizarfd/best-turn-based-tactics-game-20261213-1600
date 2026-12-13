// Emberfall Lighthouse — mouse and keyboard, translated into game intents.
// main.js owns what each intent does; this file only reads the devices.

import { TILE, BOARD_X, BOARD_Y, COLS, ROWS } from './config.js';
import { wakeAudio } from './audio.js';

export function tileFromPoint(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

export function attachInput(canvas, ui, intents) {
  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      px: (event.clientX - rect.left) * (canvas.width / rect.width),
      py: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  canvas.addEventListener('mousemove', (event) => {
    const { px, py } = toCanvas(event);
    ui.mouse = { px, py };
    ui.hover = tileFromPoint(px, py);
    intents.onHover?.();
  });

  canvas.addEventListener('mouseleave', () => {
    ui.hover = null;
    ui.mouse = null;
  });

  canvas.addEventListener('click', (event) => {
    wakeAudio();
    const { px, py } = toCanvas(event);
    const button = (ui.buttons ?? []).find(
      (b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
    if (button) {
      if (button.enabled !== false) intents.onAction(button.id);
      return;
    }
    const tile = tileFromPoint(px, py);
    if (tile) {
      ui.cursor = tile;
      intents.onTile(tile);
    }
  });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    wakeAudio();
    intents.onCancel();
  });

  window.addEventListener('keydown', (event) => {
    wakeAudio();
    const k = event.key;
    const lower = k.toLowerCase();
    const moveCursor = (dx, dy) => {
      const cur = ui.cursor ?? { x: 0, y: 0 };
      ui.cursor = {
        x: Math.max(0, Math.min(COLS - 1, cur.x + dx)),
        y: Math.max(0, Math.min(ROWS - 1, cur.y + dy)),
      };
      ui.hover = ui.cursor;
      intents.onHover?.();
    };
    if (k === 'ArrowLeft' || lower === 'a') moveCursor(-1, 0);
    else if (k === 'ArrowRight' || lower === 'd') moveCursor(1, 0);
    else if (k === 'ArrowUp' || lower === 'w') moveCursor(0, -1);
    else if (k === 'ArrowDown' || lower === 's') moveCursor(0, 1);
    else if (k === 'Enter' || k === ' ') { event.preventDefault(); intents.onConfirm(); }
    else if (k === 'Tab') { event.preventDefault(); intents.onNextHero(); }
    else if (k === 'Escape') intents.onCancel();
    else if (lower === 'e') intents.onAction('end-turn');
    else if (lower === 'h') intents.onAction('help');
    else if (lower === 'm') intents.onAction('mute');
    else if (lower === 'p') intents.onAction('pause');
    else if (lower === 'q') intents.onAction('attack');
    else if (lower === 'f') intents.onAction('ability');
    else if (lower === 'r') intents.onAction('heal');
    else if (lower === 'x') intents.onAction('wait');
    else if (lower === 'v') intents.onAction('danger');
  });
}
