// The alarm meter: it climbs while any guard or camera sees the thief and falls back
// while the thief stays hidden. Hitting 100 means caught — but the meter gives a fair
// warning first (the screen flashes and a siren sounds well before the top).
export const ALARM_MAX = 100;
export const ALARM_GUARD_RATE = 42; // points per second while a guard watches
export const ALARM_CAMERA_RATE = 30; // points per second while a camera watches
export const ALARM_DECAY_RATE = 14; // points per second while unseen
export const ALARM_WARN_AT = 55; // the meter turns red and the warning shows here

/** Fresh alarm state. */
export function createAlarm() {
  return { value: 0, caught: false, warned: false, spottedBy: null };
}

/** Step the alarm by dt seconds; returns 'caught' the moment it tops out. */
export function stepAlarm(alarm, seenByGuard, seenByCamera, dt) {
  if (alarm.caught) return null;
  if (seenByGuard) alarm.value += ALARM_GUARD_RATE * dt;
  else if (seenByCamera) alarm.value += ALARM_CAMERA_RATE * dt;
  else alarm.value -= ALARM_DECAY_RATE * dt;
  if (alarm.value < 0) alarm.value = 0;
  if (alarm.value > ALARM_MAX) alarm.value = ALARM_MAX;
  alarm.spottedBy = seenByGuard ? 'guard' : seenByCamera ? 'camera' : null;
  if (alarm.value >= ALARM_WARN_AT) alarm.warned = true;
  if (alarm.value >= ALARM_MAX) {
    alarm.caught = true;
    return 'caught';
  }
  return null;
}

/** Reset the meter after a caught moment (the level restarts, attempts drop by one). */
export function resetAlarm(alarm) {
  alarm.value = 0;
  alarm.caught = false;
  alarm.warned = false;
  alarm.spottedBy = null;
}
