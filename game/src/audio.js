// WebAudio sounds for Velvet Heist: footsteps, loot chimes, alarm sirens and a quiet
// ambient bass line, all made with oscillators — no audio files, no network.
let audioContext = null;
let ambientNodes = null;
let muted = false;

/** Create (or reuse) the audio context; call from a user gesture or the first frame. */
export function ensureAudio() {
  if (audioContext !== null) return audioContext;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audioContext = new Ctor();
  } catch {
    audioContext = null;
  }
  return audioContext;
}

/** Toggle all sound; returns the new muted state. */
export function toggleMute() {
  muted = !muted;
  if (audioContext && audioContext.state === 'running') {
    if (muted) audioContext.suspend();
    else audioContext.resume();
  }
  return muted;
}

/** A short tone: frequency, seconds, wave shape and gain. */
export function playTone(freq, seconds, type, gainValue) {
  if (muted) return;
  const ctx = ensureAudio();
  if (ctx === null || ctx.state !== 'running') return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(gainValue || 0.08, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + seconds);
}

/** Two-note chime when loot is pocketed. */
export function playLootSound() {
  playTone(880, 0.12, 'sine', 0.1);
  setTimeout(() => playTone(1318, 0.18, 'sine', 0.1), 70);
}

/** Soft thud for a footstep (quiet, so it never drowns the music). */
export function playStepSound() {
  playTone(95, 0.06, 'triangle', 0.03);
}

/** Rising two-tone siren while the alarm is high. */
export function playAlarmSound() {
  playTone(620, 0.16, 'square', 0.05);
  setTimeout(() => playTone(470, 0.16, 'square', 0.05), 170);
}

/** Metallic clunk when the vault cracks open. */
export function playVaultSound() {
  playTone(180, 0.25, 'sawtooth', 0.09);
  setTimeout(() => playTone(120, 0.3, 'sawtooth', 0.09), 120);
  setTimeout(() => playTone(990, 0.3, 'sine', 0.1), 260);
}

/** Low alarm sting for the caught moment. */
export function playCaughtSound() {
  playTone(220, 0.5, 'sawtooth', 0.12);
  setTimeout(() => playTone(165, 0.7, 'sawtooth', 0.12), 200);
}

/** Start the quiet ambient bass line (two slow oscillators, very low gain). */
export function startAmbientMusic() {
  const ctx = ensureAudio();
  if (ctx === null || ambientNodes !== null) return;
  try {
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    gain.connect(ctx.destination);
    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 55;
    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 82.4;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.015;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    oscA.connect(gain);
    oscB.connect(gain);
    oscA.start();
    oscB.start();
    lfo.start();
    ambientNodes = { oscA, oscB, lfo, gain };
  } catch {
    ambientNodes = null;
  }
}
