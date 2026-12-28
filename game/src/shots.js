// Deterministic screenshot scenes and the scripted autopilot: each scene plays the
// real rules forward from a fresh level for a fixed number of steps, so the frame is
// what a short game really looks like and the same seed always gives the same frame.
// Shots: cover (bold run, alarm up), play (safe run), vault (bank vault cracked),
// caught (bold run until the alarm tops out).
import { COLS, ROWS, isWallTile, inVent } from './levels.js';
import { guardSeesThief, hasLineOfSight } from './guard.js';
import { cameraSeesThief } from './camera.js';
import { nearVault, onExit } from './player.js';
import { SCREEN_PLAY, SCREEN_CAUGHT } from './render.js';

const STEP = 1 / 60;

/** Tiles a guard or camera can currently see (for the autopilot's danger costs). */
export function dangerTiles(state) {
  const danger = new Set();
  const { parsed } = state;
  const watchers = [];
  for (const guard of state.guards) {
    watchers.push({ x: guard.x, y: guard.y, dir: guard.dir, range: 6.5, half: 0.62 });
  }
  for (const camera of state.cameras) {
    if (state.time < camera.disabledUntil) continue;
    watchers.push({ x: camera.x, y: camera.y, dir: camera.dir, range: camera.range, half: 0.5 });
  }
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      for (const w of watchers) {
        const dx = cx - w.x;
        const dy = cy - w.y;
        if (Math.hypot(dx, dy) > w.range) continue;
        let diff = Math.atan2(dy, dx) - w.dir;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > w.half) continue;
        if (hasLineOfSight(parsed, w.x, w.y, cx, cy)) danger.add(x + ',' + y);
      }
    }
  }
  return danger;
}

/** Cheapest tile path (BFS with danger costs) from start to goal tile. */
export function findPath(state, from, to, danger, bold) {
  const key = (x, y) => x + ',' + y;
  const startKey = key(Math.floor(from.x), Math.floor(from.y));
  const goalKey = key(Math.floor(to.x), Math.floor(to.y));
  const cost = new Map([[startKey, 0]]);
  const prev = new Map();
  const queue = [startKey];
  const seen = new Set([startKey]);
  while (queue.length > 0) {
    // Cheapest-first: the queue stays short on a 32x16 grid, so a linear scan is fine.
    let best = 0;
    for (let i = 1; i < queue.length; i += 1) {
      if (cost.get(queue[i]) < cost.get(queue[best])) best = i;
    }
    const current = queue.splice(best, 1)[0];
    if (current === goalKey) break;
    const [cx, cy] = current.split(',').map(Number);
    const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of neighbours) {
      const nx = cx + dx;
      const ny = cy + dy;
      const nkey = key(nx, ny);
      if (seen.has(nkey) || isWallTile(state.parsed, nx, ny)) continue;
      let step = 1;
      if (!bold && danger.has(nkey)) step += 40;
      const total = cost.get(current) + step;
      if (!cost.has(nkey) || total < cost.get(nkey)) {
        cost.set(nkey, total);
        prev.set(nkey, current);
        if (!seen.has(nkey)) {
          seen.add(nkey);
          queue.push(nkey);
        }
      }
    }
  }
  if (!prev.has(goalKey) && goalKey !== startKey) return null;
  const path = [];
  let node = goalKey;
  while (node !== startKey) {
    const [x, y] = node.split(',').map(Number);
    path.unshift({ x: x + 0.5, y: y + 0.5 });
    node = prev.get(node);
    if (!node) break;
  }
  return path;
}

