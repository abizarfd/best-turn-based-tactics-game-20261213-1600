// Emberfall Lighthouse — all drawing: board, units, HUD, forecast, screens.
// Canvas 2D only, no image assets; every figure is a distinct silhouette.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, PANEL_X, TITLE, SUBTITLE, FEATURES, TERRAIN } from './config.js';
import { tileChar, turnOrder, living, reachableTiles, effectiveMaxRange } from './world.js';
import { isMuted } from './audio.js';

export const W = 1280;
export const H = 720;
const PANEL_W = 464;
const FONT = '"Segoe UI", "Trebuchet MS", Verdana, sans-serif';

const tilePx = (x) => BOARD_X + x * TILE;
const tilePy = (y) => BOARD_Y + y * TILE;
const hash = (x, y, n) => {
  let v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, size, color, lineHeight = size + 5, weight = 500) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      yy += lineHeight;
      line = word;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lineHeight;
}

function card(ctx, x, y, w, h, fill = 'rgba(13,27,42,0.92)', edge = 'rgba(127,216,201,0.35)') {
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function hpBar(ctx, x, y, w, hp, maxHp, h = 7) {
  const frac = Math.max(0, hp / maxHp);
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  if (frac > 0) {
    roundRect(ctx, x, y, Math.max(h, w * frac), h, h / 2);
    ctx.fillStyle = frac > 0.5 ? '#57cc5e' : frac > 0.25 ? '#f2c541' : '#ef476f';
    ctx.fill();
  }
}

// ---------- unit figures: one silhouette per class and creature ----------

export function drawFigure(ctx, unit, cx, cy, s, time = 0) {
  const bob = Math.sin(time * 2.4 + unit.uid * 1.7) * 1.6 * s;
  cy += bob;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  // ground shadow
  ctx.beginPath();
  ctx.ellipse(0, 24, 17, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
  const C = unit.color, D = unit.dark;
  const cloak = (wTop, wBot, top, bot, fill) => {
    ctx.beginPath();
    ctx.moveTo(-wTop, top); ctx.lineTo(wTop, top);
    ctx.lineTo(wBot, bot); ctx.lineTo(-wBot, bot);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  };
  const head = (skin, hair, hairStyle) => {
    ctx.beginPath(); ctx.arc(0, -16, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = skin; ctx.fill();
    ctx.beginPath();
    if (hairStyle === 'hood') ctx.arc(0, -17, 12, Math.PI * 0.95, Math.PI * 2.05);
    else ctx.arc(0, -18, 9.5, Math.PI, Math.PI * 2);
    ctx.fillStyle = hair; ctx.fill();
    ctx.fillStyle = '#1b1b22';
    ctx.beginPath(); ctx.arc(-3.4, -15, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3.4, -15, 1.5, 0, Math.PI * 2); ctx.fill();
  };

  switch (unit.kind) {
    case 'lantern': {
      cloak(9, 15, -6, 23, C);
      ctx.fillStyle = D; ctx.fillRect(-15, 16, 30, 7);
      head(unit.skin, unit.hair, 'bun');
      ctx.strokeStyle = '#5b3a17'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(11, -4); ctx.lineTo(19, -18); ctx.stroke();
      const glow = ctx.createRadialGradient(20, -10, 1, 20, -10, 17);
      glow.addColorStop(0, 'rgba(255,214,120,0.95)');
      glow.addColorStop(1, 'rgba(255,170,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(20, -10, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd678'; ctx.fillRect(15, -16, 10, 12);
      ctx.strokeStyle = '#5b3a17'; ctx.lineWidth = 2; ctx.strokeRect(15, -16, 10, 12);
      break;
    }
    case 'knight': {
      cloak(11, 14, -4, 23, C);
      ctx.fillStyle = '#c7d3dd'; // great shield
      ctx.beginPath();
      ctx.moveTo(-19, -8); ctx.lineTo(-6, -8); ctx.lineTo(-6, 12);
      ctx.lineTo(-12.5, 20); ctx.lineTo(-19, 12); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = D; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#f2a541'; ctx.fillRect(-14.5, -4, 4, 14);
      head(unit.skin, unit.hair, 'helm');
      ctx.fillStyle = '#9fb4c4';
      ctx.beginPath(); ctx.arc(0, -18, 10.5, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ef476f'; ctx.fillRect(-2, -33, 4, 9); // plume
      ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 3.4; // sword
      ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(21, -16); ctx.stroke();
      ctx.strokeStyle = '#5b3a17'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, 5); ctx.lineTo(14, -1); ctx.stroke();
      break;
    }
    case 'archer': {
      cloak(8, 13, -6, 23, C);
      ctx.fillStyle = D; ctx.fillRect(-13, -2, 5, 15); // quiver
      head(unit.skin, unit.hair, 'long');
      ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3.4; // bow
      ctx.beginPath(); ctx.arc(13, -2, 17, -Math.PI * 0.62, Math.PI * 0.62); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.4;
      const bx = 13 + 17 * Math.cos(Math.PI * 0.62), by = 17 * Math.sin(Math.PI * 0.62);
      ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(bx, -2 + by); ctx.stroke();
      ctx.strokeStyle = '#e8e0c8'; ctx.lineWidth = 2.4; // nocked arrow
      ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(24, -2); ctx.stroke();
      break;
    }
    case 'scout': {
      cloak(8, 12, -6, 23, C);
      head(unit.skin, unit.hair, 'hood');
      ctx.strokeStyle = D; ctx.lineWidth = 7; // hood rim
      ctx.beginPath(); ctx.arc(0, -16, 11.5, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke();
      ctx.fillStyle = '#ffd678'; ctx.fillRect(-9, 4, 18, 4); // sash
      ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 3; // dagger
      ctx.beginPath(); ctx.moveTo(11, 6); ctx.lineTo(20, -6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-11, 8); ctx.lineTo(-18, -2); ctx.stroke();
      break;
    }
    case 'storm': {
      cloak(9, 15, -6, 23, C);
      head(unit.skin, unit.hair, 'long');
      ctx.fillStyle = D; // pointed hat
      ctx.beginPath(); ctx.moveTo(-13, -22); ctx.lineTo(13, -22); ctx.lineTo(3, -42);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-15, -24, 30, 4);
      ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 3.4; // staff
      ctx.beginPath(); ctx.moveTo(15, 20); ctx.lineTo(18, -22); ctx.stroke();
      const orb = ctx.createRadialGradient(18, -27, 1, 18, -27, 11);
      orb.addColorStop(0, '#d8fbff'); orb.addColorStop(1, 'rgba(0,180,216,0.15)');
      ctx.fillStyle = orb;
      ctx.beginPath(); ctx.arc(18, -27, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffe66d'; ctx.lineWidth = 2; // spark
      ctx.beginPath(); ctx.moveTo(18, -33); ctx.lineTo(14, -26); ctx.lineTo(19, -26); ctx.lineTo(15, -19); ctx.stroke();
      break;
    }
    case 'wraith': {
      ctx.globalAlpha = 0.92;
      ctx.beginPath(); // ghost sheet with wavy hem
      ctx.moveTo(-13, 20);
      for (let i = 0; i <= 4; i++) ctx.lineTo(-13 + i * 6.5, 20 + (i % 2 ? -6 : 2));
      ctx.lineTo(13, -8);
      ctx.arc(0, -8, 13, 0, Math.PI, true);
      ctx.closePath();
      ctx.fillStyle = C; ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0b2e2a';
      ctx.beginPath(); ctx.ellipse(-4.5, -10, 2.4, 3.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(4.5, -10, 2.4, 3.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -1, 3, 4.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9ff5e4'; ctx.fillRect(13, 2, 8, 10); // stolen lantern
      ctx.strokeStyle = D; ctx.lineWidth = 2; ctx.strokeRect(13, 2, 8, 10);
      break;
    }
    case 'husk': {
      ctx.beginPath(); ctx.ellipse(0, 4, 19, 20, 0, 0, Math.PI * 2);
      ctx.fillStyle = C; ctx.fill();
      for (let i = 0; i < 7; i++) { // barnacles
        const a = hash(unit.uid, i, 3) * Math.PI * 2;
        const r = 6 + hash(unit.uid, i, 4) * 11;
        ctx.beginPath(); ctx.arc(Math.cos(a) * r, 4 + Math.sin(a) * r * 0.9, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = '#d8cfc0'; ctx.fill();
        ctx.beginPath(); ctx.arc(Math.cos(a) * r, 4 + Math.sin(a) * r * 0.9, 1.4, 0, Math.PI * 2);
        ctx.fillStyle = D; ctx.fill();
      }
      ctx.fillStyle = '#ffd678';
      ctx.beginPath(); ctx.arc(-6, -8, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(6, -8, 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = D; ctx.lineWidth = 4; // club arms
      ctx.beginPath(); ctx.moveTo(-17, 2); ctx.lineTo(-24, 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(17, 2); ctx.lineTo(24, 16); ctx.stroke();
      break;
    }
    case 'stalker': {
      cloak(7, 11, -4, 23, C);
      for (let i = -2; i <= 2; i++) { // kelp fronds
        ctx.strokeStyle = i % 2 ? '#74a57f' : D;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(i * 5, -14);
        ctx.quadraticCurveTo(i * 8, -26, i * 6 + (i > 0 ? 6 : -6), -34 + Math.abs(i) * 3);
        ctx.stroke();
      }
      ctx.fillStyle = '#e9f5db';
      ctx.beginPath(); ctx.arc(-3.6, -12, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(3.6, -12, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d8e8c8'; ctx.lineWidth = 2.6; // claws
      for (const sgn of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sgn * 10, 8); ctx.lineTo(sgn * 19, 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sgn * 10, 13); ctx.lineTo(sgn * 19, 10); ctx.stroke();
      }
      break;
    }
    case 'eel': {
      ctx.strokeStyle = C; ctx.lineWidth = 11; ctx.lineCap = 'round';
      ctx.beginPath(); // S-curve body
      ctx.moveTo(-16, 20);
      ctx.bezierCurveTo(14, 18, -14, 2, 6, -8);
      ctx.stroke();
      ctx.strokeStyle = D; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-10, 16); ctx.bezierCurveTo(8, 13, -6, 4, 4, -5); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(10, -13, 10, 8, -0.4, 0, Math.PI * 2);
      ctx.fillStyle = C; ctx.fill();
      ctx.fillStyle = '#fff3d6'; // spit sac
      ctx.beginPath(); ctx.arc(15, -8, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#201409';
      ctx.beginPath(); ctx.arc(8, -16, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ef476f'; ctx.lineWidth = 2.4; // tongue
      ctx.beginPath(); ctx.moveTo(18, -12); ctx.lineTo(26, -16); ctx.stroke();
      break;
    }
    case 'captain': {
      cloak(12, 16, -4, 23, C);
      ctx.fillStyle = '#d8c690'; ctx.fillRect(-4, -4, 8, 26); // braid trim
      head('#b9d6c8', '#1c2410', 'long');
      ctx.fillStyle = D; // tricorn
      ctx.beginPath(); ctx.ellipse(0, -25, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-10, -33, 20, 9);
      ctx.fillStyle = '#ffd678'; ctx.beginPath(); ctx.arc(0, -29, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 3; // the drowned bell
      ctx.beginPath(); ctx.arc(17, 8, 8, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#e3b93c';
      ctx.beginPath(); ctx.moveTo(9, 8); ctx.lineTo(25, 8); ctx.lineTo(22, 18); ctx.lineTo(12, 18);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 3.4; // cutlass
      ctx.beginPath(); ctx.moveTo(-12, 4); ctx.lineTo(-21, -12); ctx.stroke();
      break;
    }
    default: {
      cloak(9, 14, -6, 23, C);
      head(unit.skin, unit.hair, 'short');
    }
  }
  ctx.restore();
}

// ---------- board ----------

function drawTerrain(ctx, battle, x, y, time) {
  const px = tilePx(x), py = tilePy(y);
  const ch = tileChar(battle, x, y);
  const checker = (x + y) % 2 === 0;
  const base = {
    '.': checker ? '#7fae5a' : '#76a453',
    F: checker ? '#5d8f4e' : '#568548',
    H: checker ? '#b39b62' : '#aa915a',
    M: checker ? '#6d8f6a' : '#64855f',
    W: checker ? '#1d6f8e' : '#1a6582',
    B: '#8a6a44',
    L: '#7fae5a',
    R: checker ? '#7d8a8f' : '#748187',
  }[ch];
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  // deterministic speckle so the ground has texture without assets
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + hash(x, y, i) * (TILE - 12);
    const sy = py + 6 + hash(y, x, i + 9) * (TILE - 12);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  if (ch === '.' || ch === 'L') {
    ctx.strokeStyle = 'rgba(38,84,40,0.55)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) {
      const gx = px + 9 + hash(x, y, i + 21) * (TILE - 18);
      const gy = py + 16 + hash(y, x, i + 31) * (TILE - 22);
      ctx.beginPath();
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 3.5, gy - 9);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 3.5, gy - 11);
      ctx.moveTo(gx + 6, gy); ctx.lineTo(gx + 9.5, gy - 8);
      ctx.stroke();
    }
    if (hash(x, y, 41) > 0.72) { // a shore flower or two
      ctx.fillStyle = hash(x, y, 42) > 0.5 ? '#ffd6e8' : '#fff3b0';
      const fx = px + 12 + hash(x, y, 43) * (TILE - 24);
      const fy = py + 12 + hash(y, x, 44) * (TILE - 24);
      for (let p = 0; p < 5; p++) {
        ctx.beginPath();
        ctx.arc(fx + Math.cos(p * 1.257) * 3.4, fy + Math.sin(p * 1.257) * 3.4, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f2a541';
      ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (ch === 'W') {
    ctx.strokeStyle = 'rgba(190,240,255,0.55)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 2; i++) {
      const wy = py + 18 + i * 24 + Math.sin(time * 1.6 + x + i * 2) * 2.5;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 20, wy - 5, px + 31, wy);
      ctx.quadraticCurveTo(px + 42, wy + 5, px + 54, wy);
      ctx.stroke();
    }
  } else if (ch === 'F') {
    for (const [ox, oy, s] of [[18, 34, 1], [40, 26, 0.8], [30, 46, 0.7]]) {
      ctx.fillStyle = '#5b3a17';
      ctx.fillRect(px + ox - 2.4 * s, py + oy, 4.8 * s, 12 * s);
      ctx.fillStyle = '#1f5c38';
      for (let tier = 0; tier < 3; tier++) {
        const wTier = (22 - tier * 5) * s;
        const yTier = py + oy - tier * 11 * s;
        ctx.beginPath();
        ctx.moveTo(px + ox - wTier / 2, yTier);
        ctx.lineTo(px + ox + wTier / 2, yTier);
        ctx.lineTo(px + ox, yTier - 15 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (ch === 'H') {
    ctx.fillStyle = '#c9b078';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 52);
    ctx.quadraticCurveTo(px + 31, py + 6, px + 58, py + 52);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,35,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 44);
    ctx.quadraticCurveTo(px + 31, py + 20, px + 48, py + 44);
    ctx.stroke();
    ctx.fillStyle = '#ef476f'; // signal pennant
    ctx.fillRect(px + 30, py + 4, 2.6, 16);
    ctx.beginPath(); ctx.moveTo(px + 32.6, py + 4); ctx.lineTo(px + 46, py + 8.5);
    ctx.lineTo(px + 32.6, py + 13); ctx.closePath(); ctx.fill();
  } else if (ch === 'M') {
    ctx.fillStyle = 'rgba(70,130,140,0.65)';
    ctx.beginPath(); ctx.ellipse(px + 31, py + 40, 24, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3f6b3a'; ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const rx = px + 12 + i * 10;
      ctx.beginPath(); ctx.moveTo(rx, py + 44);
      ctx.quadraticCurveTo(rx + 3, py + 26, rx + (i % 2 ? 7 : -4), py + 16);
      ctx.stroke();
    }
  } else if (ch === 'B') {
    ctx.fillStyle = '#1d6f8e'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#9a7648';
    ctx.fillRect(px, py + 8, TILE, TILE - 16);
    ctx.strokeStyle = 'rgba(70,45,20,0.65)'; ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(px + i * (TILE / 4), py + 8);
      ctx.lineTo(px + i * (TILE / 4), py + TILE - 8); ctx.stroke();
    }
    ctx.fillStyle = '#6b4c2a';
    ctx.fillRect(px, py + 5, TILE, 5); ctx.fillRect(px, py + TILE - 10, TILE, 5);
  } else if (ch === 'R') {
    ctx.fillStyle = '#95a3a8';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 52); ctx.lineTo(px + 18, py + 20); ctx.lineTo(px + 36, py + 10);
    ctx.lineTo(px + 52, py + 28); ctx.lineTo(px + 54, py + 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(px + 18, py + 20); ctx.lineTo(px + 36, py + 10);
    ctx.lineTo(px + 34, py + 30); ctx.lineTo(px + 22, py + 34); ctx.closePath(); ctx.fill();
  } else if (ch === 'L') {
    drawLighthouse(ctx, px + TILE / 2, py + TILE - 4, 0.62, time);
  }
  ctx.strokeStyle = 'rgba(10,30,25,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawLighthouse(ctx, cx, baseY, s, time) {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(s, s);
  // rotating beam
  const angle = Math.sin(time * 0.45) * 0.5 - 0.25;
  ctx.save();
  ctx.rotate(angle);
  const beam = ctx.createLinearGradient(0, -118, 190, -118);
  beam.addColorStop(0, 'rgba(255,226,150,0.5)');
  beam.addColorStop(1, 'rgba(255,226,150,0)');
  ctx.fillStyle = beam;
  ctx.beginPath(); ctx.moveTo(0, -118); ctx.lineTo(195, -152); ctx.lineTo(195, -84);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // tapered striped tower
  for (let i = 0; i < 5; i++) {
    const y0 = -i * 21, y1 = y0 - 21;
    const w0 = 25 - i * 2.2, w1 = 25 - (i + 1) * 2.2;
    ctx.beginPath();
    ctx.moveTo(-w0, y0); ctx.lineTo(w0, y0); ctx.lineTo(w1, y1); ctx.lineTo(-w1, y1);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#e63946' : '#f4f1e6';
    ctx.fill();
  }
  ctx.fillStyle = '#22303c';
  ctx.fillRect(-17, -122, 34, 8); // gallery
  ctx.fillStyle = '#ffd678';
  ctx.fillRect(-11, -140, 22, 18); // lamp room
  ctx.strokeStyle = '#22303c'; ctx.lineWidth = 3; ctx.strokeRect(-11, -140, 22, 18);
  ctx.fillStyle = '#22303c';
  ctx.beginPath(); ctx.moveTo(-15, -140); ctx.lineTo(15, -140); ctx.lineTo(0, -158);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5b3a17';
  ctx.fillRect(-6, -20, 12, 20); // door
  ctx.restore();
}

// Danger zone (V): every tile a living foe could move to and strike from
// next enemy phase — the overlay careful captains check before ending a turn.
function drawDangerZone(ctx, ui) {
  if (!ui.showDanger) return;
  const threatened = new Set();
  for (const foe of living(ui.battle, 'foe')) {
    if (foe.stunned) continue;
    for (const tile of reachableTiles(ui.battle, foe).values()) {
      const max = effectiveMaxRange(ui.battle, foe, tile);
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const d = Math.abs(x - tile.x) + Math.abs(y - tile.y);
        if (d >= foe.minRange && d <= max) threatened.add(x + ',' + y);
      }
    }
  }
  for (const entry of threatened) {
    const [x, y] = entry.split(',').map(Number);
    const px = tilePx(x), py = tilePy(y);
    ctx.fillStyle = 'rgba(155,93,229,0.30)';
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(216,180,254,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + TILE - 6);
    ctx.lineTo(px + TILE - 6, py + 6);
    ctx.stroke();
  }
}

function drawHighlights(ctx, ui) {
  const { battle } = ui;
  if (ui.reach && ui.mode !== 'target' && ui.mode !== 'heal' && ui.mode !== 'ability') {
    for (const tile of ui.reach.values()) {
      const px = tilePx(tile.x), py = tilePy(tile.y);
      ctx.fillStyle = 'rgba(38,132,255,0.48)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,215,255,0.8)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
      ctx.fillStyle = 'rgba(235,248,255,0.95)';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (ui.rangeTiles) {
    const color = ui.mode === 'heal' ? '87,204,94' : '239,71,111';
    for (const tile of ui.rangeTiles) {
      const px = tilePx(tile.x), py = tilePy(tile.y);
      ctx.fillStyle = `rgba(${color},0.10)`;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = `rgba(${color},0.95)`;
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }
  if (ui.path && ui.path.length > 1) {
    ctx.strokeStyle = '#ffe66d';
    ctx.lineWidth = 4;
    ctx.setLineDash([2, 9]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ui.path.forEach((p, i) => {
      const cx = tilePx(p.x) + TILE / 2, cy = tilePy(p.y) + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (ui.forecastTarget && ui.selectedUnit) {
    const a = ui.selectedUnit, b = ui.forecastTarget;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(tilePx(a.drawX) + TILE / 2, tilePy(a.drawY) + TILE / 2 - 8);
    ctx.lineTo(tilePx(b.drawX) + TILE / 2, tilePy(b.drawY) + TILE / 2 - 8);
    ctx.stroke();
    ctx.setLineDash([]);
    const pulse = 26 + Math.sin(ui.time * 6) * 3;
    ctx.strokeStyle = '#ef476f';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(tilePx(b.x) + TILE / 2, tilePy(b.y) + TILE / 2, pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  // mouse hover + keyboard cursor
  const mark = (tile, color) => {
    if (!tile) return;
    const px = tilePx(tile.x), py = tilePy(tile.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    const L = 14;
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + TILE, py, -1, 1],
      [px, py + TILE, 1, -1], [px + TILE, py + TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 3, cy + dy * (3 + L));
      ctx.lineTo(cx + dx * 3, cy + dy * 3);
      ctx.lineTo(cx + dx * (3 + L), cy + dy * 3);
      ctx.stroke();
    }
  };
  mark(ui.hover, 'rgba(255,255,255,0.85)');
  if (ui.cursor && (!ui.hover || ui.cursor.x !== ui.hover.x || ui.cursor.y !== ui.hover.y)) {
    mark(ui.cursor, '#ffe66d');
  }
  void battle;
}

function drawUnits(ctx, ui) {
  const units = living(ui.battle).slice().sort((a, b) => a.drawY - b.drawY);
  for (const unit of units) {
    const cx = tilePx(unit.drawX) + TILE / 2;
    const cy = tilePy(unit.drawY) + TILE / 2 + 4;
    const isSelected = ui.selectedUnit?.uid === unit.uid;
    const isActiveFoe = ui.activeFoe?.uid === unit.uid;
    if (isSelected || isActiveFoe) {
      ctx.strokeStyle = isSelected ? '#ffe66d' : '#ef476f';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 24, 25 + Math.sin(ui.time * 5) * 2, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (unit.side === 'foe') { // red base disc so sides read instantly
      ctx.fillStyle = 'rgba(160,30,50,0.4)';
      ctx.beginPath(); ctx.ellipse(cx, cy + 24, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(20,90,160,0.4)';
      ctx.beginPath(); ctx.ellipse(cx, cy + 24, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save();
    if (unit.acted && unit.side === 'hero') ctx.globalAlpha = 0.55;
    drawFigure(ctx, unit, cx, cy, 1.06, ui.time);
    ctx.restore();
    if (unit.stunned) text(ctx, '★ stunned', cx, cy - 44, 14, '#ffe66d', 'center', 800);
    if (unit.boss) text(ctx, '👑 BOSS', cx, cy - 46, 15, '#ffd166', 'center', 800);
    // name + hp, always readable
    ctx.font = `800 14px ${FONT}`;
    const label = unit.side === 'hero' ? unit.name : unit.name.replace('Tide ', '').replace('Brine ', '').replace('Kelp ', '').replace('Spit ', '').replace('Drowned ', '');
    const tw = ctx.measureText(label).width + 12;
    roundRect(ctx, cx - tw / 2, cy + 27, tw, 18, 8);
    ctx.fillStyle = unit.side === 'hero' ? 'rgba(10,45,80,0.88)' : 'rgba(80,14,28,0.88)';
    ctx.fill();
    text(ctx, label, cx, cy + 36.5, 14, '#ffffff', 'center', 800);
    hpBar(ctx, cx - 24, cy - 42, 48, unit.hp, unit.maxHp, 7);
    text(ctx, `${unit.hp}`, cx + 30, cy - 38, 13, '#ffffff', 'left', 800);
  }
}

function drawFloaters(ctx, ui) {
  for (const f of ui.floaters) {
    const alpha = Math.max(0, 1 - f.t / 1.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${f.size ?? 24}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    const y = f.y - f.t * 42;
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, y);
    ctx.restore();
  }
}

// ---------- HUD panel ----------

function drawTopBar(ctx, ui) {
  const grad = ctx.createLinearGradient(0, 0, 0, 76);
  grad.addColorStop(0, '#10273d');
  grad.addColorStop(1, '#0a1a2b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 76);
  ctx.fillStyle = '#f2a541';
  ctx.fillRect(0, 74, W, 2);
  text(ctx, '★ ' + TITLE, 24, 26, 25, '#ffe9c4', 'left', 900);
  text(ctx, ui.battle ? ui.battle.map.name : SUBTITLE, 24, 56, 16, '#9fd8cb', 'left', 600);
  if (ui.battle) {
    const b = ui.battle;
    const phaseLabel = b.phase === 'player' ? '▶ YOUR TURN' : b.phase === 'enemy' ? '▶ ENEMY TURN' : 'BATTLE OVER';
    const phaseColor = b.phase === 'player' ? '#57cc5e' : '#ef476f';
    roundRect(ctx, 560, 12, 270, 52, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fill();
    ctx.strokeStyle = phaseColor; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, phaseLabel, 695, 29, 22, phaseColor, 'center', 900);
    const foeCount = living(b, 'foe').length;
    let sub = `Turn ${b.turn} · Foes left ${foeCount}`;
    if (b.map.goal === 'defend') sub += ` · Hold ${Math.max(0, b.map.defendTurns - b.turn + 1)} more turn(s)`;
    text(ctx, sub, 695, 53, 15, '#dceef5', 'center', 600);
  }
  text(ctx, isMuted() ? '🔇 M' : '🔊 M', 1150, 26, 17, '#dceef5', 'center', 700);
  text(ctx, '? Help (H)', 1150, 54, 15, '#9fd8cb', 'center', 600);
  text(ctx, 'Esc pause', 1224, 40, 13.5, '#7d99a8', 'center', 600);
}

function drawTurnOrder(ctx, ui) {
  const x = PANEL_X, y = 154;
  card(ctx, x, y, PANEL_W, 88);
  text(ctx, 'TURN ORDER', x + 14, y + 17, 15, '#ffd166', 'left', 900);
  text(ctx, 'your heroes act, then the tide-crew', x + PANEL_W - 14, y + 17, 13.5, '#9fd8cb', 'right', 600);
  const order = turnOrder(ui.battle);
  const slot = Math.min(36, (PANEL_W - 24) / order.length);
  order.forEach((unit, i) => {
    const cx = x + 14 + slot * i + slot / 2;
    const cy = y + 52;
    const down = unit.hp <= 0;
    roundRect(ctx, cx - slot / 2 + 2, cy - 21, slot - 4, 42, 8);
    ctx.fillStyle = down ? 'rgba(60,60,70,0.5)'
      : unit.side === 'hero' ? 'rgba(30,90,150,0.55)' : 'rgba(150,35,60,0.5)';
    ctx.fill();
    if (ui.selectedUnit?.uid === unit.uid || ui.activeFoe?.uid === unit.uid) {
      ctx.strokeStyle = '#ffe66d'; ctx.lineWidth = 2.6; ctx.stroke();
    }
    ctx.save();
    if (down || unit.acted) ctx.globalAlpha = 0.4;
    drawFigure(ctx, unit, cx, cy - 2, 0.52, ui.time);
    ctx.restore();
    if (!down) hpBar(ctx, cx - 13, cy + 14, 26, unit.hp, unit.maxHp, 4.5);
    else text(ctx, '✕', cx, cy, 17, '#ff8fa3', 'center', 900);
    if (unit.acted && !down) text(ctx, '✓', cx + slot / 2 - 8, cy - 14, 13, '#57cc5e', 'center', 900);
  });
}

function statChip(ctx, x, y, label, value, color = '#dceef5') {
  text(ctx, label, x, y, 13, '#8fb4c4', 'left', 700);
  text(ctx, value, x + 62, y, 16, color, 'left', 800);
}

function drawUnitCard(ctx, ui) {
  const x = PANEL_X, y = 250;
  card(ctx, x, y, PANEL_W, 202);
  const unit = ui.forecastTarget ?? ui.hoverUnit ?? ui.selectedUnit;
  if (!unit) {
    text(ctx, 'Pick a hero', x + 16, y + 30, 21, '#ffe9c4', 'left', 800);
    wrapText(ctx, 'Click a blue-ringed hero (or press Tab). Blue tiles are where they can move; ' +
      'red tiles are weapon range. Hover any tile to read its terrain. Press E to end your turn.',
      x + 16, y + 62, PANEL_W - 32, 16, '#cfe4ec', 23);
    const heroes = living(ui.battle, 'hero');
    heroes.forEach((hero, i) => {
      const hx = x + 52 + i * 88;
      drawFigure(ctx, hero, hx, y + 152, 0.95, ui.time);
      text(ctx, hero.name, hx, y + 186, 14, hero.acted ? '#7d99a8' : '#ffffff', 'center', 800);
    });
    return;
  }
  const isFoe = unit.side === 'foe';
  drawFigure(ctx, unit, x + 52, y + 66, 1.5, ui.time);
  text(ctx, unit.name + (unit.boss ? ' 👑' : ''), x + 104, y + 30, 25, isFoe ? '#ffb3c1' : '#ffe9c4', 'left', 900);
  text(ctx, unit.title + (isFoe ? '' : ` · Lv ${unit.level}`), x + 104, y + 56, 15.5, '#9fd8cb', 'left', 600);
  hpBar(ctx, x + 104, y + 70, 200, unit.hp, unit.maxHp, 13);
  text(ctx, `${unit.hp} / ${unit.maxHp} HP`, x + 314, y + 77, 16, '#ffffff', 'left', 800);
  const range = unit.minRange === unit.maxRange ? `${unit.maxRange}` : `${unit.minRange}–${unit.maxRange}`;
  statChip(ctx, x + 104, y + 104, 'MOVE', `${unit.move}`);
  statChip(ctx, x + 232, y + 104, 'RANGE', range);
  statChip(ctx, x + 104, y + 128, 'DAMAGE', `${unit.damage}–${unit.damage + 2}`);
  statChip(ctx, x + 232, y + 128, isFoe ? 'SIDE' : 'XP', isFoe ? 'Tide-crew' : `${unit.xp}/${unit.level * 40}`);
  const showingForecast = ui.forecast && ui.selectedUnit && ui.forecastTarget;
  if (!showingForecast && !isFoe) {
    text(ctx, `★ ${unit.ability}${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ''}`,
      x + 16, y + 156, 16.5, unit.cooldown > 0 ? '#7d99a8' : '#ffd166', 'left', 800);
    wrapText(ctx, unit.abilityNote, x + 16, y + 178, PANEL_W - 32, 14.5, '#cfe4ec', 19);
  } else if (!showingForecast) {
    wrapText(ctx, unit.blurb, x + 16, y + 162, PANEL_W - 32, 15, '#cfe4ec', 20);
  }
  if (ui.forecast && ui.selectedUnit && ui.forecastTarget) {
    drawForecast(ctx, ui, x, y);
  }
}

function drawForecast(ctx, ui, x, y) {
  const f = ui.forecast;
  const attacker = ui.selectedUnit, defender = ui.forecastTarget;
  const fy = y + 202 - 62;
  roundRect(ctx, x + 10, fy, PANEL_W - 20, 54, 10);
  ctx.fillStyle = 'rgba(90,20,35,0.92)';
  ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
  const verb = ui.mode === 'ability' ? attacker.ability : 'Attack';
  text(ctx, `${verb}: ${attacker.name} → ${defender.name}`, x + 22, fy + 13, 16, '#ffe9c4', 'left', 900);
  let line = `Hit ${f.hit}% · Damage ${f.dmgLow}–${f.dmgHigh}`;
  if (f.coverNote) line += ` (${f.coverNote})`;
  if (f.splash) line += ` · arcs ${f.splash} to neighbours`;
  if (f.kills) line += ' · LETHAL';
  text(ctx, line, x + 22, fy + 30, 15.5, '#ffffff', 'left', 700);
  const counterLine = f.counter
    ? `Counter: ${f.counterHit}% for ${f.counterDmg} — click foe again / Enter to strike`
    : 'No counterattack — click foe again / Enter to strike';
  text(ctx, counterLine, x + 22, fy + 46, 13.5, '#ffb3c1', 'left', 600);
}

function drawButtons(ctx, ui) {
  ui.buttons = [];
  const x = PANEL_X, y0 = 462;
  const actions = ui.actions ?? [];
  const cols = 2, bw = (PANEL_W - 10) / 2, bh = 40;
  actions.forEach((action, i) => {
    const bx = x + (i % cols) * (bw + 10);
    const by = y0 + Math.floor(i / cols) * (bh + 8);
    const rect = { ...action, x: bx, y: by, w: bw, h: bh };
    ui.buttons.push(rect);
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fillStyle = !action.enabled ? 'rgba(50,65,80,0.55)'
      : action.primary ? '#e07b2a' : 'rgba(28,66,96,0.95)';
    ctx.fill();
    ctx.strokeStyle = action.enabled ? 'rgba(255,214,120,0.65)' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, action.label, bx + bw / 2, by + bh / 2 + 1, 16.5,
      action.enabled ? '#ffffff' : '#7d99a8', 'center', 800);
  });
}

function drawLog(ctx, ui) {
  const x = PANEL_X, y = 612;
  card(ctx, x, y, PANEL_W, 100, 'rgba(10,22,36,0.9)');
  text(ctx, 'BATTLE LOG', x + 14, y + 16, 13, '#ffd166', 'left', 900);
  const lines = ui.battle.log.slice(-4);
  lines.forEach((line, i) => {
    text(ctx, '· ' + line, x + 14, y + 38 + i * 17, 14.5, i === lines.length - 1 ? '#ffffff' : '#a9c6d4', 'left', 550);
  });
}

function drawObjective(ctx, ui) {
  const x = PANEL_X, y = 86;
  card(ctx, x, y, PANEL_W, 60, 'rgba(58,38,10,0.92)', 'rgba(242,165,65,0.6)');
  text(ctx, '🎯 OBJECTIVE', x + 14, y + 16, 14, '#ffd166', 'left', 900);
  let objective = ui.battle.map.objective;
  if (ui.battle.map.goal === 'defend') {
    objective += `  Lighthouse ${Math.max(0, ui.battle.lighthouseHp)}/${ui.battle.lighthouseMax} HP.`;
  }
  wrapText(ctx, objective, x + 14, y + 38, PANEL_W - 28, 15.5, '#fff3d6', 19, 650);
}

function drawHintBar(ctx, ui) {
  const x = BOARD_X, y = 652, w = COLS * TILE;
  card(ctx, x, y, w, 60, 'rgba(10,22,36,0.9)');
  const hoverTile = ui.hover ?? ui.cursor;
  let line1 = ui.hint ?? '';
  let line2 = 'Click hero → blue tile moves · red tile attacks · Tab next hero · E end turn · V danger zone · H help';
  if (hoverTile) {
    const ch = tileChar(ui.battle, hoverTile.x, hoverTile.y);
    const t = TERRAIN[ch];
    line2 = `Tile: ${t.name} — ${t.note}`;
  }
  text(ctx, line1, x + 16, y + 19, 17, '#ffe9c4', 'left', 800);
  text(ctx, line2, x + 16, y + 42, 14.5, '#a9c6d4', 'left', 550);
}

function drawBanner(ctx, ui) {
  if (!ui.banner) return;
  const { text: main, sub, t } = ui.banner;
  const alpha = t < 0.25 ? t / 0.25 : t > 1.5 ? Math.max(0, 1 - (t - 1.5) / 0.5) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  const cx = BOARD_X + (COLS * TILE) / 2;
  roundRect(ctx, cx - 300, 300, 600, sub ? 104 : 78, 18);
  ctx.fillStyle = 'rgba(8,20,34,0.9)';
  ctx.fill();
  ctx.strokeStyle = '#f2a541'; ctx.lineWidth = 2.6; ctx.stroke();
  text(ctx, main, cx, sub ? 334 : 340, 42, '#ffe9c4', 'center', 900);
  if (sub) text(ctx, sub, cx, 374, 18, '#9fd8cb', 'center', 650);
  ctx.restore();
}

// ---------- full screens ----------

function drawBackdrop(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0d2138');
  sky.addColorStop(0.55, '#17456b');
  sky.addColorStop(0.78, '#2a7d8c');
  sky.addColorStop(1, '#0f3a52');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // stars
  for (let i = 0; i < 90; i++) {
    const sx = hash(i, 7, 1) * W, sy = hash(i, 7, 2) * 330;
    ctx.fillStyle = `rgba(255,244,200,${0.25 + hash(i, 7, 3) * 0.6})`;
    ctx.beginPath(); ctx.arc(sx, sy, hash(i, 7, 4) * 1.8 + 0.6, 0, Math.PI * 2); ctx.fill();
  }
  // moon
  ctx.fillStyle = '#f7ead0';
  ctx.beginPath(); ctx.arc(1130, 105, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(13,33,56,0.85)';
  ctx.beginPath(); ctx.arc(1112, 92, 38, 0, Math.PI * 2); ctx.fill();
  // sea swells
  ctx.strokeStyle = 'rgba(170,230,240,0.35)';
  ctx.lineWidth = 2.6;
  for (let row = 0; row < 5; row++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 32) {
      const y = 560 + row * 34 + Math.sin(x / 90 + time * 1.3 + row) * 5;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // rocky island under the lighthouse
  ctx.fillStyle = '#1c3038';
  ctx.beginPath();
  ctx.moveTo(40, 720); ctx.lineTo(120, 560); ctx.lineTo(230, 520);
  ctx.lineTo(360, 575); ctx.lineTo(430, 720); ctx.closePath(); ctx.fill();
}

function screenButtons(ctx, ui, cx, y, width = 380) {
  ui.buttons = [];
  (ui.actions ?? []).forEach((action, i) => {
    const bx = cx - width / 2, by = y + i * 62, bh = 52;
    ui.buttons.push({ ...action, x: bx, y: by, w: width, h: bh });
    roundRect(ctx, bx, by, width, bh, 14);
    ctx.fillStyle = action.primary ? '#e07b2a' : 'rgba(20,50,78,0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,120,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, action.label, cx, by + bh / 2 + 1, 21, '#ffffff', 'center', 850);
  });
}

function drawTitle(ctx, ui) {
  drawBackdrop(ctx, ui.time);
  drawLighthouse(ctx, 235, 545, 1.9, ui.time);
  text(ctx, TITLE, 800, 128, 74, '#ffe9c4', 'center', 900);
  text(ctx, SUBTITLE, 800, 182, 25, '#9fd8cb', 'center', 700);
  // feature chips
  const chips = FEATURES.split(' · ');
  let chipX = 800 - 430;
  ctx.font = `700 16px ${FONT}`;
  const widths = chips.map((c) => ctx.measureText(c).width + 28);
  chipX = 800 - widths.reduce((a, b) => a + b + 10, -10) / 2;
  chips.forEach((chip, i) => {
    roundRect(ctx, chipX, 212, widths[i], 34, 17);
    ctx.fillStyle = 'rgba(13,27,42,0.8)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,165,65,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, chip, chipX + widths[i] / 2, 230, 16, '#ffe9c4', 'center', 700);
    chipX += widths[i] + 10;
  });
  // hero lineup with names — the cast is the cover art
  const heroes = ui.titleHeroes ?? [];
  heroes.forEach((hero, i) => {
    const hx = 560 + i * 122;
    drawFigure(ctx, hero, hx, 345, 2.15, ui.time + i);
    text(ctx, hero.name, hx, 412, 19, '#ffffff', 'center', 900);
    text(ctx, hero.title, hx, 434, 13.5, '#9fd8cb', 'center', 600);
  });
  wrapText(ctx, 'The tide-wraiths are stealing every lantern on the reef. Lead five named heroes ' +
    'across 3 maps: move on the blue tiles, strike inside the red range, read the forecast, ' +
    'and keep the Emberfall light burning.',
    505, 478, 600, 17.5, '#dceef5', 24, 550);
  screenButtons(ctx, ui, 800, 548, 420);
  text(ctx, 'Mouse + keyboard · Tab next hero · E end turn · H help · M mute', 800, 700, 15, '#8fb4c4', 'center', 600);
}

function drawHelp(ctx, ui) {
  ctx.fillStyle = 'rgba(5,14,24,0.88)';
  ctx.fillRect(0, 0, W, H);
  card(ctx, 90, 46, 1100, 628, 'rgba(11,26,42,0.98)', 'rgba(242,165,65,0.7)');
  text(ctx, 'How to keep the light burning', 640, 92, 36, '#ffe9c4', 'center', 900);
  const colL = 130, colR = 680;
  const lines = [
    ['YOUR TURN', 'Click a hero (or Tab). Blue tiles = movement, red tiles = weapon range.'],
    ['', 'Click a blue tile to move, then Attack / Heal / ★ Ability / Wait.'],
    ['', 'Click a foe to see the forecast — hit %, damage, counter — click again to strike.'],
    ['', 'Every hero acts once, then the tide-crew moves. Watch the TURN ORDER strip.'],
    ['TERRAIN', '🌲 Forest: -25 hit, -2 damage taken, costs 2 move.'],
    ['', '⛰ Hill: +1 range, +10 hit, +1 damage.  🌾 Marsh: 3 move, -10 hit taken.'],
    ['', '🌊 Water & reef rock block movement. Bridges cross the channels.'],
    ['ABILITIES', 'Sari heals 8 and flares her lantern (no counter). Bimo stuns.'],
    ['', 'Laras pierces cover. Tejo slips away after striking. Nara arcs lightning.'],
    ['', 'Abilities cool down for 3 turns. Kills earn XP; levels add HP and damage.'],
    ['KEYS', 'Arrows/WASD cursor · Enter confirm · Tab next hero · E end turn'],
    ['', 'V danger zone: purple tiles are where foes can strike next phase.'],
    ['', 'Esc cancel / pause · H help · M mute. Mouse does everything too.'],
  ];
  let y = 142;
  for (const [head, body] of lines) {
    if (head) { text(ctx, head, colL, y + 8, 16, '#ffd166', 'left', 900); y += 30; }
    y = wrapText(ctx, body, colL + 8, y + 8, 500, 16.5, '#dceef5', 22, 550) + 4;
  }
  text(ctx, 'THE CREW', colR, 142, 16, '#ffd166', 'left', 900);
  const crew = [
    ['Sari · Lantern Keeper', 'Move 4 · Range 1–2 · Heal 8'],
    ['Bimo · Breakwater Knight', 'Move 4 · Range 1 · HP 30 wall'],
    ['Laras · Reef Archer', 'Move 5 · Range 2–3 · hill = 4'],
    ['Tejo · Tide Scout', 'Move 6 · Range 1 · slip away'],
    ['Nara · Storm Caller', 'Move 4 · Range 1–2 · chain spark'],
  ];
  crew.forEach(([name, stats], i) => {
    const hero = (ui.titleHeroes ?? [])[i];
    if (hero) drawFigure(ctx, hero, colR + 30, 190 + i * 62, 0.95, ui.time);
    text(ctx, name, colR + 72, 178 + i * 62, 17.5, '#ffffff', 'left', 800);
    text(ctx, stats, colR + 72, 200 + i * 62, 15, '#9fd8cb', 'left', 600);
  });
  text(ctx, 'THE TIDE-CREW', colR, 512, 16, '#ffb3c1', 'left', 900);
  wrapText(ctx, 'Tide Wraiths swarm, Brine Husks soak hits, Kelp Stalkers sprint 6, ' +
    'Spit Eels shoot from range 2–3, and the Drowned Captain rings the sunken bell.',
    colR + 8, 540, 460, 16, '#dceef5', 22, 550);
  screenButtons(ctx, ui, 640, 612, 340);
}

function drawOverlayScreen(ctx, ui) {
  // battle stays visible behind a dim veil for pause / clear / end screens
  ctx.fillStyle = 'rgba(5,14,24,0.72)';
  ctx.fillRect(0, 0, W, H);
  const cx = 640;
  card(ctx, cx - 360, 130, 720, 470, 'rgba(11,26,42,0.97)', 'rgba(242,165,65,0.7)');
  const info = ui.overlay ?? {};
  text(ctx, info.icon ?? '', cx, 196, 54, '#ffd166', 'center', 900);
  text(ctx, info.title ?? '', cx, 258, 44, '#ffe9c4', 'center', 900);
  let y = 300;
  for (const line of info.lines ?? []) {
    y = wrapText(ctx, line, cx - 300, y, 600, 18, '#dceef5', 25, 600) + 2;
    // centre the wrapped block roughly by re-drawing is overkill; left is fine
  }
  if (info.stats) {
    wrapText(ctx, info.stats, cx - 300, y + 14, 600, 17.5, '#9fd8cb', 24, 750);
  }
  screenButtons(ctx, ui, cx, 470, 400);
}

// ---------- entry point ----------

export function draw(ctx, ui) {
  ctx.save();
  if (ui.shake > 0) {
    const m = ui.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  if (ui.screen === 'title') {
    drawTitle(ctx, ui);
    ctx.restore();
    return;
  }
  // sea around the board
  const sea = ctx.createLinearGradient(0, 76, 0, H);
  sea.addColorStop(0, '#123a56');
  sea.addColorStop(1, '#0a2740');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 76, W, H - 76);
  drawTopBar(ctx, ui);
  const b = ui.battle;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrain(ctx, b, x, y, ui.time);
  if (b.map.goal === 'defend') {
    // lighthouse HP over its tile
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (tileChar(b, x, y) === 'L') {
        hpBar(ctx, tilePx(x) + 6, tilePy(y) - 4, TILE - 12, Math.max(0, b.lighthouseHp), b.lighthouseMax, 9);
        text(ctx, `Light ${Math.max(0, b.lighthouseHp)}`, tilePx(x) + TILE / 2, tilePy(y) - 14, 14, '#ffe9c4', 'center', 800);
      }
    }
  }
  drawDangerZone(ctx, ui);
  drawHighlights(ctx, ui);
  drawUnits(ctx, ui);
  drawFloaters(ctx, ui);
  drawObjective(ctx, ui);
  drawTurnOrder(ctx, ui);
  drawUnitCard(ctx, ui);
  drawButtons(ctx, ui);
  drawLog(ctx, ui);
  drawHintBar(ctx, ui);
  drawBanner(ctx, ui);
  if (ui.screen === 'help') drawHelp(ctx, ui);
  else if (ui.screen === 'pause' || ui.screen === 'mapclear' ||
           ui.screen === 'victory' || ui.screen === 'defeat') drawOverlayScreen(ctx, ui);
  ctx.restore();
}
