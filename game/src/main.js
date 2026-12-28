// Velvet Heist bootstrap: builds the game state, runs the fixed-step loop, reads
// keyboard and mouse input, and stages deterministic screenshots (?shot=) and the
// scripted playtest (?autoplay=1). No Math.random anywhere: the seed drives it all.
import { LEVELS, parseMap, createRng } from './levels.js';
import { createGuard, stepGuard, guardSeesThief } from './guard.js';
import { createCamera, stepCamera, cameraSeesThief, cameraIsOff } from './camera.js';
import {
  createThief, stepThief, nearestLoot, nearVault, onExit,
  useSmokeBomb, useEmp, VAULT_CRACK_SECONDS,
} from './player.js';
import { createAlarm, stepAlarm, resetAlarm } from './alarm.js';
import {
  ensureAudio, startAmbientMusic, playLootSound, playStepSound,
  playAlarmSound, playVaultSound, playCaughtSound, toggleMute,
} from './audio.js';
import {
  drawFrame, SCREEN_TITLE, SCREEN_PLAY, SCREEN_CAUGHT,
  SCREEN_LEVEL_DONE, SCREEN_GAME_DONE,
} from './render.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const params = new URLSearchParams(window.location.search);
const SEED = Number(params.get('seed') || '1') || 1;
const SHOT = params.get('shot') || '';
const AUTOPLAY = params.get('autoplay') === '1';

window.__heistErrors = [];
window.addEventListener('error', (event) => {
  window.__heistErrors.push(String(event.message || event.error || 'error'));
  const statusEl = document.getElementById('status');
  if (statusEl) statusEl.textContent = 'ERROR: ' + window.__heistErrors.join(' | ');
});

/** Build a fresh state for one level. */
export function createGame(levelIndex, seed) {
  const level = LEVELS[levelIndex];
  const parsed = parseMap(level.map);
  const rng = createRng(seed + levelIndex * 7919);
  const cameras = [];
  level.cameras.forEach((def, i) => {
    const pos = parsed.cameras[i] || parsed.cameras[0];
    const cam = createCamera(def, pos);
    cam.speed = level.cameraSpeed * (0.9 + rng() * 0.2);
    cameras.push(cam);
  });
  const guards = level.guards.map((def) => createGuard(def, parsed, level.guardSpeed));
  const loot = level.loot.map((item) => ({ ...item, taken: false }));
  return {
    levelIndex,
    level,
    parsed,
    rng,
    thief: createThief(parsed.player),
    guards,
    cameras,
    loot,
    alarm: createAlarm(),
    score: 0,
    attempts: 3,
    time: 0,
    screen: SCREEN_TITLE,
    message: '',
    messageUntil: 0,
    nextLevelName: levelIndex + 1 < LEVELS.length ? LEVELS[levelIndex + 1].name : null,
    clickTarget: null,
    stepCount: 0,
  };
}

/** Keep the total score across levels when a level restarts or advances. */
export function carryScore(state, score) {
  state.score = score;
  return state;
}

