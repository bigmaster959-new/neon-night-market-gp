// audio.js — every sound synthesised in WebAudio, no audio files: a
// puttering kart engine whose pitch follows speed, drift squeal, item
// roulette ticks, boost whoosh, spin-out slide whistle and a little
// pentatonic fanfare for the finish. Starts on first user gesture.

let ctx = null, master = null, engineOsc = null, engineGain = null;
let driftOsc = null, driftGain = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);

  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 900;
  engineOsc.connect(filter).connect(engineGain).connect(master);
  engineOsc.start();

  driftOsc = ctx.createOscillator();
  driftOsc.type = 'sine';
  driftGain = ctx.createGain();
  driftGain.gain.value = 0;
  driftOsc.connect(driftGain).connect(master);
  driftOsc.start();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

// Called every frame with the player's speed and drift charge.
export function engineSound(speedRatio, drifting, boosting) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = 55 + Math.abs(speedRatio) * 165 + (boosting ? 40 : 0);
  engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
  engineGain.gain.setTargetAtTime(0.028 + Math.abs(speedRatio) * 0.05, t, 0.1);
  driftOsc.frequency.setTargetAtTime(880 + Math.sin(t * 31) * 140, t, 0.03);
  driftGain.gain.setTargetAtTime(drifting ? 0.035 : 0, t, 0.05);
}

function tone(freq, dur, type = 'square', vol = 0.12, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
}

export const sfx = {
  countBeep: () => tone(440, 0.16, 'square', 0.14),
  goBeep: () => tone(880, 0.42, 'square', 0.16),
  rouletteTick: () => tone(1200, 0.05, 'square', 0.06),
  itemGet: () => { tone(784, 0.12); tone(1047, 0.2, 'square', 0.12, null, 0.09); },
  boost: () => tone(300, 0.5, 'sawtooth', 0.1, 1200),
  mushroom: () => tone(520, 0.35, 'triangle', 0.16, 1560),
  bananaDrop: () => tone(900, 0.18, 'sine', 0.12, 300),
  slip: () => tone(1400, 0.55, 'sine', 0.14, 180),
  shellFire: () => tone(1500, 0.3, 'sawtooth', 0.08, 500),
  inkSplat: () => tone(220, 0.3, 'triangle', 0.16, 70),
  star: () => [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.16, 'square', 0.09, null, i * 0.07)),
  bump: () => tone(140, 0.12, 'triangle', 0.14, 80),
  lapBell: () => { tone(1568, 0.25, 'sine', 0.14); tone(2093, 0.35, 'sine', 0.1, null, 0.1); },
  fanfare: () => [523, 659, 784, 1047, 784, 1047].forEach(
    (f, i) => tone(f, 0.34, 'square', 0.12, null, i * 0.16)),
};
