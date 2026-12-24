/* Loading, checking, saving, exporting and importing the state.
   localStorage is shared with other apps on the same github.io address,
   so every key here starts with "morningdrop". */
import { DEFAULT_ROUTINE, MAX_LEVEL, DAYS_PER_LEVEL, BADGES, PHOTO_POSES } from './config.js';
import { QUESTS, GEAR } from './game.js';
import { today, isDay, isSunday, weekStart } from './dates.js';

const KEY = 'morningdrop.v1';
const APP = 'morning-drop';
const VERSION = 3;   // 2: quests, bosses, gear, the why, voice, music. 3: beats with a meaning

const copy = x => JSON.parse(JSON.stringify(x));
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x, min, max, fallback) => {
  const n = Number(x);
  return x !== '' && x !== null && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const int = (...args) => Math.round(num(...args));

export function freshState() {
  return {
    app: APP, version: VERSION,
    startDate: today(),
    days: {},            // key -> {status, xp, seconds, level, combo, clean, comeback}
    restSwaps: {},       // Monday key -> the day of that week used as rest instead of Sunday
    level: 1, levelDays: 0, maxLevel: 1,
    badges: {},          // badge id -> day earned
    weights: [],         // {date, kg}, oldest first
    photos: { last: null, done: [] },
    settings: { sound: true, voice: true, music: true, unit: 'lb' },
    why: '',             // the user's own reason, shown when they are about to quit
    gearOff: [],         // unlocked gear Zest is not wearing
    dodged: null,        // last day "Not now" was tapped
    reportSeen: null,    // Monday of the last weekly report shown
    routine: copy(DEFAULT_ROUTINE),
    session: null        // unfinished workout, so closing the app loses nothing
  };
}

/* Blocks for moves saved before version 3, or added without any. */
function defaultBeats(m, kind) {
  const known = Object.values(DEFAULT_ROUTINE).flat().find(d => d.id === m.id && d.kind === kind);
  if (known) return copy(known.beats);
  if (kind === 'time') return m.hold ? [['INHALE', 3], ['EXHALE', 3]] : [['GO', 1]];
  return [['GO', num(m.beat, 0.5, 20, 2)], ...(m.slow > 0 ? [[m.slowWord === 'HOLD' ? 'HOLD' : 'LOWER', num(m.slow, 0.5, 20, 3)]] : [])];
}
function cleanBeats(m, kind) {
  const beats = (Array.isArray(m.beats) ? m.beats : [])
    .filter(b => Array.isArray(b) && String(b[0]).trim() && Number(b[1]) > 0).slice(0, 6)
    .map(([word, sec]) => [String(word).trim().toUpperCase().slice(0, 10), num(sec, 0.5, 60, 1)]);
  return beats.length ? beats : defaultBeats(m, kind);
}

/* Clean one move, whether it comes from the editor or an imported file. */
export function cleanMove(m) {
  const move = {
    id: String(m.id || 'm' + Math.random().toString(36).slice(2, 9)).slice(0, 40),
    name: String(m.name || 'Move').trim().slice(0, 40) || 'Move',
    kind: m.kind === 'time' ? 'time' : 'reps',
    cue: String(m.cue || '').trim().slice(0, 120)
  };
  move.beats = cleanBeats(m, move.kind);
  if (m.sides) move.sides = true;
  if (move.kind === 'reps') {
    move.reps = int(m.reps, 1, 200, 10);
    if (m.total && !m.sides) move.total = true;
    if (Array.isArray(m.variants) && m.variants.length) move.variants = m.variants.slice(0, 5).map(v => String(v).slice(0, 3));
  } else {
    move.seconds = int(m.seconds, 5, 1800, 30);
    move.min = int(m.min, 0, move.seconds, 0);
    move.sets = int(m.sets, 1, 20, 1);
    move.hold = !!m.hold;
  }
  return move;
}

/* Turn any saved or imported object into a valid state. Throws if it is not ours. */
export function normalise(raw) {
  if (!isObj(raw) || raw.app !== APP) throw new Error('This is not a Morning Drop backup file.');
  if (!(raw.version <= VERSION)) throw new Error('This backup is from a newer version of the app.');
  const s = freshState();
  // Kept within reason: every day since the start is walked through to work out the streak.
  if (isDay(raw.startDate) && raw.startDate > '2020-01-01' && raw.startDate < s.startDate) s.startDate = raw.startDate;

  for (const [key, d] of Object.entries(isObj(raw.days) ? raw.days : {})) {
    if (!isDay(key) || !isObj(d) || !['FULL', 'MINIMUM', 'SICK'].includes(d.status)) continue;
    s.days[key] = {
      status: d.status, xp: int(d.xp, 0, 1e5, 0), seconds: int(d.seconds, 0, 86400, 0),
      level: int(d.level, 1, MAX_LEVEL, 1), combo: int(d.combo, 0, 1000, 0), clean: !!d.clean, comeback: !!d.comeback,
      base: int(d.base ?? d.xp, 0, 1e5, 0), mult: num(d.mult, 1, 2, 1), damage: int(d.damage, 0, 100, 0), boss: !!d.boss,
      quests: QUESTS.map(q => q.id).filter(id => Array.isArray(d.quests) && d.quests.includes(id)), effort: int(d.effort, 0, 3, 0)
    };
  }
  for (const [week, day] of Object.entries(isObj(raw.restSwaps) ? raw.restSwaps : {})) {
    if (isDay(week) && isDay(day) && weekStart(day) === week && !isSunday(day)) s.restSwaps[week] = day;
  }
  s.level = int(raw.level, 1, MAX_LEVEL, 1);
  s.levelDays = int(raw.levelDays, 0, DAYS_PER_LEVEL, 0);
  s.maxLevel = Math.max(s.level, int(raw.maxLevel, 1, MAX_LEVEL, 1));
  for (const b of BADGES) if (isObj(raw.badges) && isDay(raw.badges[b.id])) s.badges[b.id] = raw.badges[b.id];

  const weights = new Map();
  for (const w of Array.isArray(raw.weights) ? raw.weights : []) {
    if (isObj(w) && isDay(w.date) && w.kg > 0 && w.kg < 700) weights.set(w.date, { date: w.date, kg: Number(w.kg) });
  }
  s.weights = [...weights.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (isObj(raw.photos)) {
    if (isDay(raw.photos.last)) s.photos.last = raw.photos.last;
    if (Array.isArray(raw.photos.done)) s.photos.done = PHOTO_POSES.filter(p => raw.photos.done.includes(p));
  }
  if (isObj(raw.settings)) {
    for (const key of ['sound', 'voice', 'music']) s.settings[key] = raw.settings[key] !== false;
    s.settings.unit = raw.settings.unit === 'kg' ? 'kg' : 'lb';
  }
  if (isObj(raw.routine)) {
    for (const part of Object.keys(DEFAULT_ROUTINE)) {
      const moves = Array.isArray(raw.routine[part]) ? raw.routine[part].filter(isObj).map(cleanMove) : [];
      if (moves.length) s.routine[part] = moves;
    }
  }
  s.why = String(raw.why || '').trim().slice(0, 120);
  if (Array.isArray(raw.gearOff)) s.gearOff = GEAR.map(g => g.id).filter(id => raw.gearOff.includes(id));
  if (isDay(raw.dodged)) s.dodged = raw.dodged;
  if (isDay(raw.reportSeen)) s.reportSeen = raw.reportSeen;
  s.session = cleanSession(raw.session);
  return s;
}

/* An unfinished workout is only kept when it is complete enough to resume. */
function cleanSession(x) {
  if (!isObj(x) || !isDay(x.date) || !Array.isArray(x.steps) || !x.steps.length || !['full', 'abs', 'round', 'plank'].includes(x.mode)) return null;
  const steps = x.steps.map(st => isObj(st) && (st.type === 'rest'
    ? { type: 'rest', round: int(st.round, 1, 99, 1), rounds: int(st.rounds, 1, 99, 1), seconds: int(st.seconds, 1, 600, 45) }
    : isObj(st.move) && ['posture', 'circuit', 'finisher'].includes(st.part) && {
      type: 'move', part: st.part, number: int(st.number, 1, 999, 1), round: int(st.round, 0, 99, 0), rounds: int(st.rounds, 0, 99, 0), move: cleanMove(st.move)
    }));
  if (steps.some(st => !st) || !(x.index >= 0 && x.index < steps.length)) return null;
  return {
    date: x.date, mode: x.mode, level: int(x.level, 1, MAX_LEVEL, 1), steps, index: int(x.index, 0, steps.length - 1, 0),
    done: int(x.done, 0, 999, 0), skipped: int(x.skipped, 0, 999, 0), circuitDone: int(x.circuitDone, 0, 999, 0),
    combo: int(x.combo, 0, 999, 0), maxCombo: int(x.maxCombo, 0, 999, 0), moveXp: int(x.moveXp, 0, 1e5, 0), activeMs: num(x.activeMs, 0, 864e5, 0),
    pauses: int(x.pauses, 0, 999, 0), early: int(x.early, 0, 999, 0), cutRest: int(x.cutRest, 0, 999, 0)
  };
}

export function load() {
  const text = localStorage.getItem(KEY);
  if (!text) return freshState();
  try {
    return normalise(JSON.parse(text));
  } catch (err) {
    // Never overwrite something unreadable: park it under another key first.
    localStorage.setItem(KEY + '.unreadable', text);
    return freshState();
  }
}

/* Returns false when the phone refuses to store it, so the UI can say so. */
export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    return false;
  }
}

/* Hand a file to the user. iOS home-screen apps handle the share sheet ("Save to Files",
   Messages...) better than downloads. Returns false when they closed it. */
export async function giveFile(file, text) {
  const data = text ? { files: [file], text } : { files: [file] };
  if (navigator.maxTouchPoints > 0 && navigator.canShare && navigator.canShare(data)) {
    try {
      await navigator.share(data);
      return true;
    } catch (err) {
      if (err.name === 'AbortError') return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
export const exportFile = state => giveFile(new File([JSON.stringify({ ...state, session: null }, null, 2)],
  `morning-drop-${today()}.json`, { type: 'application/json' }));

export const parseBackup = text => {
  let raw;
  try { raw = JSON.parse(text); } catch (err) { throw new Error('That file is not readable JSON.'); }
  return { ...normalise(raw), session: null };
};
