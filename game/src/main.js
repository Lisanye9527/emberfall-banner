// Emberfall Banner — game controller. Owns the battle state, the turn
// machine, player input, combat resolution with readable feedback, the foe
// activations driven by ai.js, and the side panel. Drawing is render.js;
// numbers are rules.js; this file only sequences them.

import { CLASSES, ROSTER, terrainAt } from './data.js';
import {
  reachableTiles, pathTo, threatTiles, inRange, previewStrike,
  strikeDamage, hitChance, buildTurnOrder, sideAlive, unitAt, key, manhattan,
} from './rules.js';
import { planFoeTurn, captainShouldRally } from './ai.js';
import { drawScene, tileCenter, tileFromPixel, CANVAS_W, CANVAS_H } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

const el = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

// Seeded RNG: the same seed replays the same battle, which the screenshot
// presets rely on; ordinary play seeds from the clock.
let rngState = (Number(params.get('seed')) || (SHOT ? 7 : Date.now() % 100000)) >>> 0;
function rng() {
  rngState = (rngState + 0x6D2B79F5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rollPercent = () => Math.floor(rng() * 100) + 1;

const CLASS_ICON = {
  blade: '⚔', archer: '🏹', warden: '🛡', pyre: '🔥',
  husk: '👹', skitter: '🕷', hexer: '🔮', captain: '♞',
};

let state;
let view;
let phase = 'move';        // move | act | ability | busy | over
let movedFrom = null;      // {x, y} before this turn's move, for undo
let reachable = new Map(); // current hero's reachable tiles
let busy = false;

function makeUnits() {
  return ROSTER.map(([id, name, cls, side, x, y], i) => ({
    id, name, cls, side, x, y,
    hp: CLASSES[cls].hp, maxHp: CLASSES[cls].hp,
    cooldown: 0, shield: 0, rosterIndex: i,
    renderPos: tileCenter(x, y), flash: 0,
  }));
}

function newBattle() {
  state = {
    units: makeUnits(),
    round: 1,
    order: [],
    turnIndex: 0,
    activeId: null,
    acted: new Set(),
    over: false,
    stats: { dealt: 0, taken: 0, kills: 0, misses: 0 },
  };
  view = {
    moveTiles: null, threatTiles: null, targetTiles: null,
    path: null, hover: null, cursor: null,
    effects: [], floaters: [], banner: null,
  };
  el('log').innerHTML = '';
  el('end-overlay').classList.add('hidden');
  log('The Banner crosses the ash ridge. The Hollow Host holds the far bank.', 'system');
  log('Defeat every foe. The bridge is the only way over the ember river.', 'system');
  startRound(true);
}

const unitById = (id) => state.units.find((u) => u.id === id);
const activeUnit = () => unitById(state.activeId);

function log(text, kind = '') {
  const li = document.createElement('li');
  li.textContent = text;
  if (kind) li.className = kind;
  const list = el('log');
  list.prepend(li);
  while (list.children.length > 9) list.lastChild.remove();
}

function floater(unit, text, color, size = 21) {
  const { px, py } = tileCenter(unit.x, unit.y);
  view.floaters.push({ px, py: py - 34, text, color, size, age: 0, life: 1300 });
}

function banner(title, sub) {
  view.banner = { title, sub, age: 0, life: 1700 };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, SHOT ? Math.min(ms, 30) : ms));

// ---------------------------------------------------------------- turn flow

function startRound(first = false) {
  state.order = buildTurnOrder(state);
  state.turnIndex = 0;
  state.acted = new Set();
  if (!first) {
    banner('ROUND ' + state.round, 'The ember river rises. Hold the bridge!');
    sfx.turn();
    log('— Round ' + state.round + ' —', 'system');
  }
  updatePanel();
  beginTurn();
}

async function beginTurn() {
  // Skip the dead; a fresh round begins when the order is spent.
  while (state.turnIndex < state.order.length) {
    const unit = unitById(state.order[state.turnIndex]);
    if (unit.hp > 0) break;
    state.turnIndex++;
  }
  if (state.turnIndex >= state.order.length) {
    state.round++;
    startRound();
    return;
  }
  const unit = unitById(state.order[state.turnIndex]);
  state.activeId = unit.id;
  movedFrom = null;
  phase = 'move';
  if (unit.cooldown > 0) unit.cooldown--;
  if (unit.shield > 0) unit.shield--;

  // Ember vents burn whoever starts a turn standing on one.
  const tile = terrainAt(unit.x, unit.y);
  if (tile && tile.vent) {
    unit.hp -= tile.vent;
    unit.flash = 1;
    floater(unit, '−' + tile.vent + ' vent', '#ffb347', 18);
    log(unit.name + ' is scorched by the ember vent (−' + tile.vent + ').', unit.side);
    sfx.hit();
    if (await checkDeath(unit)) { endTurn(); return; }
    await sleep(420);
  }

  updatePanel();
  if (unit.side === 'foe' && SHOT) {
    // Screenshot presets pose the battle; the Host holds still for the camera.
    refreshOverlays();
  } else if (unit.side === 'foe') {
    phase = 'busy';
    busy = true;
    refreshOverlays();
    await sleep(520);
    await runFoeTurn(unit);
    busy = false;
    if (!state.over) endTurn();
  } else {
    refreshOverlays();
    el('hint').textContent = unit.name + ' to act: click a teal tile to move, a red-ringed foe to strike, or use ' +
      CLASSES[unit.cls].abilityName + '.';
  }
}

function endTurn() {
  if (state.over) return;
  state.acted.add(state.activeId);
  state.turnIndex++;
  view.moveTiles = view.threatTiles = view.targetTiles = view.path = null;
  hidePreview();
  beginTurn();
}

function refreshOverlays() {
  const unit = activeUnit();
  view.path = null;
  if (!unit || state.over || unit.side !== 'hero' || busy) {
    view.moveTiles = view.threatTiles = view.targetTiles = null;
    updateButtons();
    return;
  }
  if (phase === 'ability') {
    view.moveTiles = null;
    view.threatTiles = abilityTiles(unit);
    view.targetTiles = abilityTargets(unit).map((u) => ({ x: u.x, y: u.y }));
  } else {
    reachable = phase === 'move' ? reachableTiles(state, unit) : new Map();
    view.moveTiles = [...reachable.keys()]
      .map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; })
      .filter((t) => !(t.x === unit.x && t.y === unit.y));
    view.threatTiles = threatTiles(state, unit);
    view.targetTiles = state.units
      .filter((u) => u.hp > 0 && u.side === 'foe' && inRange(unit, u))
      .map((u) => ({ x: u.x, y: u.y }));
  }
  updateButtons();
}

