/* The rules of the game. Pure functions over the state: no screen, no storage,
   and "today" is always passed in, which makes every rule testable. */
import { LEVELS, MAX_LEVEL, DAYS_PER_LEVEL, FULL_SHARE, XP, RANKS, BADGES, PHOTO_DUE_DAYS, PHOTO_LATE_DAYS } from './config.js';
import { addDays, addMonths, diffDays, isSunday, monthDays, monthOf, weekStart, weekDays } from './dates.js';

/* ---------- Day statuses ---------- */

export const restDayOf = (state, day) => state.restSwaps[weekStart(day)] || addDays(weekStart(day), 6);
export const isRest = (state, day) => restDayOf(state, day) === day;

/* FULL, MINIMUM, SICK, REST, MISSED, TODAY (still open), FUTURE, or null before day one.
   Only check-ins and sick days are stored; the rest is worked out, so it cannot be faked. */
export function statusOf(state, day, today) {
  if (state.days[day]) return state.days[day].status;
  if (day < state.startDate) return null;
  if (isRest(state, day)) return 'REST';
  if (day === today) return 'TODAY';
  return day > today ? 'FUTURE' : 'MISSED';
}
export const isTrained = status => status === 'FULL' || status === 'MINIMUM';

/* ---------- Streak: never miss twice ---------- */

/* A check-in starts a streak; FULL, MINIMUM, REST and SICK days all add to it.
   One miss is a warning, a second one before the next check-in ends it.
   Rest and sick days do not wipe out a warning: only training does. */
export function streakInfo(state, today) {
  let current = 0, best = 0, misses = 0, lost = 0;
  for (let day = state.startDate; day <= today; day = addDays(day, 1)) {
    const status = statusOf(state, day, today);
    if (status === 'TODAY') break;
    if (status === 'MISSED') {
      misses++;
      if (misses === 2) { lost = current; current = 0; }
    } else if (isTrained(status)) {
      current++;
      misses = 0;
    } else if (current > 0) {
      current++;
    }
    best = Math.max(best, current);
  }
  return { current, best, misses, lost, warning: misses === 1, broken: misses >= 2 };
}

/* The next day training is expected: today if it is still open. */
export function nextTrainingDay(state, today) {
  let day = today;
  while (!['TODAY', 'FUTURE'].includes(statusOf(state, day, today))) day = addDays(day, 1);
  return day;
}

/* ---------- Sick days and rest swaps ---------- */

export const canBeSickToday = (state, today) => statusOf(state, today, today) === 'TODAY';
/* Yesterday stays open for exactly one day. */
export const canBeSickYesterday = (state, today) => statusOf(state, addDays(today, -1), today) === 'MISSED';

export function markSick(state, day, today) {
  const allowed = day === today ? canBeSickToday(state, today) : day === addDays(today, -1) && canBeSickYesterday(state, today);
  if (!allowed) return false;
  state.days[day] = { status: 'SICK', xp: 0, seconds: 0, level: state.level, combo: 0, clean: false, comeback: false };
  return true;
}

/* Days this week's rest can move to. Empty once the rest day has been used. */
export function restOptions(state, today) {
  if (restDayOf(state, today) < today) return [];
  return weekDays(today).filter(day => day >= today && day >= state.startDate && !state.days[day]);
}
export function swapRest(state, day, today) {
  if (!restOptions(state, today).includes(day)) return false;
  if (isSunday(day)) delete state.restSwaps[weekStart(day)];
  else state.restSwaps[weekStart(day)] = day;
  return true;
}

/* ---------- Routine at a given level ---------- */

export function levelRules(level) {
  const rules = { addReps: 0, addHold: 0, patch: {} };
  for (const { patch, ...rest } of LEVELS.slice(0, level)) {
    Object.assign(rules, rest);
    Object.assign(rules.patch, patch);
  }
  return rules;
}

