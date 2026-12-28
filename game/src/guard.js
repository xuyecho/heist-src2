// Guard patrols and vision cones: a guard walks its waypoints, looks where it walks,
// and sweeps its gaze at each stop. Seeing the thief is a cone test plus a line of sight
// (walls and tall cover block it); a thief inside a vent is never seen.
import { blocksSight } from './levels.js';

export const GUARD_VIEW_RANGE = 6.5;
export const GUARD_VIEW_HALF_ANGLE = 0.62; // ~71 degrees of vision

/** Build a guard from a level's waypoint letters and the parsed map. */
export function createGuard(def, parsed, speed) {
  const points = [];
  for (const letter of def.waypoints) {
    const list = parsed.waypoints[letter] || [];
    for (const p of list) points.push(p);
  }
  const start = points[0] || { x: 2.5, y: 2.5 };
  return {
    x: start.x,
    y: start.y,
    dir: 0,
    speed: def.speed || speed,
    waypoints: points,
    targetIndex: points.length > 1 ? 1 : 0,
    pause: 0,
    // How far the guard's head has turned from its walking direction while it scans.
    scanPhase: 0,
    spotted: false,
  };
}

/** Step one guard forward by dt seconds; returns nothing, mutates the guard. */
export function stepGuard(guard, dt) {
  if (guard.waypoints.length < 2) {
    guard.scanPhase += dt * 0.9;
    guard.dir = Math.sin(guard.scanPhase) * 1.2;
    return;
  }
  if (guard.pause > 0) {
    guard.pause -= dt;
    guard.scanPhase += dt * 1.4;
    const target = guard.waypoints[guard.targetIndex];
    const base = Math.atan2(target.y - guard.y, target.x - guard.x);
    guard.dir = base + Math.sin(guard.scanPhase) * 0.9;
    return;
  }
  const target = guard.waypoints[guard.targetIndex];
  const dx = target.x - guard.x;
  const dy = target.y - guard.y;
  const dist = Math.hypot(dx, dy);
  const step = guard.speed * dt;
  if (dist <= Math.max(step, 0.08)) {
    guard.x = target.x;
    guard.y = target.y;
    guard.targetIndex = (guard.targetIndex + 1) % guard.waypoints.length;
    guard.pause = 1.2;
    return;
  }
  guard.x += (dx / dist) * step;
  guard.y += (dy / dist) * step;
  guard.dir = Math.atan2(dy, dx);
}

/** Line of sight between two tile-space points, blocked by walls and cover. */
export function hasLineOfSight(parsed, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist * 8));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    if (blocksSight(parsed, Math.floor(x0 + dx * t), Math.floor(y0 + dy * t))) return false;
  }
  return true;
}

/** True when the guard can see the thief right now (cone + range + line of sight). */
export function guardSeesThief(guard, thief, parsed, hidden) {
  if (hidden) return false;
  const dx = thief.x - guard.x;
  const dy = thief.y - guard.y;
  const dist = Math.hypot(dx, dy);
  if (dist > GUARD_VIEW_RANGE) return false;
  let diff = Math.atan2(dy, dx) - guard.dir;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) > GUARD_VIEW_HALF_ANGLE) return false;
  return hasLineOfSight(parsed, guard.x, guard.y, thief.x, thief.y);
}
