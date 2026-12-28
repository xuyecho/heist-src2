// All drawing for Velvet Heist: the room, the thief, guards and their vision cones,
// cameras, loot, the vault, the HUD (alarm meter, loot, level, attempts, minimap)
// and the title / caught / level-complete screens. Canvas 2D only, no images.
import { TILE, COLS, ROWS, HUD_HEIGHT } from './levels.js';
import { GUARD_VIEW_RANGE, GUARD_VIEW_HALF_ANGLE } from './guard.js';
import { CAMERA_VIEW_HALF_ANGLE } from './camera.js';
import { ALARM_MAX, ALARM_WARN_AT } from './alarm.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_CAUGHT = 'caught';
export const SCREEN_LEVEL_DONE = 'levelDone';
export const SCREEN_GAME_DONE = 'gameDone';

const GOLD = '#f5c542';
const TEAL = '#3fd2c0';
const DANGER = '#ff4d5e';
const CAMERA_RED = '#ff2e4d';
const FLOOR_A = '#232a3d';
const FLOOR_B = '#1e2436';
const WALL = '#3a4560';
const WALL_TOP = '#4d5a7d';

/** Fill the whole canvas with the night background. */
export function drawBackground(ctx, width, height) {
  ctx.fillStyle = '#0d1020';
  ctx.fillRect(0, 0, width, height);
}

/** Draw the floor checker, walls, cover crates, vents, exit and vault. */
export function drawRoom(ctx, state) {
  const { parsed } = state;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const px = x * TILE;
      const py = HUD_HEIGHT + y * TILE;
      const key = x + ',' + y;
      if (parsed.walls.has(key)) {
        ctx.fillStyle = WALL;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = WALL_TOP;
        ctx.fillRect(px, py, TILE, 6);
        continue;
      }
      ctx.fillStyle = (x + y) % 2 === 0 ? FLOOR_A : FLOOR_B;
      ctx.fillRect(px, py, TILE, TILE);
      if (parsed.cover.has(key)) {
        ctx.fillStyle = '#6b5636';
        ctx.fillRect(px + 5, py + 5, TILE - 10, TILE - 10);
        ctx.strokeStyle = '#8a6f45';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10);
        ctx.beginPath();
        ctx.moveTo(px + 5, py + 5);
        ctx.lineTo(px + TILE - 5, py + TILE - 5);
        ctx.stroke();
      } else if (parsed.vents.has(key)) {
        ctx.fillStyle = '#141a2c';
        ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
        ctx.strokeStyle = '#55638a';
        ctx.lineWidth = 2;
        for (let i = 1; i < 4; i += 1) {
          ctx.beginPath();
          ctx.moveTo(px + 6, py + 6 + i * 8);
          ctx.lineTo(px + TILE - 6, py + 6 + i * 8);
          ctx.stroke();
        }
      }
    }
  }
  drawExit(ctx, state);
  drawVault(ctx, state);
}

/** The glowing green exit door. */
export function drawExit(ctx, state) {
  const { exit } = state.parsed;
  if (!exit) return;
  const px = exit.x * TILE;
  const py = HUD_HEIGHT + exit.y * TILE;
  ctx.fillStyle = '#1d5c33';
  ctx.fillRect(px - 18, py - 18, 36, 36);
  ctx.strokeStyle = '#39d98a';
  ctx.lineWidth = 3;
  ctx.strokeRect(px - 18, py - 18, 36, 36);
  ctx.fillStyle = '#39d98a';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', px, py);
}

