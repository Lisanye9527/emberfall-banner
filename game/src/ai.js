// Emberfall Banner — the Hollow Host's brain. Each foe scores every tile it
// can reach by what it could do from there, then takes the best plan:
// kill > hurt > close distance, with a taste for cover and against vents.

import { CLASSES, terrainAt } from './data.js';
import { reachableTiles, inRange, strikeDamage, hitChance, manhattan, key } from './rules.js';

function tileTaste(state, unit, x, y) {
  const tile = terrainAt(x, y);
  let score = 0;
  if (tile) {
    score += tile.cover * 0.12;          // cover keeps a foe alive
    score += tile.guard * 2;
    if (tile.vent) score -= 14;          // even the Hollow fear the vents
    if (tile.name === 'High cinder') score += 4;
  }
  // Standing next to the Captain stiffens a foe; standing alone invites focus.
  for (const ally of state.units) {
    if (ally.hp > 0 && ally.side === unit.side && ally.id !== unit.id) {
      if (manhattan(x, y, ally.x, ally.y) === 1) score += 1.5;
    }
  }
  return score;
}

function bestTargetFrom(state, unit, x, y) {
  let best = null;
  for (const foe of state.units) {
    if (foe.hp <= 0 || foe.side === unit.side) continue;
    if (!inRange(unit, foe, x, y)) continue;
    const damage = strikeDamage(unit, foe);
    const chance = hitChance(unit, foe, x, y) / 100;
    let value = damage * chance * 3;
    if (damage >= foe.hp) value += 60;                    // finish the wounded
    value += (1 - foe.hp / foe.maxHp) * 8;                // focus fire
    if (foe.cls === 'pyre' || foe.cls === 'archer') value += 4; // hunt the fragile
    if (!best || value > best.value) best = { target: foe, value };
  }
  return best;
}

// Returns { moveTo: {x,y}, targetId: string|null } for one foe's activation.
export function planFoeTurn(state, unit) {
  const reachable = reachableTiles(state, unit);
  const heroes = state.units.filter((u) => u.hp > 0 && u.side !== unit.side);
  let bestPlan = null;

  for (const k of reachable.keys()) {
    const [x, y] = k.split(',').map(Number);
    let score = tileTaste(state, unit, x, y);
    const shot = bestTargetFrom(state, unit, x, y);
    if (shot) {
      score += shot.value;
    } else if (heroes.length) {
      // No shot from here: value closing on the nearest hero, but a ranged
      // foe that is already close enough prefers to keep its distance.
      const nearest = Math.min(...heroes.map((h) => manhattan(x, y, h.x, h.y)));
      const ranged = CLASSES[unit.cls].range[1] >= 2;
      score += ranged ? -Math.abs(nearest - 3) * 3 : -nearest * 3;
    }
    // Prefer not to wander for nothing: staying put wins ties.
    if (x === unit.x && y === unit.y) score += 0.5;
    if (!bestPlan || score > bestPlan.score) {
      bestPlan = { score, moveTo: { x, y }, targetId: shot ? shot.target.id : null };
    }
  }
  return bestPlan || { moveTo: { x: unit.x, y: unit.y }, targetId: null };
}

// The Captain's Dread Rally: every living foe steadies (+shield) — the AI
// uses it when hurt or when two or more foes are in the fight beside him.
export function captainShouldRally(state, unit) {
  if (unit.cls !== 'captain' || unit.cooldown > 0) return false;
  const allies = state.units.filter((u) => u.hp > 0 && u.side === unit.side);
  return unit.hp <= unit.maxHp * 0.6 || allies.length >= 4;
}

export { key };
