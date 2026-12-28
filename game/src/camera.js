// Wall-mounted security cameras: each one sweeps a vision cone back and forth and
// watches for the thief. An EMP gadget switches a camera off for a few seconds;
// a thief inside a vent is never seen.
import { hasLineOfSight } from './guard.js';

export const CAMERA_VIEW_RANGE = 8;
export const CAMERA_VIEW_HALF_ANGLE = 0.5;

/** Build a camera from a level's camera definition and a parsed map position. */
export function createCamera(def, position) {
  return {
    x: position.x,
    y: position.y,
    baseDir: def.dir,
    sweep: def.sweep,
    range: def.range || CAMERA_VIEW_RANGE,
    speed: def.speed || 0.6,
    phase: 0,
    dir: def.dir,
    disabledUntil: 0,
    spotted: false,
  };
}

/** Step one camera's sweep by dt seconds (time is the level clock). */
export function stepCamera(camera, dt, time) {
  camera.phase = time * camera.speed;
  camera.dir = camera.baseDir + Math.sin(camera.phase) * camera.sweep;
}

/** True when the camera is switched off by an EMP right now. */
export function cameraIsOff(camera, time) {
  return time < camera.disabledUntil;
}

/** True when the camera can see the thief right now. */
export function cameraSeesThief(camera, thief, parsed, hidden, time) {
  if (cameraIsOff(camera, time) || hidden) return false;
  const dx = thief.x - camera.x;
  const dy = thief.y - camera.y;
  const dist = Math.hypot(dx, dy);
  if (dist > camera.range) return false;
  let diff = Math.atan2(dy, dx) - camera.dir;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) > CAMERA_VIEW_HALF_ANGLE) return false;
  return hasLineOfSight(parsed, camera.x, camera.y, thief.x, thief.y);
}
