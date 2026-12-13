// Emberfall Lighthouse — every sound is synthesised here; no audio files.
// A soft harbour ambience (filtered noise swells) under short action blips.

let ctx = null;
let master = null;
let muted = false;
let ambienceStarted = false;

export function isMuted() { return muted; }

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

// Browsers only allow audio after a gesture; input.js calls this on the
// first click or keypress, and every sound below is a no-op until then.
export function wakeAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startAmbience();
}

function startAmbience() {
  if (ambienceStarted || !ctx) return;
  ambienceStarted = true;
  const seconds = 4;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.96 + white * 0.04; // brown-ish rumble, like surf
    data[i] = last * 3.2;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = ctx.createGain();
  gain.gain.value = 0.05;
  const swell = ctx.createOscillator();
  swell.frequency.value = 0.09;
  const swellDepth = ctx.createGain();
  swellDepth.gain.value = 0.025;
  swell.connect(swellDepth).connect(gain.gain);
  source.connect(filter).connect(gain).connect(master);
  source.start();
  swell.start();
}

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  source.connect(filter).connect(gain).connect(master);
  source.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.08); },
  move() { noiseBurst(0.12, 0.05, 900); },
  confirm() { tone(523, 0.09, 'triangle', 0.1); tone(784, 0.12, 'triangle', 0.1, null, 0.07); },
  cancel() { tone(330, 0.09, 'triangle', 0.08, 220); },
  swing() { noiseBurst(0.16, 0.12, 1800); },
  bowShot() { tone(900, 0.14, 'sawtooth', 0.05, 300); noiseBurst(0.1, 0.06, 2600); },
  hit() { noiseBurst(0.18, 0.2, 500); tone(140, 0.2, 'square', 0.08, 70); },
  miss() { noiseBurst(0.2, 0.07, 3200); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.1, null, i * 0.09)); },
  spark() { tone(1400, 0.16, 'sawtooth', 0.07, 200); noiseBurst(0.14, 0.1, 4200); },
  down() { tone(392, 0.3, 'triangle', 0.12, 98); },
  levelUp() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.24, 'triangle', 0.11, null, i * 0.1)); },
  phasePlayer() { tone(587, 0.14, 'triangle', 0.1); tone(880, 0.18, 'triangle', 0.1, null, 0.1); },
  phaseEnemy() { tone(311, 0.2, 'triangle', 0.11); tone(233, 0.26, 'triangle', 0.11, null, 0.13); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.13, null, i * 0.16)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.12, null, i * 0.2)); },
};