/** The scripted pilot: chases loot, then the vault, then the exit. */
export function createAutopilot(state) {
  let path = null;
  let pathTarget = null;
  let repathIn = 0;
  let mode = 'loot';
  let bold = false;
  let waitTimer = 0;

  function pickTarget(current) {
    if (mode === 'loot') {
      let best = null;
      let bestDist = Infinity;
      for (const item of current.loot) {
        if (item.taken) continue;
        const d = Math.hypot(item.x - current.thief.x, item.y - current.thief.y);
        if (d < bestDist) {
          bestDist = d;
          best = item;
        }
      }
      if (best) return best;
      mode = 'vault';
    }
    if (mode === 'vault') {
      if (current.thief.vaultDone) mode = 'exit';
      else return current.parsed.vault;
    }
    return current.parsed.exit;
  }

  return {
    setBold(value) {
      bold = value;
    },
    reset(next) {
      path = null;
      pathTarget = null;
      repathIn = 0;
      mode = 'loot';
      waitTimer = 0;
      state = next;
    },
    nextKeys(current) {
      state = current;
      const keys = { up: false, down: false, left: false, right: false, interact: false, smoke: false, emp: false };
      const danger = bold ? new Set() : dangerTiles(current);
      const hereKey = Math.floor(current.thief.x) + ',' + Math.floor(current.thief.y);
      // Flee first: when the thief is standing inside a cone right now, the
      // mission waits — head for the nearest tile no cone covers.
      let target = null;
      if (!bold && danger.has(hereKey) && !current.thief.hidden) {
        target = nearestSafeTile(current, danger);
      }
      if (!target) target = pickTarget(current);
      // Interact first, whatever the path says: pocket nearby loot, and hold E
      // beside the vault to crack it (the pilot used to stand on the vault
      // forever without pressing E, because an empty path returned early).
      // Never crack while a cone covers the thief: wait for the sweep to pass.
      const vaultDanger = danger.has(hereKey);
      if (mode === 'vault' && nearVault(current.thief, current.parsed.vault) && !vaultDanger) {
        keys.interact = true;
      }
      for (const item of current.loot) {
        if (!item.taken && Math.hypot(item.x - current.thief.x, item.y - current.thief.y) < 1.0) {
          keys.interact = true;
        }
      }
      repathIn -= STEP;
      const targetKey = target ? target.x + ',' + target.y : '';
      if (!path || path.length === 0 || repathIn <= 0 || pathTarget !== targetKey) {
        path = findPath(current, current.thief, target, danger, bold) || [];
        pathTarget = targetKey;
        repathIn = 0.6;
      }
      if (path.length === 0) return keys;
      const next = path[0];
      const dx = next.x - current.thief.x;
      const dy = next.y - current.thief.y;
      if (Math.hypot(dx, dy) < 0.22) {
        path.shift();
        return keys;
      }
      // Stealth timing: when the next tile is under a cone right now and the
      // thief is still safe, wait for the sweep to pass (up to ~1.2 s) instead
      // of walking into it. When the alarm is already high, burn a smoke
      // bomb and push through instead.
      const nextKey = Math.floor(next.x) + ',' + Math.floor(next.y);
      if (!bold && danger.has(nextKey) && !danger.has(hereKey) && !current.thief.hidden) {
        if (current.alarm.value > 25 && current.score >= 400 && current.time >= current.thief.smokeUntil) {
          keys.smoke = true;
          waitTimer = 0;
        } else if (waitTimer < 1.2) {
          waitTimer += STEP;
          return keys;
        } else {
          waitTimer = 0;
        }
      } else {
        waitTimer = 0;
      }
      keys.left = dx < -0.08;
      keys.right = dx > 0.08;
      keys.up = dy < -0.08;
      keys.down = dy > 0.08;
      return keys;
    },
  };
}

/** The nearest walkable tile no vision cone covers right now (BFS, radius 8). */
export function nearestSafeTile(state, danger) {
  const start = { x: Math.floor(state.thief.x), y: Math.floor(state.thief.y) };
  const seen = new Set([start.x + ',' + start.y]);
  const queue = [{ x: start.x, y: start.y, d: 0 }];
  while (queue.length > 0) {
    const node = queue.shift();
    if (node.d > 0 && !danger.has(node.x + ',' + node.y)) {
      return { x: node.x + 0.5, y: node.y + 0.5 };
    }
    if (node.d >= 8) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = node.x + dx;
      const ny = node.y + dy;
      const key = nx + ',' + ny;
      if (seen.has(key) || isWallTile(state.parsed, nx, ny)) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny, d: node.d + 1 });
    }
  }
  return null;
}

/** Run the pilot forward for up to `seconds`, stopping early when `stopWhen` says so. */
function simulate(state, stepGame, pilot, seconds, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (state.screen !== SCREEN_PLAY) break;
    stepGame(state, pilot.nextKeys(state), STEP);
    if (stopWhen && stopWhen(state)) break;
  }
}

/**
 * Set `state` to the named scene (cover, play, vault or caught) and freeze it there.
 * The caller draws one frame afterwards.
 */
export function stageShot(name, state, stepGame) {
  state.screen = SCREEN_PLAY;
  if (name === 'vault') {
    // The bank: crack its vault, then freeze with the vault open.
    const pilot = createAutopilot(state);
    simulate(state, stepGame, pilot, 120, (s) => s.thief.vaultDone);
    return;
  }
  if (name === 'caught') {
    const pilot = createAutopilot(state);
    pilot.setBold(true);
    simulate(state, stepGame, pilot, 150, (s) => s.screen === SCREEN_CAUGHT);
    if (state.screen !== SCREEN_CAUGHT) {
      // Fallback: send the guard straight at the thief until the alarm tops out.
      const guard = state.guards[0];
      state.thief.x = guard.x + 1.5;
      state.thief.y = guard.y;
      state.thief.hidden = false;
      guard.waypoints = [{ x: state.thief.x, y: state.thief.y }];
      guard.targetIndex = 0;
      guard.pause = 0;
      for (let i = 0; i < 900 && state.screen !== SCREEN_CAUGHT; i += 1) {
        stepGame(state, { up: false, down: false, left: false, right: false, interact: false }, STEP);
      }
    }
    return;
  }
  if (name === 'play') {
    const pilot = createAutopilot(state);
    simulate(state, stepGame, pilot, 26, null);
    return;
  }
  // cover: a bold run so the alarm meter is visibly up and a cone is sweeping.
  const pilot = createAutopilot(state);
  pilot.setBold(true);
  simulate(state, stepGame, pilot, 14, (s) => s.alarm.value >= 30);
  simulate(state, stepGame, pilot, 4, null);
}