/** One fixed step of the live game; keys is {up,down,left,right,interact}. */
export function stepGame(state, keys, dt) {
  if (state.screen !== SCREEN_PLAY) return;
  state.time += dt;
  state.stepCount += 1;
  const { thief, parsed } = state;

  // Click-to-move: steer toward the clicked tile until close, then stop.
  if (state.clickTarget) {
    const dx = state.clickTarget.x - thief.x;
    const dy = state.clickTarget.y - thief.y;
    if (Math.hypot(dx, dy) < 0.25) state.clickTarget = null;
    else {
      keys = {
        ...keys,
        left: dx < -0.1,
        right: dx > 0.1,
        up: dy < -0.1,
        down: dy > 0.1,
      };
    }
  }

  const moved = stepThief(thief, keys, parsed, dt, state.time);
  if (moved && state.stepCount % 18 === 0) playStepSound();

  // Gadgets through the step interface (the live keyboard handler uses these too
  // via its own path; the scripted pilot drives them from here).
  if (keys.smoke) {
    const bought = useSmokeBomb(thief, state.score, state.time);
    if (bought.ok) state.score = bought.score;
  }
  if (keys.emp) {
    const bought = useEmp(state.score);
    if (bought.ok) {
      state.score = bought.score;
      for (const camera of state.cameras) camera.disabledUntil = state.time + 6;
    }
  }

  for (const guard of state.guards) stepGuard(guard, dt);
  for (const camera of state.cameras) stepCamera(camera, dt, state.time);

  // Loot: E or a click on a nearby gem pockets it.
  if (keys.interact) {
    const item = nearestLoot(thief, state.loot);
    if (item) {
      item.taken = true;
      state.score += item.value;
      playLootSound();
    }
  }

  // Vault: hold E beside it to crack it.
  if (nearVault(thief, parsed.vault) && keys.interact && !thief.vaultDone) {
    thief.vaultProgress += dt / VAULT_CRACK_SECONDS;
    if (thief.vaultProgress >= 1) {
      thief.vaultProgress = 1;
      thief.vaultDone = true;
      state.score += state.level.vaultValue;
      playVaultSound();
    }
  } else if (!thief.vaultDone) {
    thief.vaultProgress = Math.max(0, thief.vaultProgress - dt * 0.5);
  }

  // Detection: any guard or camera that sees the thief right now.
  let seenByGuard = false;
  let seenByCamera = false;
  for (const guard of state.guards) {
    guard.spotted = guardSeesThief(guard, thief, parsed, thief.hidden);
    if (guard.spotted) seenByGuard = true;
  }
  for (const camera of state.cameras) {
    camera.spotted = cameraSeesThief(camera, thief, parsed, thief.hidden, state.time);
    if (camera.spotted) seenByCamera = true;
  }
  if ((seenByGuard || seenByCamera) && state.stepCount % 45 === 0) playAlarmSound();
  const result = stepAlarm(state.alarm, seenByGuard, seenByCamera, dt);
  if (result === 'caught') {
    state.screen = SCREEN_CAUGHT;
    state.attempts -= 1;
    playCaughtSound();
    return;
  }

  // Exit: only counts once the vault is cracked.
  if (onExit(thief, parsed.exit)) {
    if (thief.vaultDone) {
      if (state.levelIndex + 1 >= LEVELS.length) state.screen = SCREEN_GAME_DONE;
      else state.screen = SCREEN_LEVEL_DONE;
    } else if (state.time > state.messageUntil) {
      state.message = 'Crack the vault first — hold E beside it!';
      state.messageUntil = state.time + 2;
    }
  }
}

/** Restart the current level after being caught (keeps the score so far). */
export function restartLevel(state) {
  const score = state.score;
  const fresh = createGame(state.levelIndex, SEED);
  fresh.score = score;
  fresh.attempts = state.attempts;
  fresh.screen = SCREEN_PLAY;
  return fresh;
}

/** Advance to the next level, carrying the score. */
export function nextLevel(state) {
  const fresh = createGame(state.levelIndex + 1, SEED);
  fresh.score = state.score;
  fresh.screen = SCREEN_PLAY;
  return fresh;
}

/** Start the game over from level 1. */
export function restartGame() {
  const fresh = createGame(0, SEED);
  fresh.screen = SCREEN_PLAY;
  return fresh;
}

function readKeys() {
  return {
    up: keysDown.has('arrowup') || keysDown.has('w'),
    down: keysDown.has('arrowdown') || keysDown.has('s'),
    left: keysDown.has('arrowleft') || keysDown.has('a'),
    right: keysDown.has('arrowright') || keysDown.has('d'),
    interact: keysDown.has('e'),
  };
}

const keysDown = new Set();
let state = createGame(0, SEED);
let lastTime = 0;
let accumulator = 0;

