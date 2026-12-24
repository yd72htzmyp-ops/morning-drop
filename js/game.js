/* The motivation layer on top of logic.js: weekly boss, daily quests, streak
   multiplier, gear, weekly report and forecasts. Pure functions, like logic.js. */
import * as L from './logic.js';
import * as D from './dates.js';

/* ---------- Streak multiplier ---------- */

/* +10% XP for every full week of streak, up to double. Losing the streak loses it. */
export const multiplierFor = streak => Math.min(2, 1 + Math.floor(streak / 7) / 10);
export const multiplier = (state, today) => multiplierFor(L.streakInfo(state, today).current);

/* ---------- Weekly boss ---------- */

export const BOSSES = [
  { id: 'snooze', name: 'The Snooze', taunt: 'Five more minutes? Forever?' },
  { id: 'couch', name: 'Couch Lord', taunt: 'Sit. You were doing so well.' },
  { id: 'scroll', name: 'Doomscroll', taunt: 'One more video. Then one more.' },
  { id: 'sugar', name: 'Sugar Rush', taunt: 'Abs? I bury those.' },
  { id: 'blanket', name: 'Blanket Beast', taunt: 'It is cold out there. Stay.' },
  { id: 'later', name: 'Captain Later', taunt: 'Monday. Definitely Monday.' }
];
export const HP_PER_DAY = 80;
const DAMAGE = { full: 100, abs: 75, round: 40, plank: 25 };   // a session with every move done

export const sessionDamage = s => Math.round(DAMAGE[s.mode] * s.done / s.steps.filter(x => x.type === 'move').length);

/* One boss per Monday-Sunday week. Its health is 80 per training day, so five full
   sessions out of six bring it down. A sick day takes 80 off: no punishment for being ill. */
export function bossInfo(state, day) {
  const week = D.weekDays(day);
  const index = Math.round(D.diffDays(week[0], D.weekStart(state.startDate)) / 7) % BOSSES.length;
  const training = week.filter(d => d >= state.startDate && !L.isRest(state, d) && state.days[d]?.status !== 'SICK').length;
  const max = training * HP_PER_DAY;
  const damage = week.reduce((sum, d) => sum + (state.days[d]?.damage || 0), 0);
  return { ...BOSSES[(index + BOSSES.length) % BOSSES.length], max, hp: Math.max(0, max - damage), down: max > 0 && damage >= max };
}

/* ---------- Daily quests ---------- */

/* `test` gets the finished session, the finishing time in minutes, and whether "Not now" was tapped. */
export const QUESTS = [
  { id: 'early', name: 'Early drop', how: 'Finish before 8:00', test: f => f.minutes < 480 },
  { id: 'combo', name: 'Chain it', how: 'Reach a 20 combo', test: f => f.session.maxCombo >= 20 },
  { id: 'noskip', name: 'All of it', how: 'Skip nothing', test: f => f.session.skipped === 0 },
  { id: 'nopause', name: 'No brakes', how: 'Never pause', test: f => !f.session.pauses },
  { id: 'pace', name: 'Honest reps', how: 'Ride every rep to the last block', test: f => !f.session.early },
  { id: 'nododge', name: 'No excuses', how: 'Start without tapping Not now', test: f => !f.dodged },
  { id: 'rest', name: 'Take your rest', how: 'Never cut a rest short', test: f => !f.session.cutRest }
];
export const QUEST_XP = 30;
export const ALL_QUESTS_XP = 50;
export const BOSS_XP = 200;

