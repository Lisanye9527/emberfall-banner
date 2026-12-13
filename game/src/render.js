// Emberfall Banner — canvas renderer. Draws the ash-ridge board, terrain with
// readable silhouettes, distinct unit figures per class, move/range overlays
// that never hide the board, and combat effects. Pure drawing: state in,
// pixels out; all decisions live in rules.js and main.js.

import { COLS, ROWS, CLASSES, terrainAt, terrainKeyAt } from './data.js';

export const TILE = 72;
export const BOARD_X = 24;
export const BOARD_Y = 48;
export const CANVAS_W = BOARD_X * 2 + COLS * TILE;
export const CANVAS_H = BOARD_Y + ROWS * TILE + 24;

export const tileCenter = (x, y) => ({
  px: BOARD_X + x * TILE + TILE / 2,
  py: BOARD_Y + y * TILE + TILE / 2,
});

export function tileFromPixel(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

// Deterministic per-tile jitter so texture flecks never swim between frames.
function fleck(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function drawTileBase(ctx, x, y) {
  const tile = terrainAt(x, y);
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const grad = ctx.createLinearGradient(px, py, px, py + TILE);
  grad.addColorStop(0, tile.tint);
  grad.addColorStop(1, tile.edge);
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  // Ash flecks and cracks, seeded by position.
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let i = 0; i < 5; i++) {
    const fx = px + 6 + fleck(x, y, i) * (TILE - 12);
    const fy = py + 6 + fleck(x, y, i + 9) * (TILE - 12);
    ctx.fillRect(fx, fy, 3, 2);
  }
  ctx.fillStyle = 'rgba(255,240,210,0.10)';
  for (let i = 0; i < 3; i++) {
    const fx = px + 8 + fleck(x, y, i + 20) * (TILE - 16);
    const fy = py + 8 + fleck(x, y, i + 30) * (TILE - 16);
    ctx.fillRect(fx, fy, 4, 2);
  }
}

function drawCharwood(ctx, x, y) {
  const { px, py } = tileCenter(x, y);
  const trees = [[-18, 8, 1], [14, 12, 0.85], [0, -12, 1.1]];
  for (const [ox, oy, s] of trees) {
    ctx.strokeStyle = '#2e2419';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(px + ox, py + oy + 14 * s);
    ctx.lineTo(px + ox, py + oy - 6 * s);
    ctx.stroke();
    ctx.fillStyle = '#33482e';
    ctx.beginPath();
    ctx.moveTo(px + ox, py + oy - 30 * s);
    ctx.lineTo(px + ox - 15 * s, py + oy + 2 * s);
    ctx.lineTo(px + ox + 15 * s, py + oy + 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#425c3a';
    ctx.beginPath();
    ctx.moveTo(px + ox, py + oy - 30 * s);
    ctx.lineTo(px + ox - 9 * s, py + oy - 8 * s);
    ctx.lineTo(px + ox + 9 * s, py + oy - 8 * s);
    ctx.closePath();
    ctx.fill();
    // Ember tips: the wood is charred, a few branches still glow.
    ctx.fillStyle = 'rgba(255,140,60,0.85)';
    ctx.beginPath();
    ctx.arc(px + ox + 7 * s, py + oy - 4 * s, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHighCinder(ctx, x, y) {
  const { px, py } = tileCenter(x, y);
  ctx.fillStyle = '#7d6547';
  ctx.beginPath();
  ctx.moveTo(px - 30, py + 22);
  ctx.lineTo(px, py - 26);
  ctx.lineTo(px + 30, py + 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a8895e';
  ctx.beginPath();
  ctx.moveTo(px, py - 26);
  ctx.lineTo(px + 30, py + 22);
  ctx.lineTo(px + 4, py + 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(px - 9, py - 12);
  ctx.lineTo(px, py - 26);
  ctx.lineTo(px + 9, py - 12);
  ctx.lineTo(px + 3, py - 8);
  ctx.lineTo(px - 3, py - 11);
  ctx.closePath();
  ctx.fill();
  // A small banner marks the high ground.
  ctx.strokeStyle = '#3a2c1c';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(px + 12, py + 16);
  ctx.lineTo(px + 12, py - 16);
  ctx.stroke();
  ctx.fillStyle = '#c73e2e';
  ctx.beginPath();
  ctx.moveTo(px + 12, py - 16);
  ctx.lineTo(px + 27, py - 11);
  ctx.lineTo(px + 12, py - 6);
  ctx.closePath();
  ctx.fill();
}

function drawRuins(ctx, x, y) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  ctx.fillStyle = '#57525e';
  ctx.fillRect(px + 8, py + 16, 14, 44);
  ctx.fillRect(px + 48, py + 10, 14, 50);
  ctx.fillStyle = '#6e6878';
  ctx.fillRect(px + 8, py + 16, 14, 7);
  ctx.fillRect(px + 48, py + 10, 14, 7);
  ctx.fillRect(px + 5, py + 6, 60, 9);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(px + 26, py + 48, 18, 10);
  ctx.fillRect(px + 14, py + 58, 10, 6);
  ctx.strokeStyle = 'rgba(20,18,26,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px + 15, py + 24);
  ctx.lineTo(px + 12, py + 40);
  ctx.lineTo(px + 17, py + 52);
  ctx.stroke();
}

function drawEmberRiver(ctx, x, y, time) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const grad = ctx.createLinearGradient(px, py, px + TILE, py);
  grad.addColorStop(0, '#8f3418');
  grad.addColorStop(0.5, '#c65324');
  grad.addColorStop(1, '#8f3418');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  // Flowing bright seams, drifting south with time.
  ctx.strokeStyle = 'rgba(255,190,90,0.75)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i++) {
    const drift = ((time * 0.02 + fleck(x, y, i + 40) * 80) % 90) - 10;
    ctx.beginPath();
    ctx.moveTo(px + 12 + i * 22, py + drift);
    ctx.quadraticCurveTo(px + 18 + i * 22, py + drift + 12, px + 10 + i * 22, py + drift + 26);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,220,150,0.9)';
  for (let i = 0; i < 4; i++) {
    const bx = px + 8 + fleck(x, y, i + 50) * (TILE - 16);
    const by = py + ((fleck(x, y, i + 60) * TILE + time * 0.015) % TILE);
    ctx.beginPath();
    ctx.arc(bx, by, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBridge(ctx, x, y) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  ctx.fillStyle = '#6b5a43';
  ctx.fillRect(px, py + 8, TILE, TILE - 16);
  ctx.fillStyle = '#7d6a50';
  for (let i = 0; i < 6; i++) ctx.fillRect(px + 3 + i * 12, py + 10, 9, TILE - 20);
  ctx.fillStyle = '#4e3f2d';
  ctx.fillRect(px, py + 6, TILE, 5);
  ctx.fillRect(px, py + TILE - 11, TILE, 5);
  ctx.fillStyle = '#2e2419';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(px + 9 + i * 18, py + 8.5, 2, 0, Math.PI * 2);
    ctx.arc(px + 9 + i * 18, py + TILE - 8.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawVent(ctx, x, y, time) {
  const { px, py } = tileCenter(x, y);
  ctx.fillStyle = '#3d2b26';
  ctx.beginPath();
  ctx.ellipse(px, py + 6, 26, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  const pulse = 0.65 + 0.35 * Math.sin(time * 0.006 + x * 2 + y);
  ctx.fillStyle = 'rgba(255,' + Math.round(110 + 60 * pulse) + ',40,' + (0.55 + 0.35 * pulse) + ')';
  ctx.beginPath();
  ctx.ellipse(px, py + 6, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,230,170,0.95)';
  ctx.beginPath();
  ctx.ellipse(px, py + 6, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rising sparks warn that standing here burns.
  ctx.fillStyle = 'rgba(255,170,80,0.9)';
  for (let i = 0; i < 5; i++) {
    const rise = (time * 0.03 + fleck(x, y, i + 70) * 60) % 44;
    ctx.beginPath();
    ctx.arc(px - 12 + fleck(x, y, i + 80) * 24, py - rise, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTerrainFeature(ctx, x, y, time) {
  const k = terrainKeyAt(x, y);
  if (k === 'f') drawCharwood(ctx, x, y);
  else if (k === 'h') drawHighCinder(ctx, x, y);
  else if (k === 'r') drawRuins(ctx, x, y);
  else if (k === '~') drawEmberRiver(ctx, x, y, time);
  else if (k === '=') drawBridge(ctx, x, y);
  else if (k === 'v') drawVent(ctx, x, y, time);
}

// --- unit figures: one silhouette per class, readable at thumbnail size ---

function drawFigure(ctx, unit, px, py, time) {
  const cls = CLASSES[unit.cls];
  const bob = Math.sin(time * 0.004 + unit.rosterIndex * 1.7) * 1.6;
  const top = py - 6 + bob;
  ctx.save();
  ctx.translate(px, top);
  if (unit.side === 'foe') ctx.scale(-1, 1);

  // Legs / base robe
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 26, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (unit.cls === 'skitter') {
    // Low many-legged crawler, nothing like the upright figures.
    ctx.strokeStyle = '#24382f';
    ctx.lineWidth = 3.5;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(s * 8, 8 + i * 5);
        ctx.lineTo(s * 22, 2 + i * 8);
        ctx.lineTo(s * 26, 16 + i * 6);
        ctx.stroke();
      }
    }
    ctx.fillStyle = cls.coat;
    ctx.beginPath();
    ctx.ellipse(0, 8, 19, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cls.trim;
    ctx.beginPath();
    ctx.ellipse(10, 2, 9, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#12211b';
    ctx.beginPath();
    ctx.arc(14, 0, 2.4, 0, Math.PI * 2);
    ctx.arc(9, -3, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d8f3e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, 6);
    ctx.lineTo(24, 12);
    ctx.moveTo(13, 8);
    ctx.lineTo(19, 16);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const bulky = unit.cls === 'husk' || unit.cls === 'captain' || unit.cls === 'warden';
  const bodyW = bulky ? 17 : 13;

  if (unit.cls === 'captain') {
    // Tattered cape behind the Captain.
    ctx.fillStyle = '#17141f';
    ctx.beginPath();
    ctx.moveTo(-8, -14);
    ctx.lineTo(-24, 24);
    ctx.lineTo(-14, 18);
    ctx.lineTo(-8, 26);
    ctx.lineTo(-2, 12);
    ctx.closePath();
    ctx.fill();
  }

  // Torso
  ctx.fillStyle = cls.coat;
  ctx.beginPath();
  ctx.moveTo(-bodyW, 24);
  ctx.lineTo(-bodyW + 3, -12);
  ctx.quadraticCurveTo(0, -18, bodyW - 3, -12);
  ctx.lineTo(bodyW, 24);
  ctx.closePath();
  ctx.fill();
  // Belt and chest trim
  ctx.fillStyle = cls.trim;
  ctx.fillRect(-bodyW + 2, 10, bodyW * 2 - 4, 4);
  ctx.fillRect(-2, -14, 4, 24);

  // Head
  ctx.fillStyle = cls.skin;
  ctx.beginPath();
  ctx.arc(0, -22, 9, 0, Math.PI * 2);
  ctx.fill();

  if (unit.cls === 'blade') {
    ctx.fillStyle = '#22344d';
    ctx.beginPath();
    ctx.arc(0, -25, 9.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-9.5, -26, 19, 3);
    // Sword raised, shield forward.
    ctx.strokeStyle = '#dfe6ee';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(14, -6);
    ctx.lineTo(27, -26);
    ctx.stroke();
    ctx.strokeStyle = '#8a6a2f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(11, -2);
    ctx.lineTo(16, -9);
    ctx.stroke();
    ctx.fillStyle = '#31517d';
    ctx.beginPath();
    ctx.moveTo(-14, -8);
    ctx.lineTo(-24, -6);
    ctx.lineTo(-23, 12);
    ctx.quadraticCurveTo(-18, 18, -14, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8c15a';
    ctx.beginPath();
    ctx.arc(-18.5, 2, 3.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === 'archer') {
    ctx.fillStyle = '#2c4a36';
    ctx.beginPath();
    ctx.moveTo(-10, -24);
    ctx.quadraticCurveTo(0, -38, 10, -24);
    ctx.quadraticCurveTo(0, -19, -10, -24);
    ctx.fill();
    // Tall bow with a nocked arrow.
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(16, -6, 20, -1.25, 1.25);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,220,0.9)';
    ctx.lineWidth = 1.4;
    const bx = 16 + Math.cos(1.25) * 20;
    ctx.beginPath();
    ctx.moveTo(bx, -6 - Math.sin(1.25) * 20);
    ctx.lineTo(14, -6);
    ctx.lineTo(bx, -6 + Math.sin(1.25) * 20);
    ctx.stroke();
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(2, -6);
    ctx.lineTo(30, -6);
    ctx.stroke();
    // Quiver on the back.
    ctx.fillStyle = '#54402a';
    ctx.save();
    ctx.rotate(0.5);
    ctx.fillRect(-18, -16, 7, 20);
    ctx.restore();
  } else if (unit.cls === 'warden') {
    ctx.fillStyle = '#4c3357';
    ctx.beginPath();
    ctx.arc(0, -24, 10, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.fillRect(-2, -36, 4, 8);
    // Tower shield with a sun sigil.
    ctx.fillStyle = '#5b4370';
    ctx.beginPath();
    ctx.moveTo(10, -14);
    ctx.lineTo(28, -14);
    ctx.lineTo(28, 14);
    ctx.quadraticCurveTo(19, 24, 10, 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f2d7a0';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#f2d7a0';
    ctx.beginPath();
    ctx.arc(19, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    // Mace
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-14, 2);
    ctx.lineTo(-24, -14);
    ctx.stroke();
    ctx.fillStyle = '#b9c2cc';
    ctx.beginPath();
    ctx.arc(-25, -17, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === 'pyre') {
    // Pointed ember hat and a staff with a burning orb.
    ctx.fillStyle = '#6e2a1e';
    ctx.beginPath();
    ctx.moveTo(-12, -26);
    ctx.lineTo(3, -46);
    ctx.lineTo(11, -26);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-14, -28, 28, 4);
    ctx.strokeStyle = '#5a3d24';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(16, 24);
    ctx.lineTo(20, -22);
    ctx.stroke();
    const glow = 0.7 + 0.3 * Math.sin(time * 0.01);
    ctx.fillStyle = 'rgba(255,150,50,' + glow + ')';
    ctx.beginPath();
    ctx.arc(20, -27, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe6b0';
    ctx.beginPath();
    ctx.arc(20, -27, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === 'husk') {
    // Hollow eyes, cracked mask, gate-sized club.
    ctx.fillStyle = '#3a342b';
    ctx.beginPath();
    ctx.arc(0, -23, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0d0b09';
    ctx.beginPath();
    ctx.arc(-4, -24, 2.6, 0, Math.PI * 2);
    ctx.arc(4, -24, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,60,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.lineTo(-2, -24);
    ctx.lineTo(2, -16);
    ctx.stroke();
    ctx.strokeStyle = '#54483a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(15, 4);
    ctx.lineTo(28, -20);
    ctx.stroke();
    ctx.fillStyle = '#6b5d4a';
    ctx.beginPath();
    ctx.arc(29, -23, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === 'hexer') {
    ctx.fillStyle = '#2c2542';
    ctx.beginPath();
    ctx.moveTo(-11, -18);
    ctx.quadraticCurveTo(-12, -38, 2, -40);
    ctx.quadraticCurveTo(13, -36, 11, -18);
    ctx.quadraticCurveTo(0, -12, -11, -18);
    ctx.fill();
    ctx.fillStyle = '#c9a7eb';
    ctx.beginPath();
    ctx.arc(-3, -24, 2, 0, Math.PI * 2);
    ctx.arc(4, -24, 2, 0, Math.PI * 2);
    ctx.fill();
    // Curved ritual dagger and a floating hex orb.
    ctx.strokeStyle = '#d8c8f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.quadraticCurveTo(26, -6, 24, -18);
    ctx.stroke();
    const pulse = 0.65 + 0.35 * Math.sin(time * 0.008 + 2);
    ctx.fillStyle = 'rgba(170,120,240,' + pulse + ')';
    ctx.beginPath();
    ctx.arc(-19, -18 + Math.sin(time * 0.005) * 3, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (unit.cls === 'captain') {
    // Horned helm, red plume, long spear.
    ctx.fillStyle = '#2b2833';
    ctx.beginPath();
    ctx.arc(0, -24, 10.5, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.strokeStyle = '#cfc4b0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-9, -28);
    ctx.quadraticCurveTo(-20, -34, -21, -22);
    ctx.moveTo(9, -28);
    ctx.quadraticCurveTo(20, -34, 21, -22);
    ctx.stroke();
    ctx.fillStyle = '#e0453a';
    ctx.beginPath();
    ctx.moveTo(-3, -34);
    ctx.quadraticCurveTo(6, -44, 14, -36);
    ctx.quadraticCurveTo(5, -32, -3, -30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath();
    ctx.arc(-3.5, -22, 2, 0, Math.PI * 2);
    ctx.arc(3.5, -22, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a7a5c';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(17, 24);
    ctx.lineTo(23, -30);
    ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath();
    ctx.moveTo(23, -42);
    ctx.lineTo(19, -29);
    ctx.lineTo(27, -29);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawUnit(ctx, state, unit, view, time) {
  const pos = unit.renderPos || tileCenter(unit.x, unit.y);
  const isActive = state.activeId === unit.id && !state.over;
  const acted = state.acted.has(unit.id);
  // Side ring: gold for the banner, ember-red for the Host.
  ctx.strokeStyle = unit.side === 'hero' ? 'rgba(232,193,90,0.95)' : 'rgba(224,69,58,0.95)';
  ctx.lineWidth = isActive ? 4 : 2.5;
  ctx.beginPath();
  ctx.ellipse(pos.px, pos.py + 24, 24, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (isActive) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.008);
    ctx.strokeStyle = 'rgba(255,240,190,' + (0.35 + 0.45 * pulse) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pos.px, pos.py + 24, 29 + pulse * 3, 11 + pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Bouncing marker over the active unit.
    const my = pos.py - 58 + Math.sin(time * 0.01) * 4;
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.moveTo(pos.px - 8, my);
    ctx.lineTo(pos.px + 8, my);
    ctx.lineTo(pos.px, my + 11);
    ctx.closePath();
    ctx.fill();
  }
  ctx.save();
  if (acted && !isActive) ctx.globalAlpha = 0.55;
  if (unit.flash > 0) {
    ctx.shadowColor = 'rgba(255,90,60,0.95)';
    ctx.shadowBlur = 18 * unit.flash;
  }
  drawFigure(ctx, unit, pos.px, pos.py, time);
  ctx.restore();

  // Name + HP bar, always legible.
  const barW = 46;
  const bx = pos.px - barW / 2;
  const by = pos.py + 30;
  ctx.fillStyle = 'rgba(12,10,8,0.72)';
  ctx.fillRect(bx - 2, by - 13, barW + 4, 22);
  ctx.fillStyle = '#f3ead8';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(unit.name, pos.px, by - 3);
  ctx.fillStyle = '#3a332a';
  ctx.fillRect(bx, by, barW, 6);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7fc25e' : frac > 0.25 ? '#e8c15a' : '#e0453a';
  ctx.fillRect(bx, by, barW * frac, 6);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, barW, 6);
  if (unit.shield > 0) {
    ctx.fillStyle = '#bfe3ff';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.fillText('⛨', pos.px + 27, by + 5);
  }
}

function drawOverlays(ctx, state, view, time) {
  // Threat (attack range) first, under move tiles, both translucent so the
  // terrain and figures stay readable.
  if (view.threatTiles) {
    ctx.fillStyle = 'rgba(224,69,58,0.34)';
    for (const t of view.threatTiles) {
      ctx.fillRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
    }
    ctx.strokeStyle = 'rgba(255,110,90,0.75)';
    ctx.lineWidth = 1.5;
    for (const t of view.threatTiles) {
      ctx.strokeRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (view.moveTiles) {
    for (const t of view.moveTiles) {
      const px = BOARD_X + t.x * TILE;
      const py = BOARD_Y + t.y * TILE;
      ctx.fillStyle = 'rgba(64,190,200,0.30)';
      ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = 'rgba(140,235,240,0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      const { px: cx, py: cy } = tileCenter(t.x, t.y);
      ctx.fillStyle = 'rgba(220,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(cx, cy + 22, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (view.targetTiles) {
    for (const t of view.targetTiles) {
      const { px, py } = tileCenter(t.x, t.y);
      const pulse = 0.6 + 0.4 * Math.sin(time * 0.012);
      ctx.strokeStyle = 'rgba(255,80,60,' + pulse + ')';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(px, py + 4, 27, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px - 34, py + 4);
      ctx.lineTo(px - 22, py + 4);
      ctx.moveTo(px + 22, py + 4);
      ctx.lineTo(px + 34, py + 4);
      ctx.moveTo(px, py - 30);
      ctx.lineTo(px, py - 18);
      ctx.stroke();
    }
  }
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,240,190,0.95)';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const { px, py } = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(px, py + 18);
      else ctx.lineTo(px, py + 18);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const end = view.path[view.path.length - 1];
    const { px, py } = tileCenter(end.x, end.y);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(px, py + 18, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (view.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(BOARD_X + view.hover.x * TILE + 1.5, BOARD_Y + view.hover.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
  if (view.cursor) {
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3;
    const px = BOARD_X + view.cursor.x * TILE;
    const py = BOARD_Y + view.cursor.y * TILE;
    const L = 14;
    ctx.beginPath();
    ctx.moveTo(px + 2, py + L); ctx.lineTo(px + 2, py + 2); ctx.lineTo(px + L, py + 2);
    ctx.moveTo(px + TILE - L, py + 2); ctx.lineTo(px + TILE - 2, py + 2); ctx.lineTo(px + TILE - 2, py + L);
    ctx.moveTo(px + TILE - 2, py + TILE - L); ctx.lineTo(px + TILE - 2, py + TILE - 2); ctx.lineTo(px + TILE - L, py + TILE - 2);
    ctx.moveTo(px + L, py + TILE - 2); ctx.lineTo(px + 2, py + TILE - 2); ctx.lineTo(px + 2, py + TILE - L);
    ctx.stroke();
  }
}

function drawEffects(ctx, view) {
  for (const fx of view.effects) {
    const t = Math.min(1, fx.age / fx.life);
    if (fx.kind === 'arrow' || fx.kind === 'bolt' || fx.kind === 'fireball') {
      const px = fx.from.px + (fx.to.px - fx.from.px) * t;
      const py = fx.from.py - 18 + (fx.to.py - 18 - (fx.from.py - 18)) * t - Math.sin(t * Math.PI) * 46;
      ctx.strokeStyle = fx.kind === 'arrow' ? 'rgba(240,230,200,0.95)' : fx.kind === 'bolt' ? 'rgba(190,140,255,0.95)' : 'rgba(255,150,60,0.95)';
      ctx.lineWidth = fx.kind === 'fireball' ? 9 : 3;
      ctx.beginPath();
      ctx.moveTo(px - (fx.to.px - fx.from.px) * 0.10, py + 14);
      ctx.lineTo(px, py);
      ctx.stroke();
      if (fx.kind === 'fireball') {
        ctx.fillStyle = 'rgba(255,120,40,0.45)';
        ctx.beginPath();
        ctx.arc(px, py, 19, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = fx.kind === 'fireball' ? '#ffd9a0' : '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, fx.kind === 'fireball' ? 11 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.kind === 'slash') {
      ctx.strokeStyle = 'rgba(255,245,220,' + (1 - t) + ')';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(fx.to.px, fx.to.py, 26, -2.2 + t * 2.4, -1.2 + t * 2.4);
      ctx.stroke();
    } else if (fx.kind === 'burst') {
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + fx.seed;
        const dist = t * 52;
        ctx.fillStyle = fx.color;
        ctx.globalAlpha = 1 - t;
        ctx.beginPath();
        ctx.arc(fx.to.px + Math.cos(ang) * dist, fx.to.py + Math.sin(ang) * dist * 0.7 - t * 14, 4 - t * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(fx.to.px, fx.to.py + 16, 20 + t * 34, 8 + t * 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'heal') {
      ctx.fillStyle = 'rgba(150,240,170,' + (1 - t) + ')';
      ctx.font = 'bold 20px Georgia, serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        ctx.fillText('+', fx.to.px - 18 + i * 18, fx.to.py - 10 - t * 34 - i * 7);
      }
    }
  }
  for (const f of view.floaters) {
    const t = Math.min(1, f.age / f.life);
    ctx.globalAlpha = t < 0.75 ? 1 : 1 - (t - 0.75) * 4;
    ctx.font = 'bold ' + f.size + 'px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,8,6,0.85)';
    const py = f.py - t * 42;
    ctx.strokeText(f.text, f.px, py);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.px, py);
    ctx.globalAlpha = 1;
  }
}

export function drawScene(ctx, state, view, time) {
  // Backdrop: dusk ash sky above the board, dark earth below.
  const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  sky.addColorStop(0, '#2b2333');
  sky.addColorStop(0.35, '#4a3540');
  sky.addColorStop(1, '#241c18');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Distant ember peaks along the top edge.
  ctx.fillStyle = 'rgba(20,16,24,0.85)';
  ctx.beginPath();
  ctx.moveTo(0, BOARD_Y);
  const peaks = [0, 26, 8, 34, 14, 40, 10, 30, 18, 38, 6, 28, 12];
  peaks.forEach((h, i) => ctx.lineTo((i / (peaks.length - 1)) * CANVAS_W, BOARD_Y - h));
  ctx.lineTo(CANVAS_W, BOARD_Y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,170,90,0.8)';
  for (let i = 0; i < 26; i++) {
    const sx = fleck(i, 3, 7) * CANVAS_W;
    const sy = 4 + fleck(i, 5, 11) * 30;
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Board frame
  ctx.fillStyle = '#171310';
  ctx.fillRect(BOARD_X - 6, BOARD_Y - 6, COLS * TILE + 12, ROWS * TILE + 12);
  ctx.strokeStyle = '#8a6a3f';
  ctx.lineWidth = 2;
  ctx.strokeRect(BOARD_X - 6, BOARD_Y - 6, COLS * TILE + 12, ROWS * TILE + 12);

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTileBase(ctx, x, y);
  }
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainFeature(ctx, x, y, time);
  }
  // Grid lines over terrain, under units.
  ctx.strokeStyle = 'rgba(24,18,12,0.35)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath();
    ctx.moveTo(BOARD_X + x * TILE, BOARD_Y);
    ctx.lineTo(BOARD_X + x * TILE, BOARD_Y + ROWS * TILE);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath();
    ctx.moveTo(BOARD_X, BOARD_Y + y * TILE);
    ctx.lineTo(BOARD_X + COLS * TILE, BOARD_Y + y * TILE);
    ctx.stroke();
  }

  drawOverlays(ctx, state, view, time);

  // Units back-to-front so southern figures overlap northern ones.
  const sorted = state.units.filter((u) => u.hp > 0).slice().sort((a, b) => a.y - b.y);
  for (const unit of sorted) drawUnit(ctx, state, unit, view, time);

  drawEffects(ctx, view);

  if (view.banner) {
    const t = Math.min(1, view.banner.age / view.banner.life);
    const alpha = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = 'rgba(14,10,10,0.78)';
    ctx.fillRect(0, CANVAS_H / 2 - 52, CANVAS_W, 104);
    ctx.fillStyle = '#e8c15a';
    ctx.fillRect(0, CANVAS_H / 2 - 52, CANVAS_W, 3);
    ctx.fillRect(0, CANVAS_H / 2 + 49, CANVAS_W, 3);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ecd2';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText(view.banner.title, CANVAS_W / 2, CANVAS_H / 2 + 2);
    ctx.fillStyle = '#d8c9a8';
    ctx.font = 'italic 19px Georgia, serif';
    ctx.fillText(view.banner.sub, CANVAS_W / 2, CANVAS_H / 2 + 32);
    ctx.globalAlpha = 1;
  }
}
