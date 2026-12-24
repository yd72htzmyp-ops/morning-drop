/* The coach: recorded lines from voice/, made by tools/make-voice.py.
   Lines are asked for by name ("halfway"); a random take is played, never the same twice in a row.
   A name without a recording, such as a move the user added, is simply left out. */
import { output, duck } from './audio.js';

const clips = globalThis.VOICE_CLIPS || {};   // name -> [[file, seconds], ...]
const buffers = new Map();                    // file -> promise of decoded audio
const lastTake = {};
let enabled = true, queue = [], current = null, turn = 0;

export const enableVoice = on => {
  enabled = on;
  if (!on) hush();
};
export const hasLine = name => name in clips;

function pick(name) {
  const takes = clips[name];
  let i = Math.floor(Math.random() * takes.length);
  if (takes.length > 1 && i === lastTake[name]) i = (i + 1) % takes.length;
  lastTake[name] = i;
  return takes[i];
}

function load(file) {
  if (!buffers.has(file)) {
    const { ctx } = output();
    // The callback form of decodeAudioData also works on older iPhones.
    const loading = fetch(`voice/${file}`).then(res => res.arrayBuffer())
      .then(data => new Promise((resolve, reject) => { ctx.decodeAudioData(data, resolve, reject); }));
    loading.catch(() => buffers.delete(file));
    buffers.set(file, loading);
  }
  return buffers.get(file);
}

/* Fetch and decode lines ahead of time, so they start on the beat. */
export function prepare(names) {
  if (!enabled || !output()) return;
  for (const name of names) for (const [file] of clips[name] || []) load(file).catch(() => {});
}

/* Say one or more lines in a row. `now` cuts off whatever is being said.
   Returns how many seconds the lines take, 0 when nothing will be heard. */
export function say(names, now = false) {
  if (!enabled || !output()) return 0;
  const takes = [names].flat().filter(hasLine).map(pick);
  if (!takes.length) return 0;
  if (now) hush();
  queue.push(...takes.map(([file]) => file));
  if (!current) next();
  return takes.reduce((sum, [, seconds]) => sum + seconds + 0.1, 0);
}

async function next() {
  const file = queue.shift();
  if (!file) {
    current = null;
    duck(false);
    return;
  }
  const mine = ++turn;
  current = { stop() {} };
  let buffer = null;
  try { buffer = await load(file); } catch (err) { /* offline and never cached: stay quiet */ }
  if (mine !== turn) return;            // something newer took over while loading
  if (!buffer) return next();
  const { ctx, out } = output();
  const source = ctx.createBufferSource(), gain = ctx.createGain();
  source.buffer = buffer;
  gain.gain.value = 1.15;
  source.connect(gain).connect(out);
  source.onended = () => { if (mine === turn) next(); };
  current = source;
  duck(true);
  source.start();
}

export function hush() {
  turn++;
  queue = [];
  if (current) current.stop();
  current = null;
  duck(false);
}