export function moveAtLevel(move, rules) {
  const m = { ...move, ...rules.patch[move.id] };
  if (m.kind === 'reps') m.reps += rules.addReps;
  else if (m.hold) {
    m.seconds += rules.addHold;
    if (m.min) m.min += rules.addHold;
  }
  m.cue = m.cue.replaceAll('{load}', rules.load);
  return m;
}

/* Seconds for one rep. */
export const cycleSeconds = m => m.beats.reduce((sum, [, sec]) => sum + sec, 0);

/* mode: 'full' (everything), 'abs' (no posture part), 'round' (one abs round) or 'plank' (60 sec, that's it). */
export function buildSession(state, mode, today) {
  const rules = levelRules(state.level);
  const steps = [];
  let number = 0;
  const add = (part, move, round = 0, rounds = 0) =>
    steps.push({ type: 'move', part, number: ++number, round, rounds, move: moveAtLevel(move, rules) });

  if (mode === 'plank') {
    steps.push({ type: 'move', part: 'finisher', number: 1, round: 0, rounds: 0,
      move: { id: 'minplank', name: 'Plank', kind: 'time', seconds: 60, min: 0, sets: 1, hold: true, beats: [['INHALE', 3], ['EXHALE', 3]], cue: 'One minute. That is the whole deal.' } });
  } else {
    const rounds = mode === 'round' ? 1 : rules.rounds;
    if (mode === 'full') state.routine.posture.forEach(m => add('posture', m));
    for (let r = 1; r <= rounds; r++) {
      state.routine.circuit.forEach(m => add('circuit', m, r, rounds));
      if (r < rounds) steps.push({ type: 'rest', seconds: rules.rest, round: r, rounds });
    }
    if (mode !== 'round') state.routine.finisher.forEach(m => add('finisher', m));
  }
  return { date: today, mode, level: state.level, steps, index: 0, done: 0, skipped: 0, circuitDone: 0, combo: 0, maxCombo: 0, moveXp: 0, activeMs: 0,
    pauses: 0, early: 0, cutRest: 0 };
}

/* Cut the rest of the posture part out of a running session and go to the abs.
   Moves already done stay done, and the combo survives: this is a choice, not a skipped move. */
export function jumpToAbs(session) {
  const rest = session.steps.slice(session.index).filter(s => s.part !== 'posture');
  if (session.mode !== 'full' || session.steps[session.index].part !== 'posture' || !rest.length) return false;
  session.steps = [...session.steps.slice(0, session.index), ...rest];
  let number = 0;
  for (const step of session.steps) if (step.type === 'move') step.number = ++number;
  session.mode = 'abs';
  return true;
}

export function targetText(m) {
  if (m.kind === 'reps') {
    const long = m.beats.find(([, sec]) => sec >= 3);
    const slow = long ? ` · ${long[1]}-sec ${long[0].toLowerCase()}` : '';
    const unit = m.sides ? 'per side' : m.variants ? 'of each' : m.total ? 'total' : 'reps';
    return `${m.reps} ${unit}${slow}`;
  }
  const time = m.min ? `${m.min}–${m.seconds} sec` : `${m.seconds} sec`;
  return `${m.sets > 1 ? `${m.sets} × ` : ''}${time}${m.sides ? ' per side' : ''}`;
}

/* Rough length in seconds, including the get-ready count before each move. */
export function sessionSeconds(session) {
  return session.steps.reduce((sum, { type, seconds, move }) => {
    if (type === 'rest') return sum + seconds;
    if (move.kind === 'reps') return sum + 5 + move.reps * (move.sides ? 2 : 1) * (move.variants?.length || 1) * cycleSeconds(move);
    return sum + 5 + move.seconds * (move.sides ? 2 : 1) * (move.sets || 1);
  }, 0);
}

/* ---------- Playing a session ---------- */

export function completeMove(session) {
  const step = session.steps[session.index];
  session.combo++;
  session.maxCombo = Math.max(session.maxCombo, session.combo);
  session.done++;
  if (step.part === 'circuit') session.circuitDone++;
  const xp = XP.move + Math.min(XP.comboCap, (session.combo - 1) * XP.comboStep);
  session.moveXp += xp;
  return xp;
}
export function skipMove(session) {
  session.combo = 0;
  session.skipped++;
}

