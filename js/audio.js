/* All sound: beeps, a generated 120 BPM backing track, and the spoken coach.
   Nothing is a file, so it all works offline. iOS only allows sound after a tap,
   so unlock() is called from every tap. */
let ctx = null, out = null, noise = null;
let options = { sound: true, music: true, voice: true };
let speechReady = false;

export const configure = settings => {
  options = { ...settings };
  if (!options.voice) hush();
};

export function unlock() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (Ctx && !ctx) {
    ctx = new Ctx();
    // A compressor keeps music, beeps and drums from clipping together.
    out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  // iOS parks the context as "suspended" or "interrupted" after a call or a lock.
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  // The first utterance has to come from a tap too.
  if (!speechReady && options.voice && window.speechSynthesis) {
    speechReady = true;
    speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
  }
}

const running = () => ctx && ctx.state === 'running';

function tone(freq, length, { type = 'square', volume = 0.12, delay = 0, slideTo = 0 } = {}) {
  const start = ctx.currentTime + Math.max(0, delay);
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + length);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + length);
}
function hiss(length, volume, delay, cutoff) {
  const start = ctx.currentTime + Math.max(0, delay);
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  source.buffer = noise;
  filter.type = 'highpass';
  filter.frequency.value = cutoff;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(filter).connect(gain).connect(out);
  source.start(start);
  source.stop(start + length);
}

/* ---------- Beeps ---------- */

const beep = (...args) => { if (options.sound && running()) tone(...args); };
const tune = (notes, step, opts) => notes.forEach((f, i) => beep(f, step * 1.8, { ...opts, delay: i * step }));

export const sounds = {
  /* Each block sounds like what it asks for: the first action of a cycle glides up,
     the next ones glide down, for as long as the action takes. Short ones are just a hit. */
  block: (index, seconds, right) => {
    beep(right ? 240 : 180, 0.06, { type: 'triangle', volume: 0.2 });
    if (seconds >= 1) beep(index ? 390 : 260, Math.min(2.5, seconds * 0.9), { type: 'triangle', volume: 0.1, slideTo: index ? 260 : 390 });
  },
  count: () => beep(740, 0.14),
  go: () => { beep(1180, 0.32); if (options.sound && running()) hiss(0.3, 0.14, 0, 3000); },
  done: () => tune([660, 880, 1320], 0.07),
  hit: () => beep(220, 0.25, { type: 'sawtooth', volume: 0.16, slideTo: 50 }),
  skip: () => tune([300, 200], 0.1, { type: 'triangle', volume: 0.2 }),
  finish: () => tune([523, 659, 784, 1047, 784, 1047], 0.11),
  levelUp: () => tune([392, 523, 659, 784, 1047, 1319, 1568], 0.1)
};

/* ---------- Music ---------- */

export const SIXTEENTH = 0.125;   // 120 BPM: a quarter note is half a second, so whole seconds are on the beat
const BASS = [55, 55, 65.4, 49];
const LEAD = [440, 523.3, 659.3, 784, 659.3, 523.3, 880, 659.3];

/* Play sixteenth number `n`, `delay` seconds from now.
   energy 0: rest and stretching. 1: working. 2: big combo or finisher. */
export function playSixteenth(n, delay, energy) {
  if (!options.music || !running()) return;
  const step = ((n % 16) + 16) % 16;
  const root = BASS[((Math.floor(n / 16) % 4) + 4) % 4];
  if (energy === 0) {
    if (step === 0) tone(root * 2, 1.7, { type: 'triangle', volume: 0.1, delay });
    if (step === 0 || step === 8) tone(90, 0.16, { type: 'sine', volume: 0.2, delay, slideTo: 45 });
    if (step % 4 === 2) hiss(0.04, 0.02, delay, 8000);
    return;
  }
  if (step % 4 === 0) tone(140, 0.2, { type: 'sine', volume: 0.42, delay, slideTo: 42 });
  if (step % 4 === 2) hiss(0.06, 0.06, delay, 7000);
  if (step % 4 !== 0) tone(root, 0.13, { type: 'sawtooth', volume: 0.07, delay });
  if (step === 4 || step === 12) hiss(0.16, 0.12, delay, 1600);
  if (energy === 2 && step % 2 === 0) tone(LEAD[(((step / 2 + Math.floor(n / 16)) % 8) + 8) % 8], 0.14, { type: 'square', volume: 0.03, delay });
}

/* ---------- Voice coach ---------- */

function pickVoice() {
  const english = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
  return english.find(v => v.localService && /en-US/i.test(v.lang)) || english[0] || null;
}
/* `now` cuts off whatever is being said. */
export function say(text, now = false) {
  if (!options.voice || !window.speechSynthesis) return;
  if (now) speechSynthesis.cancel();
  const line = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  if (voice) line.voice = voice;
  line.lang = 'en-US';
  line.rate = 1.08;
  speechSynthesis.speak(line);
}
export function hush() {
  if (window.speechSynthesis) speechSynthesis.cancel();
}