/** The vault: a heavy steel door that opens once cracked. */
export function drawVault(ctx, state) {
  const { vault } = state.parsed;
  if (!vault) return;
  const px = vault.x * TILE;
  const py = HUD_HEIGHT + vault.y * TILE;
  ctx.fillStyle = state.thief.vaultDone ? '#2f6b4f' : '#5a6274';
  ctx.beginPath();
  ctx.arc(px, py, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = state.thief.vaultDone ? '#39d98a' : GOLD;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#dfe6f2';
  ctx.beginPath();
  ctx.arc(px, py, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.thief.vaultDone ? 'OPEN' : 'VAULT', px, py - 30);
  if (state.thief.vaultProgress > 0 && !state.thief.vaultDone) {
    ctx.fillStyle = '#11141b';
    ctx.fillRect(px - 22, py + 26, 44, 7);
    ctx.fillStyle = GOLD;
    ctx.fillRect(px - 22, py + 26, 44 * state.thief.vaultProgress, 7);
  }
}

/** A loot item: a gold diamond with its value underneath. */
export function drawLoot(ctx, state) {
  for (const item of state.loot) {
    if (item.taken) continue;
    const px = item.x * TILE;
    const py = HUD_HEIGHT + item.y * TILE;
    const bob = Math.sin(state.time * 3 + item.x) * 2;
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(px, py - 12 + bob);
    ctx.lineTo(px + 10, py + bob);
    ctx.lineTo(px, py + 12 + bob);
    ctx.lineTo(px - 10, py + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.moveTo(px, py - 12 + bob);
    ctx.lineTo(px + 4, py + bob);
    ctx.lineTo(px, py + 12 + bob);
    ctx.lineTo(px - 4, py + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('$' + item.value, px, py + 24);
  }
}

/** A translucent vision cone from (x, y) tile-space, facing dir. */
export function drawCone(ctx, x, y, dir, range, halfAngle, color) {
  const px = x * TILE;
  const py = HUD_HEIGHT + y * TILE;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.arc(px, py, range * TILE, dir - halfAngle, dir + halfAngle);
  ctx.closePath();
  ctx.fill();
}

/** A guard: dark body, pale head, a red-tinted cone and a "!" when it sees the thief. */
export function drawGuard(ctx, guard, state) {
  const px = guard.x * TILE;
  const py = HUD_HEIGHT + guard.y * TILE;
  drawCone(
    ctx, guard.x, guard.y, guard.dir, GUARD_VIEW_RANGE, GUARD_VIEW_HALF_ANGLE,
    guard.spotted ? 'rgba(255,77,94,0.42)' : 'rgba(255,214,90,0.20)',
  );
  ctx.fillStyle = '#2b3350';
  ctx.beginPath();
  ctx.arc(px, py, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = guard.spotted ? DANGER : '#8fa3d9';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#e8ecf7';
  ctx.beginPath();
  ctx.arc(px + Math.cos(guard.dir) * 5, py + Math.sin(guard.dir) * 5, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b3350';
  ctx.beginPath();
  ctx.arc(px + Math.cos(guard.dir) * 8, py + Math.sin(guard.dir) * 8, 2.5, 0, Math.PI * 2);
  ctx.fill();
  if (guard.spotted) {
    ctx.fillStyle = DANGER;
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', px, py - 22);
  }
}

/** A camera: a wall mount, a sweeping red cone and a blinking red lamp. */
export function drawCamera(ctx, camera, state) {
  const px = camera.x * TILE;
  const py = HUD_HEIGHT + camera.y * TILE;
  const off = state.time < camera.disabledUntil;
  if (!off) {
    drawCone(
      ctx, camera.x, camera.y, camera.dir, camera.range, CAMERA_VIEW_HALF_ANGLE,
      camera.spotted ? 'rgba(255,46,77,0.45)' : 'rgba(255,46,77,0.22)',
    );
  }
  ctx.fillStyle = '#39415e';
  ctx.fillRect(px - 9, py - 9, 18, 18);
  ctx.strokeStyle = off ? '#55638a' : CAMERA_RED;
  ctx.lineWidth = 2;
  ctx.strokeRect(px - 9, py - 9, 18, 18);
  ctx.fillStyle = off ? '#55638a' : CAMERA_RED;
  ctx.beginPath();
  ctx.arc(px + Math.cos(camera.dir) * 6, py + Math.sin(camera.dir) * 6, 4, 0, Math.PI * 2);
  ctx.fill();
  if (!off && Math.sin(state.time * 6) > 0) {
    ctx.fillStyle = CAMERA_RED;
    ctx.beginPath();
    ctx.arc(px, py - 13, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (camera.spotted) {
    ctx.fillStyle = DANGER;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', px, py - 22);
  }
}

/** The thief: a teal-hooded figure with a direction tick, fading when hidden. */
export function drawThief(ctx, state) {
  const { thief } = state;
  const px = thief.x * TILE;
  const py = HUD_HEIGHT + thief.y * TILE;
  if (thief.hidden) {
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(px, py, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = thief.hidden ? 0.75 : 1;
  ctx.fillStyle = '#0f2e2a';
  ctx.beginPath();
  ctx.arc(px, py, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.arc(px + Math.cos(thief.facing) * 6, py + Math.sin(thief.facing) * 6, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8fffb';
  ctx.beginPath();
  ctx.arc(px + Math.cos(thief.facing) * 8, py + Math.sin(thief.facing) * 8, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (state.time < thief.smokeUntil) {
    ctx.fillStyle = 'rgba(200,200,220,0.35)';
    ctx.beginPath();
    ctx.arc(px, py, 34, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The HUD bar: title, alarm meter, loot, level, attempts, gadgets and minimap. */
export function drawHud(ctx, state) {
  const width = 1280;
  ctx.fillStyle = '#12152a';
  ctx.fillRect(0, 0, width, HUD_HEIGHT);
  ctx.fillStyle = '#2a3352';
  ctx.fillRect(0, HUD_HEIGHT - 2, width, 2);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('VELVET HEIST', 16, 28);
  ctx.fillStyle = '#aab4d4';
  ctx.font = '13px sans-serif';
  ctx.fillText(state.level.name + '  ·  ' + state.level.sub, 16, 50);

  // Alarm meter: big, centred, red when it warns.
  const meterX = 420;
  const meterW = 320;
  const alarm = state.alarm.value;
  const frac = alarm / ALARM_MAX;
  ctx.fillStyle = '#e8ecf7';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ALARM', meterX, 24);
  ctx.fillStyle = '#1a1f33';
  ctx.fillRect(meterX, 32, meterW, 22);
  const grad = ctx.createLinearGradient(meterX, 0, meterX + meterW, 0);
  grad.addColorStop(0, '#f5c542');
  grad.addColorStop(0.55, '#ff8a3d');
  grad.addColorStop(1, DANGER);
  ctx.fillStyle = grad;
  ctx.fillRect(meterX, 32, meterW * frac, 22);
  ctx.strokeStyle = alarm >= ALARM_WARN_AT ? DANGER : '#55638a';
  ctx.lineWidth = 2;
  ctx.strokeRect(meterX, 32, meterW, 22);
  ctx.fillStyle = alarm >= ALARM_WARN_AT ? DANGER : '#e8ecf7';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(Math.round(alarm) + '%', meterX + meterW + 10, 50);

  // Loot, attempts, gadgets.
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('LOOT  $' + state.score, 790, 30);
  ctx.fillStyle = '#aab4d4';
  ctx.font = '13px sans-serif';
  ctx.fillText('Vault: ' + (state.thief.vaultDone ? 'CRACKED ✓' : 'hold E at the vault'), 790, 50);
  ctx.fillStyle = '#e8ecf7';
  ctx.fillText('Attempts: ' + '●'.repeat(state.attempts) + '○'.repeat(Math.max(0, 3 - state.attempts)), 790, 70);
  ctx.fillStyle = '#8fa3d9';
  ctx.font = '12px sans-serif';
  ctx.fillText('Q smoke $400 · F EMP $600 · M mute', 420, 72);

  drawMinimap(ctx, state);
}

/** A tiny map of the room in the HUD's right corner, with the thief and exit marked. */
export function drawMinimap(ctx, state) {
  const scale = 4;
  const mw = COLS * scale;
  const mh = ROWS * scale;
  const ox = 1280 - mw - 14;
  const oy = 8;
  ctx.fillStyle = '#0a0d1a';
  ctx.fillRect(ox - 2, oy - 2, mw + 4, mh + 4);
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const key = x + ',' + y;
      if (state.parsed.walls.has(key)) ctx.fillStyle = '#4d5a7d';
      else if (state.parsed.cover.has(key)) ctx.fillStyle = '#6b5636';
      else if (state.parsed.vents.has(key)) ctx.fillStyle = '#2c3550';
      else ctx.fillStyle = '#232a3d';
      ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
    }
  }
  ctx.fillStyle = '#39d98a';
  ctx.fillRect(ox + state.parsed.exit.x * scale - 2, oy + state.parsed.exit.y * scale - 2, 5, 5);
  ctx.fillStyle = GOLD;
  ctx.fillRect(ox + state.parsed.vault.x * scale - 2, oy + state.parsed.vault.y * scale - 2, 5, 5);
  for (const guard of state.guards) {
    ctx.fillStyle = DANGER;
    ctx.fillRect(ox + guard.x * scale - 2, oy + guard.y * scale - 2, 5, 5);
  }
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.arc(ox + state.thief.x * scale, oy + state.thief.y * scale, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

/** A centred panel with a title, body lines and a hint at the bottom. */
export function drawPanel(ctx, title, lines, hint, titleColor) {
  ctx.fillStyle = 'rgba(10,13,26,0.82)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#141830';
  ctx.fillRect(340, 180, 600, 360);
  ctx.strokeStyle = titleColor || GOLD;
  ctx.lineWidth = 3;
  ctx.strokeRect(340, 180, 600, 360);
  ctx.fillStyle = titleColor || GOLD;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 640, 240);
  ctx.fillStyle = '#e8ecf7';
  ctx.font = '17px sans-serif';
  let y = 285;
  for (const line of lines) {
    ctx.fillText(line, 640, y);
    y += 30;
  }
  if (hint) {
    ctx.fillStyle = '#8fa3d9';
    ctx.font = '15px sans-serif';
    ctx.fillText(hint, 640, 505);
  }
}

/** Draw one full frame for the current screen. */
export function drawFrame(ctx, state) {
  drawBackground(ctx, 1280, 720);
  if (state.screen === SCREEN_TITLE) {
    drawRoom(ctx, state);
    for (const guard of state.guards) drawGuard(ctx, guard, state);
    for (const camera of state.cameras) drawCamera(ctx, camera, state);
    drawLoot(ctx, state);
    drawThief(ctx, state);
    drawHud(ctx, state);
    drawPanel(ctx, 'VELVET HEIST', [
      'A quiet stealth heist in three rooms.',
      'Dodge the guards, slip past the cameras,',
      'crack the vault and reach the EXIT.',
      '',
      'Move: WASD / arrows · Interact: E · Smoke: Q ($400)',
      'EMP: F ($600) · Mute: M · Click a loot gem to grab it',
    ], 'Press ENTER or click to start', GOLD);
    return;
  }
  drawRoom(ctx, state);
  for (const camera of state.cameras) drawCamera(ctx, camera, state);
  for (const guard of state.guards) drawGuard(ctx, guard, state);
  drawLoot(ctx, state);
  drawThief(ctx, state);
  drawHud(ctx, state);
  if (state.screen === SCREEN_CAUGHT) {
    drawPanel(ctx, 'CAUGHT!', [
      'The alarm hit 100% — the guards closed in.',
      'Level restarts. Attempts left: ' + state.attempts,
      '',
      'Tip: watch the cones sweep before you move,',
      'and hide behind crates or inside vents.',
    ], 'Press ENTER to try again', DANGER);
  } else if (state.screen === SCREEN_LEVEL_DONE) {
    drawPanel(ctx, 'CLEAN GETAWAY!', [
      state.level.name + ' cleared.',
      'Loot pocketed: $' + state.score,
      'Next: ' + (state.nextLevelName || 'the final room'),
    ], 'Press ENTER for the next level', '#39d98a');
  } else if (state.screen === SCREEN_GAME_DONE) {
    drawPanel(ctx, 'THE MARLOWE JOB IS DONE', [
      'All three rooms cleared. Total loot: $' + state.score,
      'Not a single alarm raised past the point of no return —',
      'or at least, not one that stuck.',
      '',
      'Thanks for playing Velvet Heist.',
    ], 'Press ENTER to play again', GOLD);
  }
  if (state.alarm.warned && state.screen === SCREEN_PLAY && state.alarm.value >= ALARM_WARN_AT) {
    ctx.fillStyle = 'rgba(255,77,94,0.10)';
    ctx.fillRect(0, HUD_HEIGHT, 1280, 640);
  }
  if (state.screen === SCREEN_PLAY && state.alarm.spottedBy) {
    ctx.fillStyle = DANGER;
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.alarm.spottedBy === 'guard' ? 'SPOTTED BY GUARD!' : 'ON CAMERA!', 640, HUD_HEIGHT + 28);
    ctx.textAlign = 'left';
  }
}
