// Emberfall Banner — static game data: terrain, unit classes, the map, the roster.
// Everything the rules and the renderer need to agree on lives here, nowhere else.

export const COLS = 10;
export const ROWS = 8;

// Terrain keyed by the single letters used in MAP_ROWS below.
// cost: movement points to enter (Infinity = impassable)
// cover: hit-chance penalty for an attacker shooting into the tile
// guard: flat damage soaked by a defender standing on the tile
export const TERRAIN = {
  '.': { name: 'Ash plain', cost: 1, cover: 0, guard: 0, tint: '#8a7a5c', edge: '#77684e' },
  'f': { name: 'Charwood', cost: 2, cover: 20, guard: 1, tint: '#4d5d43', edge: '#3e4c36' },
  'h': { name: 'High cinder', cost: 2, cover: 10, guard: 1, tint: '#9c8461', edge: '#86704f' },
  'r': { name: 'Ruined wall', cost: 2, cover: 25, guard: 2, tint: '#6f6a72', edge: '#5b5660' },
  '~': { name: 'Ember river', cost: Infinity, cover: 0, guard: 0, tint: '#b34a26', edge: '#93391b' },
  '=': { name: 'Stone bridge', cost: 1, cover: 0, guard: 0, tint: '#7d7468', edge: '#655c51' },
  'v': { name: 'Ember vent', cost: 1, cover: 0, guard: 0, tint: '#5c4038', edge: '#4a332c', vent: 3 },
};

// The battlefield: a river of embers cuts the ash ridge in two; one bridge,
// charwood on both banks, high cinder in the north-west, ruins in the south-east.
// Heroes deploy on the west bank, the Hollow Host holds the east.
export const MAP_ROWS = [
  '..ff.~.ff.',
  '.h...~..h.',
  '.h.f.~.f..',
  '...f.=.rr.',
  '..f..=..r.',
  '.ff..~.f..',
  '...v.~..v.',
  '..f..~.ff.',
];

// Unit classes. range is [min, max] in Manhattan tiles; speed sets turn order.
export const CLASSES = {
  blade: {
    title: 'Blade', hp: 30, move: 4, range: [1, 1], damage: 10, speed: 7,
    ability: 'cleave', abilityName: 'Cleave', cooldown: 3,
    blurb: 'Front-line duellist. Cleave hits every adjacent foe.',
    coat: '#31517d', trim: '#e8c15a', skin: '#e0b48c',
  },
  archer: {
    title: 'Archer', hp: 22, move: 4, range: [2, 3], damage: 8, speed: 8,
    ability: 'volley', abilityName: 'Ember Volley', cooldown: 3,
    blurb: 'Longbow from the charwood. Volley rains on a 3x3 patch.',
    coat: '#3f6b4f', trim: '#d9e6c8', skin: '#c98d64',
  },
  warden: {
    title: 'Warden', hp: 34, move: 3, range: [1, 1], damage: 7, speed: 5,
    ability: 'mend', abilityName: 'Mend', cooldown: 2,
    blurb: 'Shield of the banner. Mend restores an ally in reach.',
    coat: '#6d4a7a', trim: '#f2d7a0', skin: '#8a5a3b',
  },
  pyre: {
    title: 'Pyre Mage', hp: 20, move: 3, range: [1, 2], damage: 9, speed: 6,
    ability: 'fireball', abilityName: 'Fireball', cooldown: 3,
    blurb: 'Throws bottled ember. Fireball splashes to neighbours.',
    coat: '#8c3a2b', trim: '#ffb347', skin: '#e8c39a',
  },
  husk: {
    title: 'Husk Brute', hp: 32, move: 3, range: [1, 1], damage: 9, speed: 4,
    ability: 'slam', abilityName: 'Slam', cooldown: 3,
    blurb: 'A hollow giant that hits like a falling gate.',
    coat: '#4a4238', trim: '#b8a888', skin: '#9a8f7a',
  },
  skitter: {
    title: 'Skitter', hp: 18, move: 5, range: [1, 1], damage: 7, speed: 9,
    ability: 'lunge', abilityName: 'Lunge', cooldown: 2,
    blurb: 'Fast, fragile, and always behind you.',
    coat: '#37524a', trim: '#9fd8c9', skin: '#7fae9d',
  },
  hexer: {
    title: 'Hexer', hp: 20, move: 3, range: [2, 3], damage: 8, speed: 6,
    ability: 'hex', abilityName: 'Wither', cooldown: 3,
    blurb: 'Curses from the far bank; cover is your friend.',
    coat: '#3d3554', trim: '#c9a7eb', skin: '#b9a8c9',
  },
  captain: {
    title: 'Hollow Captain', hp: 42, move: 4, range: [1, 2], damage: 11, speed: 7,
    ability: 'rally', abilityName: 'Dread Rally', cooldown: 4,
    blurb: 'Break the Captain and the Host breaks with him.',
    coat: '#23202b', trim: '#e0453a', skin: '#cfc4b0',
  },
};

// Starting roster: [id, name, classKey, side, x, y]
export const ROSTER = [
  ['kael', 'Kael', 'blade', 'hero', 1, 3],
  ['sera', 'Sera', 'archer', 'hero', 0, 2],
  ['bram', 'Bram', 'warden', 'hero', 1, 4],
  ['lyra', 'Lyra', 'pyre', 'hero', 0, 5],
  ['husk1', 'Husk', 'husk', 'foe', 8, 3],
  ['skit1', 'Skitter', 'skitter', 'foe', 7, 1],
  ['hex1', 'Hexer', 'hexer', 'foe', 9, 2],
  ['skit2', 'Skitter', 'skitter', 'foe', 7, 6],
  ['husk2', 'Husk', 'husk', 'foe', 8, 5],
  ['captain', 'Vesskar', 'captain', 'foe', 9, 4],
];

export function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return TERRAIN[MAP_ROWS[y][x]];
}

export function terrainKeyAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return MAP_ROWS[y][x];
}