function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = 1280;
  canvas.height = 720;
  window.__heist = state;

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (key === 'm') toggleMute();
    if (key === 'q') {
      const bought = useSmokeBomb(state.thief, state.score, state.time);
      if (bought.ok) state.score = bought.score;
    }
    if (key === 'f') {
      const bought = useEmp(state.score);
      if (bought.ok) {
        state.score = bought.score;
        for (const camera of state.cameras) camera.disabledUntil = state.time + 6;
      }
    }
    if (key === 'enter') {
      ensureAudio();
      startAmbientMusic();
      if (state.screen === SCREEN_TITLE) state.screen = SCREEN_PLAY;
      else if (state.screen === SCREEN_CAUGHT) {
        state = state.attempts <= 0 ? restartGame() : restartLevel(state);
        window.__heist = state;
      } else if (state.screen === SCREEN_LEVEL_DONE) {
        state = nextLevel(state);
        window.__heist = state;
      } else if (state.screen === SCREEN_GAME_DONE) {
        state = restartGame();
        window.__heist = state;
      }
    }
    keysDown.add(key);
  });
  window.addEventListener('keyup', (event) => keysDown.delete(event.key.toLowerCase()));

  canvas.addEventListener('mousedown', (event) => {
    ensureAudio();
    startAmbientMusic();
    if (state.screen === SCREEN_TITLE) {
      state.screen = SCREEN_PLAY;
      return;
    }
    if (state.screen !== SCREEN_PLAY) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * 1280;
    const py = ((event.clientY - rect.top) / rect.height) * 720;
    const tx = px / 40;
    const tileY = (py - 80) / 40;
    // Clicking a nearby loot gem grabs it; anywhere else is a walk order.
    const item = nearestLoot(state.thief, state.loot);
    if (item && Math.hypot(item.x - tx, item.y - tileY) < 1.2) {
      item.taken = true;
      state.score += item.value;
      playLootSound();
      return;
    }
    state.clickTarget = { x: tx, y: tileY };
  });

  // Screenshot mode: stage one deterministic scene, draw it once, stop.
  if (SHOT) {
    if (SHOT === 'vault') {
      state = createGame(1, SEED); // the bank, where the vault is the star
      window.__heist = state;
    }
    stageShot(SHOT, state, stepGame);
    window.__heist = state;
    drawFrame(ctx, state);
    window.__heistShot = SHOT;
    document.title = 'shot:' + SHOT + ':ready';
    return;
  }

  // Autoplay mode: a scripted pilot plays level 1 (then the rest) for the playtest.
  if (AUTOPLAY) {
    state.screen = SCREEN_PLAY;
    import('./shots.js').then((shots) => {
      const pilot = shots.createAutopilot(state);
      window.__heistTest = { running: true, level: 0, completed: false, caught: 0 };
      const statusEl = document.getElementById('status');
      const tick = () => {
        if (state.screen === SCREEN_PLAY) {
          const keys = pilot.nextKeys(state);
          stepGame(state, keys, STEP);
        } else if (state.screen === SCREEN_LEVEL_DONE) {
          window.__heistTest.level = state.levelIndex + 1;
          state = nextLevel(state);
          window.__heist = state;
          pilot.reset(state);
        } else if (state.screen === SCREEN_CAUGHT) {
          window.__heistTest.caught += 1;
          state = state.attempts <= 0 ? restartGame() : restartLevel(state);
          window.__heist = state;
          pilot.reset(state);
        } else if (state.screen === SCREEN_GAME_DONE) {
          window.__heistTest.completed = true;
          window.__heistTest.score = state.score;
          window.__heistTest.running = false;
          document.title = 'autoplay:done:' + state.score;
          statusEl.textContent = 'AUTOPLAY DONE score=' + state.score + ' caught=' + window.__heistTest.caught + ' errors=' + window.__heistErrors.length;
        }
        if (state.stepCount % 60 === 0) {
          statusEl.textContent = 'AUTOPLAY screen=' + state.screen + ' level=' + state.levelIndex + ' score=' + state.score + ' alarm=' + Math.round(state.alarm.value) + ' caught=' + window.__heistTest.caught + ' errors=' + window.__heistErrors.length + ' thief=' + state.thief.x.toFixed(1) + ',' + state.thief.y.toFixed(1);
        }
        drawFrame(ctx, state);
        if (window.__heistTest.running) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    return;
  }

  const loop = (now) => {
    const dt = Math.min(0.1, (now - lastTime) / 1000 || 0);
    lastTime = now;
    accumulator += dt;
    while (accumulator >= STEP) {
      stepGame(state, readKeys(), STEP);
      accumulator -= STEP;
    }
    drawFrame(ctx, state);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot();
