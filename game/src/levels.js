// Level data for Velvet Heist: three original rooms (gallery, bank vault, night museum).
// Maps are strings: '#' wall, '.' floor, 'c' cover crate (walkable, blocks sight),
// 'v' vent (walkable, hides the thief from cones, slow), 'X' exit, 'B' vault,
// 'P' thief spawn, 'K' camera, letters a-l are guard patrol waypoints (alphabetical order).
// Everything here is deterministic: level layouts are fixed and any jitter comes from a
// seeded generator (mulberry32), never from Math.random.

export const TILE = 40;
export const COLS = 32;
export const ROWS = 16;
export const HUD_HEIGHT = 80;

/** Seeded pseudo-random generator (mulberry32). Same seed, same stream, every run. */
export function createRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parse one map's strings into walls, cover, vents, spawns and waypoints. */
export function parseMap(rows) {
  const walls = new Set();
  const cover = new Set();
  const vents = new Set();
  let player = { x: 1.5, y: 1.5 };
  let vault = null;
  let exit = null;
  const cameras = [];
  const waypoints = {};
  for (let y = 0; y < rows.length; y += 1) {
    for (let x = 0; x < rows[y].length; x += 1) {
      const ch = rows[y][x];
      const key = x + ',' + y;
      if (ch === '#') walls.add(key);
      else if (ch === 'c') cover.add(key);
      else if (ch === 'v') vents.add(key);
      else if (ch === 'P') player = { x: x + 0.5, y: y + 0.5 };
      else if (ch === 'B') vault = { x: x + 0.5, y: y + 0.5 };
      else if (ch === 'X') exit = { x: x + 0.5, y: y + 0.5 };
      else if (ch === 'K') cameras.push({ x: x + 0.5, y: y + 0.5 });
      else if (ch >= 'a' && ch <= 'l') {
        if (!waypoints[ch]) waypoints[ch] = [];
        waypoints[ch].push({ x: x + 0.5, y: y + 0.5 });
      }
    }
  }
  return { walls, cover, vents, player, vault, exit, cameras, waypoints };
}

export const LEVELS = [
  {
    name: 'Marlowe Gallery',
    sub: 'Level 1 — crack the vault, reach the exit',
    quota: 0,
    vaultValue: 1500,
    guardSpeed: 1.6,
    cameraSpeed: 0.55,
    map: [
      '################################',
      '#P....c........#......L........#',
      '#...................c..........#',
      '#..............#....c..........#',
      '#..#####.......#....c.....L....#',
      '#..#..........K#...............#',
      '#..#....a.....b#.......#####...#',
      '#..#...........#.......#.......#',
      '#..#####.......#.......#.L.....#',
      '#..............#...............#',
      '#..c....L......#...c...#...X...#',
      '#..c...................#.......#',
      '#.....####.....#.......#####...#',
      '#.....#...B....#...............#',
      '#.....#...c....#....c..........#',
      '################################',
    ],
    loot: [
      { x: 22.5, y: 1.5, name: 'Sunset Canvas', value: 800 },
      { x: 27.5, y: 4.5, name: 'Porcelain Vase', value: 500 },
      { x: 25.5, y: 8.5, name: 'Jade Statue', value: 700 },
      { x: 8.5, y: 10.5, name: 'Silver Frame', value: 400 },
    ],
    guards: [{ waypoints: ['a', 'b'], speed: 1.6 }],
    cameras: [{ dir: Math.PI / 2, sweep: 1.1, range: 7.5 }],
  },
  {
    name: 'Halcyon Bank',
    sub: 'Level 2 — two guards on the floor',
    quota: 600,
    vaultValue: 2500,
    guardSpeed: 1.9,
    cameraSpeed: 0.7,
    map: [
      '################################',
      '#P.....c......#........L.......#',
      '#......c......#................#',
      '#.............#....c...........#',
      '#..####.......#....c......L....#',
      '#..#....a.....K................#',
      '#..#..........#.......####.....#',
      '#..#....b.....#.......#........#',
      '#..####.......#...c...#.L......#',
      '#.............#.......#........#',
      '#..c....L.....#.......####.....#',
      '#..c..........#....K...........#',
      '#.....####....#....e......f....#',
      '#.....#..B....#................#',
      '#..v..#..c....#....c......X....#',
      '################################',
    ],
    loot: [
      { x: 24.5, y: 1.5, name: 'Gold Bars', value: 1200 },
      { x: 27.5, y: 4.5, name: 'Cash Stack', value: 900 },
      { x: 25.5, y: 8.5, name: 'Safe Deposit', value: 700 },
      { x: 8.5, y: 10.5, name: 'Coin Sack', value: 600 },
    ],
    guards: [
      { waypoints: ['a', 'b'], speed: 1.9 },
      { waypoints: ['e', 'f'], speed: 1.7 },
    ],
    cameras: [
      { dir: Math.PI / 2, sweep: 1.0, range: 8 },
      { dir: Math.PI, sweep: 0.9, range: 8 },
    ],
  },
  {
    name: 'Night Museum',
    sub: 'Level 3 — three guards, no easy way out',
    quota: 1200,
    vaultValue: 4000,
    guardSpeed: 2.1,
    cameraSpeed: 0.85,
    map: [
      '################################',
      '#P....c.......#.......L........#',
      '#.................c............#',
      '#.............#...c............#',
      '#..###........#...c.......L....#',
      '#..#...a....K.#.........####...#',
      '#..#..........#.........#......#',
      '#..#...b......#....c....#.L....#',
      '#..###........#.........#......#',
      '#.............#..K.e....####...#',
      '#..c....L.....#................#',
      '#..c................f..........#',
      '#.....####....#....K....###....#',
      '#..v..#..B....#...i.....#..X...#',
      '#.....#..c....#....j....#......#',
      '################################',
    ],
    loot: [
      { x: 23.5, y: 1.5, name: 'Obsidian Crown', value: 2000 },
      { x: 27.5, y: 4.5, name: 'Ruby Idol', value: 1100 },
      { x: 25.5, y: 7.5, name: 'Emerald Mask', value: 900 },
      { x: 8.5, y: 10.5, name: 'Ivory Figurine', value: 800 },
    ],
    guards: [
      { waypoints: ['a', 'b'], speed: 2.1 },
      { waypoints: ['e', 'f'], speed: 1.9 },
      { waypoints: ['i', 'j'], speed: 1.8 },
    ],
    cameras: [
      { dir: Math.PI / 2, sweep: 1.1, range: 8 },
      { dir: -Math.PI / 2, sweep: 1.0, range: 8 },
      { dir: Math.PI, sweep: 0.9, range: 8 },
    ],
  },
];

/** True when the tile at (tx, ty) blocks movement. */
export function isWallTile(parsed, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true;
  return parsed.walls.has(tx + ',' + ty);
}

/** True when the tile blocks a line of sight (walls and tall cover do). */
export function blocksSight(parsed, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true;
  const key = tx + ',' + ty;
  return parsed.walls.has(key) || parsed.cover.has(key);
}

/** True when the thief is inside a vent tile (hidden from cones, moves slower). */
export function inVent(parsed, x, y) {
  return parsed.vents.has(Math.floor(x) + ',' + Math.floor(y));
}
