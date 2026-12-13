// input.js — mouse and keyboard, translated into game intents. Clicks land
// on panel buttons first (same rectangles render-panel draws), then on
// board tiles. The keyboard drives a tile cursor with arrows/WASD and
// confirms with Enter, so the whole battle is playable either way. This
// module knows nothing about rules; main.js decides what an intent means.

import { VIEW } from './config.js';
import { tileFromPixel } from './map.js';
import { panelButtons } from './render-panel.js';

function toGameCoords(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    py: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

export function attachInput(canvas, getState, handlers) {
  canvas.addEventListener('pointermove', (event) => {
    const { px, py } = toGameCoords(canvas, event);
    handlers.onHover(tileFromPixel(px, py), px, py);
  });
  canvas.addEventListener('pointerleave', () => handlers.onHover(null, -1, -1));
  canvas.addEventListener('pointerdown', (event) => {
    const state = getState();
    const { px, py } = toGameCoords(canvas, event);
    if (state.helpOpen) {
      handlers.onKey('help');
      return;
    }
    for (const button of panelButtons(state)) {
      if (px >= button.x && px <= button.x + button.w
          && py >= button.y && py <= button.y + button.h) {
        if (button.enabled) handlers.onButton(button.id);
        else handlers.onKey('denied');
        return;
      }
    }
    const tile = tileFromPixel(px, py);
    if (tile) handlers.onTile(tile.x, tile.y);
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    const state = getState();
    const cursorKeys = {
      arrowup: [0, -1], w: [0, -1],
      arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0],
      arrowright: [1, 0], d: [1, 0],
    };
    if (cursorKeys[key]) {
      event.preventDefault();
      handlers.onCursorMove(cursorKeys[key][0], cursorKeys[key][1]);
    } else if (key === 'enter' || key === ' ') {
      event.preventDefault();
      handlers.onTile(state.cursor.x, state.cursor.y);
    } else if (key === 'tab') {
      event.preventDefault();
      handlers.onKey('inspect-next');
    } else if (key === 'e') handlers.onButton('wait');
    else if (key === 'f') handlers.onButton('ability');
    else if (key === 'escape') handlers.onKey('cancel');
    else if (key === 'h') handlers.onKey('help');
    else if (key === 'm') handlers.onButton('sound');
    else if (key === 'r') handlers.onButton('restart');
  });
}