/* What the work so far is worth: FULL, MINIMUM, or null for not enough. */
export function classify(session) {
  const moves = session.steps.filter(s => s.type === 'move');
  if (session.mode === 'plank') return session.done ? 'MINIMUM' : null;
  if (['full', 'abs'].includes(session.mode) && session.done >= moves.length * FULL_SHARE) return 'FULL';
  const oneRound = moves.filter(s => s.part === 'circuit' && s.round === 1).length;
  return session.circuitDone >= oneRound * FULL_SHARE ? 'MINIMUM' : null;
}

/* Save a finished session. Returns everything the end screen shows. */
export function recordSession(state, session, today) {
  const status = classify(session);
  if (!status) return null;
  const day = session.date;
  const before = state.days[day];
  const firstToday = !before || !isTrained(before.status);
  const comeback = firstToday ? streakInfo(state, day).misses === 1 : before.comeback;

  const clean = status === 'FULL' && session.skipped === 0;
  const lines = status === 'FULL'
    ? [['Moves + combo', session.moveXp], ['Full session', XP.full], ...(clean ? [['No skips', XP.noSkip]] : [])]
    : [['Moves + combo', Math.round(session.moveXp * XP.minimumShare)], ['Showed up', XP.minimum]];
  const xp = lines.reduce((sum, [, n]) => sum + n, 0);
  const seconds = Math.round(session.activeMs / 1000);

  // A second session on one day can upgrade it but never counts as another day.
  const old = firstToday ? { status: '', base: 0, xp: 0, seconds: 0, combo: 0, clean: false } : before;
  state.days[day] = {
    status: old.status === 'FULL' ? 'FULL' : status,
    base: Math.max(old.base ?? old.xp, xp), xp: Math.max(old.xp, xp), seconds: old.seconds + seconds, level: session.level, effort: old.effort || 0,
    combo: Math.max(old.combo, session.maxCombo), clean: old.clean || clean, comeback
  };

  let levelUp = false;
  if (firstToday) {
    state.levelDays = Math.min(DAYS_PER_LEVEL, state.levelDays + 1);
    if (state.levelDays >= DAYS_PER_LEVEL && state.level < MAX_LEVEL) {
      state.level++;
      state.levelDays = 0;
      state.maxLevel = Math.max(state.maxLevel, state.level);
      levelUp = true;
    }
  }
  state.session = null;
  return { status, lines, xp, seconds, combo: session.maxCombo, streak: streakInfo(state, today).current, levelUp, badges: awardBadges(state, today) };
}

export function stepBack(state) {
  if (state.level <= 1) return false;
  state.level--;
  state.levelDays = 0;
  return true;
}
export const daysToNextLevel = state => (state.level >= MAX_LEVEL ? null : DAYS_PER_LEVEL - state.levelDays);

/* ---------- XP, rank, totals ---------- */

export const totalXp = state => Object.values(state.days).reduce((sum, d) => sum + d.xp, 0);

/* Player level n starts at 250·n·(n−1) XP: 0, 500, 1500, 3000, 5000... */
export function rankInfo(xp) {
  const floor = n => 250 * n * (n - 1);
  let level = 1;
  while (xp >= floor(level + 1)) level++;
  const name = RANKS.filter(([from]) => level >= from).pop()[1];
  return { level, name, xp, toNext: floor(level + 1) - xp, progress: (xp - floor(level)) / (floor(level + 1) - floor(level)) };
}