// ------------------------------------------------------------- combat core

async function animateMove(unit, path) {
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    const steps = 9;
    for (let s = 1; s <= steps; s++) {
      unit.renderPos = {
        px: from.px + (to.px - from.px) * (s / steps),
        py: from.py + (to.py - from.py) * (s / steps) - Math.sin((s / steps) * Math.PI) * 7,
      };
      await sleep(22);
    }
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.renderPos = tileCenter(unit.x, unit.y);
}

function attackEffect(attacker, defender) {
  const from = tileCenter(attacker.x, attacker.y);
  const to = tileCenter(defender.x, defender.y);
  const ranged = CLASSES[attacker.cls].range[1] >= 2 && manhattan(attacker.x, attacker.y, defender.x, defender.y) > 1;
  if (attacker.cls === 'pyre') { sfx.fireball(); return { kind: 'fireball', from, to, age: 0, life: 460 }; }
  if (attacker.cls === 'hexer') { sfx.hex(); return { kind: 'bolt', from, to, age: 0, life: 420 }; }
  if (ranged) { sfx.arrow(); return { kind: 'arrow', from, to, age: 0, life: 380 }; }
  sfx.slash();
  return { kind: 'slash', from, to, age: 0, life: 340 };
}

// One strike, with the reason for a miss spelled out — cover, ward, or fate.
async function resolveStrike(attacker, defender, bonus = 0, label = null) {
  const chance = hitChance(attacker, defender);
  const damage = strikeDamage(attacker, defender, bonus);
  view.effects.push(attackEffect(attacker, defender));
  await sleep(400);
  const roll = rollPercent();
  const verb = label || 'strikes';
  if (roll <= chance) {
    defender.hp -= damage;
    defender.flash = 1;
    floater(defender, '−' + damage, defender.side === 'foe' ? '#ffd9a0' : '#ff9d8a', 24);
    view.effects.push({
      kind: 'burst', to: tileCenter(defender.x, defender.y),
      color: 'rgba(255,170,80,0.95)', seed: rng() * 6, age: 0, life: 520,
    });
    sfx.hit();
    log(attacker.name + ' ' + verb + ' ' + defender.name + ' for ' + damage +
      ' (' + chance + '% to hit).', attacker.side);
    if (attacker.side === 'hero') state.stats.dealt += damage;
    else state.stats.taken += damage;
    await sleep(430);
    return true;
  }
  const tile = terrainAt(defender.x, defender.y);
  const reason = tile && tile.cover >= 20 ? tile.name + ' cover'
    : defender.shield > 0 ? 'the ward turns it aside'
    : 'a desperate dodge';
  floater(defender, 'MISS', '#cfe3ff', 20);
  log(attacker.name + ' misses ' + defender.name + ' — ' + reason +
    ' (needed ≤' + chance + ', rolled ' + roll + ').', attacker.side);
  if (attacker.side === 'hero') state.stats.misses++;
  sfx.miss();
  await sleep(430);
  return false;
}

