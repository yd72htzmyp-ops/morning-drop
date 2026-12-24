/* Small Web Audio synth: every sound is a generated tone, so there are no files to load.
   iOS only allows sound after a tap, so unlock() is called from every tap. */
let ctx = null;
let enabled = true;

export const setEnabled = on => { enabled = on; };

export function unlock() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!ctx) ctx = new Ctx();
  // iOS parks the context as "suspended" or "interrupted" after a call or a lock.
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

function tone(freq, length = 0.12, { type = 'square', volume = 0.12, delay = 0 } = {}) {
  if (!enabled || !ctx || ctx.state !== 'running') return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length);
}
const tune = (notes, step, options) => notes.forEach((f, i) => f && tone(f, step * 1.8, { ...options, delay: i * step }));

export const sounds = {
  beat: () => tone(180, 0.06, { type: 'triangle', volume: 0.22 }),
  count: () => tone(740, 0.14),
  go: () => tone(1180, 0.32),
  done: () => tune([660, 880, 1320], 0.07),
  skip: () => tune([300, 200], 0.1, { type: 'triangle', volume: 0.2 }),
  finish: () => tune([523, 659, 784, 1047, 784, 1047], 0.11),
  levelUp: () => tune([392, 523, 659, 784, 1047, 1319, 1568], 0.1)
};
