// The thief: keyboard movement with wall collision, loot pickup, vault cracking,
// and two gadgets that cost loot value (smoke bomb hides the thief, EMP kills cameras).
import { isWallTile, inVent, TILE } from './levels.js';

export const THIEF_SPEED = 4.2; // tiles per second
export const THIEF_RADIUS = 0.32; // tiles
export const SMOKE_COST = 400;
export const EMP_COST = 600;
export const SMOKE_SECONDS = 4;
export const EMP_SECONDS = 6;
export const VAULT_CRACK_SECONDS = 2.5;
export const INTERACT_RANGE = 1.1;

/** Fresh thief state at the level's spawn point. */
export function createThief(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facing: 0,
    moving: false,
    hidden: false,
    smokeUntil: 0,
    vaultProgress: 0,
    vaultDone: false,
  };
}

/** Move the thief by dt seconds from the held keys; returns true when it moved. */
export function stepThief(thief, keys, parsed, dt, time) {
  let mx = 0;
  let my = 0;
  if (keys.left) mx -= 1;
  if (keys.right) mx += 1;
  if (keys.up) my -= 1;
  if (keys.down) my += 1;
  const len = Math.hypot(mx, my);
  if (len > 0) {
    mx /= len;
    my /= len;
  }
  const vent = inVent(parsed, thief.x, thief.y);
  const speed = THIEF_SPEED * (vent ? 0.55 : 1);
  thief.vx = mx * speed;
  thief.vy = my * speed;
  thief.moving = len > 0;
  if (len > 0) thief.facing = Math.atan2(my, mx);
  moveAxis(thief, parsed, thief.vx * dt, 0);
  moveAxis(thief, parsed, 0, thief.vy * dt);
  thief.hidden = vent || time < thief.smokeUntil;
  return thief.moving;
}

/** Slide along one axis, stopping at walls (circle vs tile collision). */
export function moveAxis(thief, parsed, dx, dy) {
  const nx = thief.x + dx;
  const ny = thief.y + dy;
  const r = THIEF_RADIUS;
  for (let ty = Math.floor(ny - r); ty <= Math.floor(ny + r); ty += 1) {
    for (let tx = Math.floor(nx - r); tx <= Math.floor(nx + r); tx += 1) {
      if (!isWallTile(parsed, tx, ty)) continue;
      const cx = Math.max(tx, Math.min(nx, tx + 1));
      const cy = Math.max(ty, Math.min(ny, ty + 1));
      if ((nx - cx) * (nx - cx) + (ny - cy) * (ny - cy) < r * r) return;
    }
  }
  thief.x = nx;
  thief.y = ny;
}

/** The nearest loot within reach, or null. */
export function nearestLoot(thief, loot) {
  let best = null;
  let bestDist = INTERACT_RANGE;
  for (const item of loot) {
    if (item.taken) continue;
    const d = Math.hypot(item.x - thief.x, item.y - thief.y);
    if (d < bestDist) {
      bestDist = d;
      best = item;
    }
  }
  return best;
}

/** True when the thief stands close enough to the vault to crack it. */
export function nearVault(thief, vault) {
  return vault !== null && Math.hypot(vault.x - thief.x, vault.y - thief.y) < INTERACT_RANGE + 0.3;
}

/** True when the thief stands on the exit tile. */
export function onExit(thief, exit) {
  return exit !== null && Math.hypot(exit.x - thief.x, exit.y - thief.y) < 0.7;
}

/** Spend loot value on a smoke bomb; returns true when it was bought. */
export function useSmokeBomb(thief, score, time) {
  if (score < SMOKE_COST || time < thief.smokeUntil) return { ok: false, score };
  thief.smokeUntil = time + SMOKE_SECONDS;
  return { ok: true, score: score - SMOKE_COST };
}

/** Spend loot value on an EMP; returns true when it was bought. */
export function useEmp(score) {
  if (score < EMP_COST) return { ok: false, score };
  return { ok: true, score: score - EMP_COST };
}

/** Convert a tile-space position to canvas pixels. */
export function toPixels(x, y, hudHeight) {
  return { px: x * TILE, py: hudHeight + y * TILE };
}