async function checkDeath(unit) {
  if (unit.hp > 0) return false;
  unit.hp = 0;
  view.effects.push({
    kind: 'burst', to: tileCenter(unit.x, unit.y),
    color: unit.side === 'foe' ? 'rgba(255,120,70,0.95)' : 'rgba(160,190,255,0.95)',
    seed: rng() * 6, age: 0, life: 800,
  });
  floater(unit, unit.side === 'foe' ? 'FALLEN' : 'DOWN', '#ffffff', 22);
  log(unit.name + ' (' + CLASSES[unit.cls].title + ') falls!', 'system');
  sfx.death();
  if (unit.side === 'foe') state.stats.kills++;
  updatePanel();
  await sleep(560);
  checkBattleEnd();
  return true;
}

function checkBattleEnd() {
  if (state.over) return true;
  if (!sideAlive(state, 'foe')) return finishBattle(true);
  if (!sideAlive(state, 'hero')) return finishBattle(false);
  return false;
}

function finishBattle(won) {
  state.over = true;
  phase = 'over';
  view.moveTiles = view.threatTiles = view.targetTiles = view.path = null;
  const survivors = state.units.filter((u) => u.side === 'hero' && u.hp > 0);
  el('end-title').textContent = won ? '⚑ VICTORY' : 'THE BANNER FALLS';
  el('end-text').textContent = won
    ? 'The Hollow Host breaks on the far bank. Vesskar\'s dread banner smoulders in the ember river, and the ridge is yours.'
    : 'The last of the Banner falls on the ash. The Host keeps the bridge — this time.';
  el('end-stats').innerHTML =
    '<span class="stat-pill">Rounds <b>' + state.round + '</b></span>' +
    '<span class="stat-pill">Heroes standing <b>' + survivors.length + '/4</b></span>' +
    '<span class="stat-pill">Damage dealt <b>' + state.stats.dealt + '</b></span>' +
    '<span class="stat-pill">Foes felled <b>' + state.stats.kills + '/6</b></span>';
  el('end-overlay').classList.remove('hidden');
  if (won) sfx.victory(); else sfx.defeat();
  updatePanel();
  return true;
}

// Attack + possible counterattack, then the turn ends.
async function heroAttack(defender) {
  const attacker = activeUnit();
  busy = true;
  phase = 'busy';
  refreshOverlays();
  await resolveStrike(attacker, defender);
  if (await checkDeath(defender)) { busy = false; if (!state.over) endTurn(); return; }
  if (inRange(defender, attacker)) {
    log(defender.name + ' counterattacks!', defender.side);
    await sleep(300);
    await resolveStrike(defender, attacker, -2, 'counters');
    if (await checkDeath(attacker)) { busy = false; if (!state.over) endTurn(); return; }
  }
  busy = false;
  updatePanel();
  if (!state.over) endTurn();
}

// --------------------------------------------------------------- abilities

function abilityTiles(unit) {
  const ability = CLASSES[unit.cls].ability;
  if (ability === 'cleave') return threatTiles(state, unit);
  if (ability === 'mend') {
    const tiles = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) {
      if (manhattan(unit.x, unit.y, x, y) <= 2) tiles.push({ x, y });
    }
    return tiles;
  }
  // Volley and fireball reach a little past the basic attack.
  const max = ability === 'volley' ? 4 : 3;
  const tiles = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) {
    const d = manhattan(unit.x, unit.y, x, y);
    if (d >= 1 && d <= max) tiles.push({ x, y });
  }
  return tiles;
}