/* Three a day, picked by the date so reopening the app never reshuffles them. */
export function questsFor(day) {
  let seed = [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pool = [...QUESTS];
  return [0, 1, 2].map(() => {
    seed = (Math.imul(seed ^ (seed >>> 13), 1103515245) + 12345) >>> 0;
    return pool.splice((seed >>> 8) % pool.length, 1)[0];
  });
}

/* ---------- Gear: unlocked by rank, worn by Zest ---------- */

export const GEAR = [
  { id: 'shades', name: 'Shades', rank: 3 },
  { id: 'cape', name: 'Cape', rank: 5 },
  { id: 'medal', name: 'Medal', rank: 8 },
  { id: 'crown', name: 'Crown', rank: 12 },
  { id: 'bolts', name: 'Lightning', rank: 16 },
  { id: 'flames', name: 'Flames', rank: 20 }
];
const rankOf = state => L.rankInfo(L.totalXp(state)).level;
export const unlockedGear = state => GEAR.filter(g => rankOf(state) >= g.rank);
export const nextGear = state => GEAR.find(g => rankOf(state) < g.rank) || null;
export const wornGear = state => unlockedGear(state).map(g => g.id).filter(id => !state.gearOff.includes(id));
export const xpForRank = rank => 250 * rank * (rank - 1);

/* ---------- Finishing a session: logic.js records it, this adds the extras ---------- */

export function finishSession(state, session, today, minutes) {
  const day = session.date;
  const old = state.days[day];
  const mult = old?.mult || multiplier(state, day);
  const gearBefore = unlockedGear(state).length;
  const rankBefore = rankOf(state);

  const result = L.recordSession(state, session, today);
  if (!result) return null;
  const d = state.days[day];
  const matchesToday = d.base === result.xp;

  d.mult = mult;
  d.damage = Math.max(old?.damage || 0, sessionDamage(session));
  d.quests = old?.quests || [];
  // Quests only pay on a full session, so a plank cannot farm them.
  if (result.status === 'FULL') {
    const facts = { session, minutes, dodged: state.dodged === day };
    d.quests = questsFor(day).filter(q => d.quests.includes(q.id) || q.test(facts)).map(q => q.id);
  }
  const boss = bossInfo(state, day);
  const bossPaid = D.weekDays(day).some(k => state.days[k]?.boss);
  d.boss = !!old?.boss || (boss.down && !bossPaid);

  const lines = matchesToday ? result.lines : [['Best session today', d.base]];
  const streakXp = Math.round(d.base * (mult - 1));
  if (streakXp) lines.push([`Streak x${mult.toFixed(1)}`, streakXp]);
  if (d.quests.length) lines.push([`Quests ${d.quests.length}/3`, d.quests.length * QUEST_XP + (d.quests.length === 3 ? ALL_QUESTS_XP : 0)]);
  if (d.boss) lines.push(['Boss down', BOSS_XP]);
  d.xp = lines.reduce((sum, [, n]) => sum + n, 0);

  const rank = L.rankInfo(L.totalXp(state));
  return {
    ...result, lines, xp: d.xp, damage: d.damage, quests: d.quests, boss,
    bossDown: d.boss && !old?.boss,
    gear: unlockedGear(state).slice(gearBefore),
    rankUp: rank.level > rankBefore ? rank : null,
    badges: [...result.badges, ...L.awardBadges(state, today)],
    milestone: MILESTONES.includes(result.streak) && !L.isTrained(old?.status) ? result.streak : 0
  };
}

/* The owner's very first session, played on 23 December 2026 and confirmed by them. It is
   added only when a phone that already had the app that day does not show it as FULL,
   so it changes nothing for anyone else and nothing when the session saved normally. */
const DAY_ONE = '2026-12-23';
export function creditDayOne(state, today) {
  if (today < DAY_ONE || state.startDate > DAY_ONE || state.days[DAY_ONE]?.status === 'FULL') return false;
  const session = L.buildSession({ ...state, level: 1 }, 'abs', DAY_ONE);
  for (; session.index < session.steps.length; session.index++) if (session.steps[session.index].type === 'move') L.completeMove(session);
  session.activeMs = L.sessionSeconds(session) * 1000;
  Object.assign(session, { pauses: 1, early: 1, cutRest: 1 });   // claim no quests that cannot be known
  return !!finishSession(state, session, today, 24 * 60);
}

/* ---------- What is coming next ---------- */

export const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 300, 365];
export function nextMilestone(streak) {
  const target = MILESTONES.find(m => m > streak);
  return target ? { target, left: target - streak } : null;
}

/* When the next level lands at the pace of the last two weeks. Null until there is a pace. */
export function levelForecast(state, today) {
  const left = L.daysToNextLevel(state);
  if (left === null) return null;
  const from = [D.addDays(today, -13), state.startDate].sort()[1];
  const span = D.diffDays(today, from) + 1;
  let trained = 0;
  for (let d = from; d <= today; d = D.addDays(d, 1)) if (L.isTrained(state.days[d]?.status)) trained++;
  return trained < 3 ? null : D.addDays(today, Math.ceil(left * span / trained));
}

/* ---------- Weekly report and records ---------- */

export function weekSummary(state, monday, today) {
  const days = D.weekDays(monday);
  const count = status => days.filter(d => L.statusOf(state, d, today) === status).length;
  const trained = count('FULL') + count('MINIMUM');
  const missed = count('MISSED');
  const sum = key => days.reduce((n, d) => n + (state.days[d]?.[key] || 0), 0);
  const percent = trained + missed ? Math.round(trained / (trained + missed) * 100) : null;
  return { monday, trained, full: count('FULL'), missed, sick: count('SICK'), percent, xp: sum('xp'), minutes: Math.round(sum('seconds') / 60), boss: bossInfo(state, monday) };
}

const VERDICTS = [
  [100, 'A+', 'Nothing missed. This is what change looks like.'],
  [80, 'A', 'Strong week. One slip, no spiral.'],
  [60, 'B', 'More yes than no. Close the gap.'],
  [40, 'C', 'Half in. Half in gets half the result.'],
  [1, 'D', 'You know this was not your best. Answer it this week.'],
  [0, 'F', 'Zero. It ends today, with one plank.']
];
/* Last week's grade, or null when there was nothing to grade. */
export function weeklyReport(state, today) {
  const monday = D.addDays(D.weekStart(today), -7);
  const week = weekSummary(state, monday, today);
  if (D.addDays(monday, 6) < state.startDate || week.percent === null) return null;
  const [, grade, verdict] = VERDICTS.find(([from]) => week.percent >= from);
  return { ...week, grade, verdict, before: weekSummary(state, D.addDays(monday, -7), today) };
}

export function records(state) {
  const days = Object.entries(state.days).filter(([, d]) => L.isTrained(d.status));
  const best = key => days.reduce((top, [date, d]) => ((d[key] || 0) > top.value ? { value: d[key], date } : top), { value: 0, date: null });
  return { xp: best('xp'), combo: best('combo'), bosses: days.filter(([, d]) => d.boss).length };
}

/* Two brutal ratings in the last three sessions: worth suggesting a step back. */
export function tooHard(state) {
  const last = Object.keys(state.days).filter(k => state.days[k].level === state.level && state.days[k].effort).sort().slice(-3);
  return state.level > 1 && last.filter(k => state.days[k].effort === 3).length >= 2;
}
