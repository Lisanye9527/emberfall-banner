// Emberfall Banner — pure tactics rules: movement flood-fill, ranges, combat maths.
// No DOM, no canvas: every function takes plain state and returns plain answers,
// so the AI, the preview panel and the resolver all read the same numbers.

import { COLS, ROWS, CLASSES, terrainAt } from './data.js';

export const key = (x, y) => x + ',' + y;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function livingUnits(state) {
  return state.units.filter((u) => u.hp > 0);
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Dijkstra over terrain costs. Enemies block passage; allies may be passed
// through but not stopped on. Returns a Map of "x,y" -> {cost, from} so the
// caller can both highlight reachable tiles and rebuild the walked path.
export function reachableTiles(state, unit) {
  const cls = CLASSES[unit.cls];
  const best = new Map();
  const start = key(unit.x, unit.y);
  best.set(start, { cost: 0, from: null });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const tile = terrainAt(nx, ny);
      if (!tile || tile.cost === Infinity) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + tile.cost;
      if (cost > cls.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { cost, from: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Tiles occupied by anyone (including the mover's allies) are not destinations.
  for (const u of livingUnits(state)) {
    if (u.id !== unit.id) best.delete(key(u.x, u.y));
  }
  return best;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py });
    const node = reachable.get(k);
    k = node ? node.from : null;
  }
  return path;
}

// Attack range from a (possibly hypothetical) position. High cinder extends
// a bow or a hex by one tile, which is why the hills matter.
export function attackRange(unit, fromX = unit.x, fromY = unit.y) {
  const cls = CLASSES[unit.cls];
  let max = cls.range[1];
  const tile = terrainAt(fromX, fromY);
  if (tile && tile.name === 'High cinder' && max >= 2) max += 1;
  return [cls.range[0], max];
}

export function inRange(unit, target, fromX = unit.x, fromY = unit.y) {
  const [min, max] = attackRange(unit, fromX, fromY);
  const d = manhattan(fromX, fromY, target.x, target.y);
  return d >= min && d <= max;
}

// Tiles a unit could strike from where it stands — the red overlay.
export function threatTiles(state, unit, fromX = unit.x, fromY = unit.y) {
  const [min, max] = attackRange(unit, fromX, fromY);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = manhattan(fromX, fromY, x, y);
      if (d >= min && d <= max) tiles.push({ x, y });
    }
  }
  return tiles;
}

// The one place hit chance is decided: base 90, minus the defender's cover,
// plus 10 when the attacker holds high cinder, clamped to a readable band.
export function hitChance(attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  let chance = 90;
  const coverTile = terrainAt(defender.x, defender.y);
  if (coverTile) chance -= coverTile.cover;
  const highTile = terrainAt(fromX, fromY);
  if (highTile && highTile.name === 'High cinder') chance += 10;
  if (defender.shield > 0) chance -= 10;
  return Math.max(35, Math.min(100, chance));
}

// Damage after the defender's terrain guard and Bram's shield, floored at 1
// so a hit always matters. `bonus` carries ability modifiers.
export function strikeDamage(attacker, defender, bonus = 0) {
  const cls = CLASSES[attacker.cls];
  const tile = terrainAt(defender.x, defender.y);
  const guard = tile ? tile.guard : 0;
  const shield = defender.shield > 0 ? 2 : 0;
  return Math.max(1, cls.damage + bonus - guard - shield);
}

// What the preview panel shows before the player commits: damage, hit chance,
// whether the defender can answer, and the terrain story in plain words.
export function previewStrike(state, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const damage = strikeDamage(attacker, defender);
  const chance = hitChance(attacker, defender, fromX, fromY);
  const canCounter = defender.hp > damage && inRange(defender, attacker, defender.x, defender.y)
    && manhattan(defender.x, defender.y, fromX, fromY) >= CLASSES[defender.cls].range[0]
    && manhattan(defender.x, defender.y, fromX, fromY) <= attackRange(defender)[1];
  const tile = terrainAt(defender.x, defender.y);
  const notes = [];
  if (tile && tile.cover) notes.push(tile.name + ' cover −' + tile.cover + '% to hit');
  if (tile && tile.guard) notes.push(tile.name + ' soaks ' + tile.guard + ' damage');
  const high = terrainAt(fromX, fromY);
  if (high && high.name === 'High cinder') notes.push('High cinder: +10% to hit' + (CLASSES[attacker.cls].range[1] >= 2 ? ', +1 range' : ''));
  if (defender.shield > 0) notes.push('Warded: −10% to hit, −2 damage');
  return {
    damage,
    chance,
    lethal: damage >= defender.hp,
    counter: canCounter
      ? { damage: strikeDamage(defender, attacker), chance: hitChance(defender, attacker, defender.x, defender.y) }
      : null,
    notes,
  };
}

// Turn order for a round: fastest first, heroes win ties so the player
// usually opens, then roster order for full determinism.
export function buildTurnOrder(state) {
  return livingUnits(state)
    .slice()
    .sort((a, b) => {
      const bySpeed = CLASSES[b.cls].speed - CLASSES[a.cls].speed;
      if (bySpeed) return bySpeed;
      if (a.side !== b.side) return a.side === 'hero' ? -1 : 1;
      return a.rosterIndex - b.rosterIndex;
    })
    .map((u) => u.id);
}

export function sideAlive(state, side) {
  return state.units.some((u) => u.side === side && u.hp > 0);
}