function abilityTargets(unit) {
  const ability = CLASSES[unit.cls].ability;
  if (ability === 'mend') {
    return state.units.filter((u) => u.hp > 0 && u.side === 'hero' && manhattan(unit.x, unit.y, u.x, u.y) <= 2);
  }
  if (ability === 'cleave') {
    return state.units.filter((u) => u.hp > 0 && u.side === 'foe' && manhattan(unit.x, unit.y, u.x, u.y) === 1);
  }
  const max = ability === 'volley' ? 4 : 3;
  return state.units.filter((u) => u.hp > 0 && u.side === 'foe' && manhattan(unit.x, unit.y, u.x, u.y) <= max);
}

async function useAbility(target) {
  const unit = activeUnit();
  const cls = CLASSES[unit.cls];
  busy = true;
  phase = 'busy';
  unit.cooldown = cls.cooldown;
  refreshOverlays();

  if (cls.ability === 'cleave') {
    log(unit.name + ' unleashes Cleave!', 'hero');
    const foes = abilityTargets(unit);
    view.effects.push({ kind: 'slash', from: tileCenter(unit.x, unit.y), to: tileCenter(unit.x, unit.y), age: 0, life: 420 });
    sfx.slash();
    await sleep(360);
    for (const foe of foes) await resolveStrike(unit, foe, 0, 'cleaves');
    for (const foe of foes) await checkDeath(foe);
  } else if (cls.ability === 'mend') {
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed;
    target.shield = 2;
    view.effects.push({ kind: 'heal', to: tileCenter(target.x, target.y), age: 0, life: 800 });
    floater(target, '+' + healed + ' ⛨', '#9fe8b0', 22);
    log(unit.name + ' mends ' + target.name + ' (+' + healed + ' HP, warded).', 'hero');
    sfx.heal();
    await sleep(650);
  } else if (cls.ability === 'fireball') {
    log(unit.name + ' hurls a Fireball at ' + target.name + '!', 'hero');
    await resolveStrike(unit, target, 2, 'fireballs');
    const splash = state.units.filter((u) => u.hp > 0 && u.side === 'foe' && u.id !== target.id &&
      manhattan(u.x, u.y, target.x, target.y) === 1);
    for (const foe of splash) {
      foe.hp -= 4;
      foe.flash = 1;
      floater(foe, '−4 splash', '#ffb347', 17);
      log('Ember splash scorches ' + foe.name + ' (−4).', 'hero');
      state.stats.dealt += 4;
    }
    await sleep(420);
    await checkDeath(target);
    for (const foe of splash) await checkDeath(foe);
  } else if (cls.ability === 'volley') {
    log(unit.name + ' calls an Ember Volley on ' + target.name + '\'s ground!', 'hero');
    const victims = state.units.filter((u) => u.hp > 0 && u.side === 'foe' &&
      Math.abs(u.x - target.x) <= 1 && Math.abs(u.y - target.y) <= 1);
    for (const foe of victims) {
      view.effects.push({
        kind: 'arrow', from: tileCenter(unit.x, unit.y),
        to: tileCenter(foe.x, foe.y), age: -victims.indexOf(foe) * 90, life: 460,
      });
    }
    sfx.arrow();
    await sleep(560);
    for (const foe of victims) {
      foe.hp -= 6;
      foe.flash = 1;
      floater(foe, '−6 volley', '#ffd9a0', 18);
      state.stats.dealt += 6;
    }
    log('The volley lands on ' + victims.length + ' foe(s) for 6 each.', 'hero');
    sfx.hit();
    await sleep(480);
    for (const foe of victims) await checkDeath(foe);
  }

  busy = false;
  updatePanel();
  if (!state.over) endTurn();
}

// ------------------------------------------------------------------ foe AI