export function monthSummary(state, month, today) {
  const count = { FULL: 0, MINIMUM: 0, REST: 0, SICK: 0, MISSED: 0, TODAY: 0, FUTURE: 0 };
  for (const day of monthDays(month)) {
    const status = statusOf(state, day, today);
    if (status) count[status]++;
  }
  const trained = count.FULL + count.MINIMUM;
  const due = trained + count.MISSED;
  const days = monthDays(month);
  const perfect = days[days.length - 1] < today && state.startDate <= days[0] && count.MISSED === 0 && trained >= 10;
  return { ...count, trained, percent: due ? Math.round((trained / due) * 100) : null, perfect };
}

export function totals(state) {
  const days = Object.values(state.days);
  const of = status => days.filter(d => d.status === status).length;
  return {
    full: of('FULL'), minimum: of('MINIMUM'), sessions: of('FULL') + of('MINIMUM'),
    minutes: Math.round(days.reduce((sum, d) => sum + d.seconds, 0) / 60),
    clean: days.filter(d => d.clean).length, comebacks: days.filter(d => d.comeback).length,
    bosses: days.filter(d => d.boss).length, questDays: days.filter(d => d.quests?.length === 3).length
  };
}

/* ---------- Badges ---------- */

export function awardBadges(state, today) {
  let perfectMonths = 0;
  for (let m = monthOf(state.startDate); m < monthOf(today); m = addMonths(m, 1)) {
    if (monthSummary(state, m, today).perfect) perfectMonths++;
  }
  const facts = { ...totals(state), best: streakInfo(state, today).best, maxLevel: state.maxLevel, perfectMonths };
  const won = BADGES.filter(b => !state.badges[b.id] && b.test(facts));
  for (const b of won) state.badges[b.id] = today;
  return won;
}

/* ---------- Weigh-in and progress photos ---------- */

export const KG_PER_LB = 0.45359237;
export const fromKg = (kg, unit) => Math.round((unit === 'lb' ? kg / KG_PER_LB : kg) * 10) / 10;
export const toKg = (value, unit) => (unit === 'lb' ? value * KG_PER_LB : value);

/* One weigh-in per Monday-Sunday week; entering it again corrects that week's figure. */
export const weighInThisWeek = (state, today) => state.weights.find(w => weekStart(w.date) === weekStart(today));
export function addWeight(state, kg, today) {
  state.weights = state.weights.filter(w => weekStart(w.date) !== weekStart(today));
  state.weights.push({ date: today, kg });
  state.weights.sort((a, b) => a.date.localeCompare(b.date));
}

/* 'ok', 'due' (3 weeks, or never taken) or 'late' (4 weeks). */
export function photoStatus(state, today) {
  if (!state.photos.last) return 'due';
  const age = diffDays(today, state.photos.last);
  return age >= PHOTO_LATE_DAYS ? 'late' : age >= PHOTO_DUE_DAYS ? 'due' : 'ok';
}

/* ---------- Hype line ---------- */

const HYPE = [
  [0, ['Day one starts now', 'Nobody is coming to do it for you', 'Get on the floor']],
  [1, ['You started. Now repeat it', 'One down. Stack another', 'Prove it was not luck']],
  [4, ['This is becoming a thing', 'Momentum looks good on you', 'Do not cool off now']],
  [7, ['A full week. Keep the beat', 'Habit loading', 'You are that person now']],
  [14, ['Two weeks deep. No excuses left', 'Abs hear you coming', 'Locked in']],
  [30, ['Thirty-plus. Absolute machine', 'Most people quit weeks ago', 'You do not negotiate']],
  [60, ['Unreasonable. Keep going', 'Discipline is just your name now', 'Built different, built daily']],
  [100, ['Triple digits. Legend behaviour', 'They should study you', 'This is who you are']]
];
export function hypeLine(state, today) {
  const { current, warning, broken, lost } = streakInfo(state, today);
  const status = statusOf(state, today, today);
  if (status === 'SICK') return 'Heal up. The streak is safe';
  if (warning) return 'Never miss twice';
  if (broken && lost) return 'Streak gone. Build a better one';
  const lines = HYPE.filter(([from]) => current >= from).pop()[1];
  return lines[Math.abs(diffDays(today, '2026-01-01')) % lines.length];
}