async function runFoeTurn(unit) {
  if (captainShouldRally(state, unit)) {
    unit.cooldown = CLASSES[unit.cls].cooldown;
    for (const foe of state.units) {
      if (foe.hp > 0 && foe.side === 'foe') foe.shield = 2;
    }
    banner('DREAD RALLY', 'Vesskar steadies the Host — every foe is warded.');
    log('Vesskar rallies the Host: all foes warded (⛨).', 'foe');
    sfx.hex();
    await sleep(900);
    return;
  }
  const plan = planFoeTurn(state, unit);
  if (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y) {
    const reach = reachableTiles(state, unit);
    if (reach.has(key(plan.moveTo.x, plan.moveTo.y))) {
      await animateMove(unit, pathTo(reach, plan.moveTo.x, plan.moveTo.y));
    }
  }
  const target = plan.targetId ? unitById(plan.targetId) : null;
  if (target && target.hp > 0 && inRange(unit, target)) {
    let bonus = 0;
    let label = 'strikes';
    if (unit.cooldown === 0 && CLASSES[unit.cls].ability !== 'rally') {
      bonus = 3;
      label = 'uses ' + CLASSES[unit.cls].abilityName + ' on';
      unit.cooldown = CLASSES[unit.cls].cooldown;
    }
    await resolveStrike(unit, target, bonus, label);
    if (await checkDeath(target)) return;
    if (target.side === 'hero' && inRange(target, unit)) {
      log(target.name + ' counterattacks!', 'hero');
      await sleep(300);
      await resolveStrike(target, unit, -2, 'counters');
      await checkDeath(unit);
    }
  } else {
    log(unit.name + ' advances, watching the bridge.', 'foe');
    await sleep(320);
  }
  updatePanel();
}

// ------------------------------------------------------------------- panel

function updatePanel() {
  const unit = activeUnit();
  const heroes = state.units.filter((u) => u.side === 'hero' && u.hp > 0).length;
  const foes = state.units.filter((u) => u.side === 'foe' && u.hp > 0).length;
  el('round-label').textContent = 'ROUND ' + state.round;
  el('army-label').textContent = '⚑ Banner ' + heroes + ' · Host ' + foes;
  if (unit) {
    const cls = CLASSES[unit.cls];
    el('active-name').textContent = CLASS_ICON[unit.cls] + ' ' + unit.name;
    el('active-class').textContent = cls.title + (unit.side === 'hero' ? ' · your move' : ' · enemy turn');
    const range = cls.range[0] === cls.range[1] ? cls.range[0] : cls.range[0] + '–' + cls.range[1];
    el('active-stats').innerHTML =
      '<span class="stat-pill">HP <b>' + unit.hp + '/' + unit.maxHp + '</b></span>' +
      '<span class="stat-pill">Move <b>' + cls.move + '</b></span>' +
      '<span class="stat-pill">Range <b>' + range + '</b></span>' +
      '<span class="stat-pill">Damage <b>' + cls.damage + '</b></span>' +
      '<span class="stat-pill">Speed <b>' + cls.speed + '</b></span>' +
      (unit.shield > 0 ? '<span class="stat-pill">⛨ <b>warded</b></span>' : '');
    el('active-blurb').textContent = cls.blurb;
  }
  // Turn-order strip: one chip per unit in this round's order.
  const strip = el('turn-strip');
  strip.innerHTML = '<span class="strip-label">TURN ORDER</span>';
  for (const id of state.order) {
    const u = unitById(id);
    const chip = document.createElement('div');
    chip.className = 'turn-chip ' + u.side +
      (u.hp <= 0 ? ' dead' : state.activeId === id ? ' active' : state.acted.has(id) ? ' done' : '');
    chip.title = u.name + ' — ' + CLASSES[u.cls].title + ' (' + u.hp + '/' + u.maxHp + ' HP)';
    chip.innerHTML = CLASS_ICON[u.cls] +
      '<span class="chip-hp"><i style="width:' + Math.max(0, u.hp / u.maxHp * 100) + '%"></i></span>';
    strip.appendChild(chip);
  }
  updateButtons();
}

function updateButtons() {
  const unit = activeUnit();
  const heroTurn = unit && unit.side === 'hero' && !busy && !state.over;
  const abilityBtn = el('btn-ability');
  if (unit) {
    const cls = CLASSES[unit.cls];
    abilityBtn.textContent = '✦ ' + cls.abilityName + (unit.cooldown > 0 ? ' (' + unit.cooldown + ')' : '');
    abilityBtn.disabled = !heroTurn || unit.cooldown > 0;
    abilityBtn.classList.toggle('armed', phase === 'ability');
  }
  el('btn-wait').disabled = !heroTurn;
  el('btn-undo').disabled = !heroTurn || !movedFrom || phase !== 'act';
}

function showPreview(attacker, defender, bonus = 0, label = null) {
  const p = previewStrike(state, attacker, defender);
  if (bonus) {
    p.damage = strikeDamage(attacker, defender, bonus);
    p.lethal = p.damage >= defender.hp;
    p.counter = null;
  }
  const card = el('preview-card');
  el('preview-title').textContent = '⚔ ' + attacker.name + (label ? ' · ' + label : '') + ' → ' + defender.name +
    ' (' + CLASSES[defender.cls].title + ', ' + defender.hp + ' HP)';
  let html = '<span class="big">' + p.damage + ' damage</span> · <b>' + p.chance + '%</b> to hit';
  if (p.lethal) html += ' · <b style="color:#ff9d8a">LETHAL</b>';
  if (p.counter) {
    html += '<br>Counter: ' + p.counter.damage + ' damage at ' + p.counter.chance + '%';
  } else if (!bonus) {
    html += '<br>No counterattack from that range.';
  } else {
    html += '<br>Abilities draw no counterattack.';
  }
  for (const note of p.notes) html += '<br><span class="note">' + note + '</span>';
  el('preview-body').innerHTML = html;
  card.classList.remove('hidden');
}

function hidePreview() {
  el('preview-card').classList.add('hidden');
}

function showTerrain(x, y) {
  const tile = terrainAt(x, y);
  if (!tile) return;
  el('terrain-title').textContent = tile.name;
  const bits = [];
  if (tile.cost === Infinity) bits.push('Impassable — cross at the stone bridge.');
  else bits.push('Move cost ' + tile.cost + '.');
  if (tile.cover) bits.push('Cover: attackers suffer −' + tile.cover + '% to hit.');
  if (tile.guard) bits.push('Guard: soaks ' + tile.guard + ' damage.');
  if (tile.vent) bits.push('Burns for ' + tile.vent + ' at the start of a turn spent here.');
  if (tile.name === 'High cinder') bits.push('+10% to hit; bows and hexes reach +1 tile.');
  if (bits.length === 1 && tile.cost === 1) bits.push('Open ground: no cover, no guard.');
  el('terrain-body').textContent = bits.join(' ');
}

// ------------------------------------------------------------------- input

async function handleTileClick(x, y) {
  if (busy || state.over) return;
  const unit = activeUnit();
  if (!unit || unit.side !== 'hero') return;
  const clicked = unitAt(state, x, y);

  if (phase === 'ability') {
    const targets = abilityTargets(unit);
    if (clicked && targets.some((t) => t.id === clicked.id)) {
      await useAbility(clicked);
    } else {
      phase = movedFrom ? 'act' : 'move';
      refreshOverlays();
      el('hint').textContent = 'Ability cancelled.';
    }
    return;
  }

  if (clicked && clicked.side === 'foe' && inRange(unit, clicked)) {
    await heroAttack(clicked);
    return;
  }
  if (phase === 'move' && reachable.has(key(x, y)) && !(x === unit.x && y === unit.y)) {
    busy = true;
    movedFrom = { x: unit.x, y: unit.y };
    const path = pathTo(reachable, x, y);
    view.moveTiles = view.threatTiles = view.targetTiles = view.path = null;
    await animateMove(unit, path);
    busy = false;
    phase = 'act';
    refreshOverlays();
    updatePanel();
    const targets = view.targetTiles ? view.targetTiles.length : 0;
    el('hint').textContent = targets
      ? unit.name + ' moved. Click a red-ringed foe to strike, use an ability, or Wait.'
      : unit.name + ' moved — no foe in range. Wait to end the turn, or Undo the move.';
    return;
  }
  if (clicked) {
    showTerrain(x, y);
    el('hint').textContent = clicked.name + ' (' + CLASSES[clicked.cls].title + '): ' +
      clicked.hp + '/' + clicked.maxHp + ' HP. ' + CLASSES[clicked.cls].blurb;
  }
}

canvas.addEventListener('mousemove', (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (CANVAS_W / rect.width);
  const py = (event.clientY - rect.top) * (CANVAS_H / rect.height);
  const tile = tileFromPixel(px, py);
  view.hover = tile;
  if (!tile) { view.path = null; return; }
  showTerrain(tile.x, tile.y);
  const unit = activeUnit();
  view.path = null;
  if (!unit || busy || state.over || unit.side !== 'hero') return;
  const hovered = unitAt(state, tile.x, tile.y);
  if (hovered && hovered.side === 'foe' && inRange(unit, hovered) && phase !== 'ability') {
    showPreview(unit, hovered);
  } else if (phase !== 'ability') {
    hidePreview();
  }
  if (phase === 'move' && reachable.has(key(tile.x, tile.y))) {
    view.path = pathTo(reachable, tile.x, tile.y);
  }
});

canvas.addEventListener('click', (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (CANVAS_W / rect.width);
  const py = (event.clientY - rect.top) * (CANVAS_H / rect.height);
  const tile = tileFromPixel(px, py);
  if (tile) handleTileClick(tile.x, tile.y);
});

el('btn-wait').addEventListener('click', () => {
  if (busy || state.over) return;
  const unit = activeUnit();
  if (unit && unit.side === 'hero') {
    log(unit.name + ' holds position.', 'hero');
    endTurn();
  }
});

el('btn-ability').addEventListener('click', () => {
  if (busy || state.over) return;
  const unit = activeUnit();
  if (!unit || unit.side !== 'hero' || unit.cooldown > 0) return;
  if (CLASSES[unit.cls].ability === 'cleave' && abilityTargets(unit).length) {
    useAbility(unit);
    return;
  }
  phase = phase === 'ability' ? (movedFrom ? 'act' : 'move') : 'ability';
  sfx.select();
  refreshOverlays();
  el('hint').textContent = phase === 'ability'
    ? 'Choose a target for ' + CLASSES[unit.cls].abilityName + ' (red rings). Esc cancels.'
    : 'Ability cancelled.';
});

el('btn-undo').addEventListener('click', () => {
  if (busy || !movedFrom) return;
  const unit = activeUnit();
  unit.x = movedFrom.x;
  unit.y = movedFrom.y;
  unit.renderPos = tileCenter(unit.x, unit.y);
  movedFrom = null;
  phase = 'move';
  refreshOverlays();
  updatePanel();
  el('hint').textContent = unit.name + ' steps back. Choose another tile.';
});

el('btn-restart').addEventListener('click', () => { if (!busy) newBattle(); });
el('btn-again').addEventListener('click', () => newBattle());
el('btn-sound').addEventListener('click', () => {
  setMuted(!isMuted());
  el('btn-sound').textContent = isMuted() ? '🔇 Sound off' : '🔊 Sound on';
});

document.addEventListener('keydown', (event) => {
  if (state.over || busy) return;
  const unit = activeUnit();
  if (!unit || unit.side !== 'hero') return;
  if (!view.cursor) view.cursor = { x: unit.x, y: unit.y };
  const c = view.cursor;
  if (event.key === 'ArrowLeft') c.x = Math.max(0, c.x - 1);
  else if (event.key === 'ArrowRight') c.x = Math.min(9, c.x + 1);
  else if (event.key === 'ArrowUp') c.y = Math.max(0, c.y - 1);
  else if (event.key === 'ArrowDown') c.y = Math.min(7, c.y + 1);
  else if (event.key === 'Enter') { handleTileClick(c.x, c.y); return; }
  else if (event.key === ' ') { event.preventDefault(); el('btn-wait').click(); return; }
  else if (event.key === 'a' || event.key === 'A') { el('btn-ability').click(); return; }
  else if (event.key === 'Escape') {
    if (phase === 'ability') { phase = movedFrom ? 'act' : 'move'; refreshOverlays(); }
    return;
  } else return;
  event.preventDefault();
  view.hover = { ...c };
  showTerrain(c.x, c.y);
  if (phase === 'move' && reachable.has(key(c.x, c.y))) view.path = pathTo(reachable, c.x, c.y);
  const hovered = unitAt(state, c.x, c.y);
  if (hovered && hovered.side === 'foe' && inRange(unit, hovered)) showPreview(unit, hovered);
});

// ------------------------------------------------------- screenshot presets
// Deterministic mid-battle states so the entry screenshots show real play:
// movement + range overlays, a damage preview, an ability mid-flight, victory.
function applyShotPreset(name) {
  const place = (id, x, y, hp) => {
    const u = unitById(id);
    u.x = x; u.y = y;
    if (hp) u.hp = hp;
    u.renderPos = tileCenter(x, y);
    return u;
  };
  if (name === 'cover' || name === 'move' || name === 'attack') {
    state.round = 3;
    place('kael', 4, 3, 24);
    place('sera', 3, 2, 22);
    place('bram', 4, 4, 30);
    place('lyra', 3, 5, 17);
    place('husk1', 6, 3, 21);
    place('skit1', 6, 1, 18);
    place('hex1', 8, 2, 20);
    place('skit2', 6, 6, 11);
    place('husk2', 7, 5, 32);
    place('captain', 8, 4, 35);
    state.order = buildTurnOrder(state);
    el('log').innerHTML = '';
    log('Kael holds the bridge against the Husk.', 'hero');
    log('Hexer curses Bram — ruined wall cover turns it aside.', 'foe');
    log('Sera\'s volley scorches the Skitter (−6).', 'hero');
    log('— Round 3 —', 'system');
  }
  if (name === 'cover') {
    place('sera', 4, 1, 22);
    state.activeId = 'sera';
    state.acted = new Set(['skit1']);
    phase = 'move';
    refreshOverlays();
    view.path = pathTo(reachable, 4, 2);
    view.hover = { x: 6, y: 1 };
    showPreview(unitById('sera'), unitById('skit1'));
    el('hint').textContent = 'Sera to act: teal tiles are her move, red is her bow range from the charwood.';
  } else if (name === 'move') {
    state.activeId = 'kael';
    state.acted = new Set(['skit1', 'sera']);
    phase = 'move';
    refreshOverlays();
    view.path = pathTo(reachable, 5, 3);
    view.hover = { x: 5, y: 3 };
    showTerrain(5, 3);
    el('hint').textContent = 'Kael crosses the stone bridge — the dashed line is his path, 4 move points.';
  } else if (name === 'attack') {
    state.activeId = 'lyra';
    state.acted = new Set(['skit1', 'sera', 'kael']);
    phase = 'ability';
    refreshOverlays();
    showPreview(unitById('lyra'), unitById('husk2'), 2, 'Fireball + splash 4');
    view.effects.push({
      kind: 'fireball', from: tileCenter(3, 5), to: tileCenter(7, 5),
      age: 300, life: 460, frozen: true,
    });
    view.effects.push({
      kind: 'burst', to: tileCenter(7, 5), color: 'rgba(255,150,60,0.95)',
      seed: 1.3, age: 180, life: 520, frozen: true,
    });
    view.floaters.push({ px: tileCenter(7, 5).px, py: tileCenter(7, 5).py - 44, text: '−10', color: '#ffd9a0', size: 24, age: 260, life: 1300, frozen: true });
    view.floaters.push({ px: tileCenter(6, 6).px, py: tileCenter(6, 6).py - 40, text: '−6 volley', color: '#ffd9a0', size: 18, age: 300, life: 1300, frozen: true });
    el('hint').textContent = 'Lyra arms Fireball: splash scorches every foe beside the target.';
  } else if (name === 'victory') {
    state.round = 6;
    place('kael', 7, 3, 14);
    place('sera', 6, 2, 19);
    place('bram', 7, 4, 22);
    place('lyra', 6, 5, 9);
    for (const id of ['husk1', 'skit1', 'hex1', 'skit2', 'husk2', 'captain']) unitById(id).hp = 0;
    state.order = buildTurnOrder(state);
    state.activeId = 'kael';
    state.stats = { dealt: 148, taken: 61, kills: 6, misses: 3 };
    el('log').innerHTML = '';
    log('Kael cleaves the Captain down!', 'hero');
    log('The Hollow Host breaks and flees the ridge.', 'system');
    finishBattle(true);
  }
  updatePanel();
}

// ------------------------------------------------------------------- loop

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastTime);
  lastTime = now;
  for (const fx of view.effects) if (!fx.frozen) fx.age += dt;
  view.effects = view.effects.filter((fx) => fx.age < fx.life);
  for (const f of view.floaters) if (!f.frozen) f.age += dt;
  view.floaters = view.floaters.filter((f) => f.age < f.life);
  if (view.banner) {
    view.banner.age += dt;
    if (view.banner.age >= view.banner.life) view.banner = null;
  }
  for (const u of state.units) if (u.flash > 0) u.flash = Math.max(0, u.flash - dt / 380);
  drawScene(ctx, state, view, now);
  requestAnimationFrame(frame);
}

newBattle();
if (SHOT) applyShotPreset(SHOT);
requestAnimationFrame(frame);
