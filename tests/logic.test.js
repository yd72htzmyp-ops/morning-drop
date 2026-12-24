import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { addDays, toKey, addMonths } from '../js/dates.js';
import { freshState, normalise } from '../js/store.js';
import { buildTimeline } from '../js/player.js';

// 2026-06-01 is a Monday, so 06-07, 06-14... are Sundays.
const MON = '2026-06-01';
const day = n => addDays(MON, n);
const fresh = (start = MON) => ({ ...freshState(), startDate: start });
const put = (s, n, status = 'FULL') => { s.days[day(n)] = { status, xp: 100, seconds: 1200, level: 1 }; };
/* Play a whole session; `skips` are move numbers to skip. */
function play(s, mode, today, skips = []) {
  const x = L.buildSession(s, mode, today);
  for (; x.index < x.steps.length; x.index++) {
    const step = x.steps[x.index];
    if (step.type === 'rest') continue;
    if (skips.includes(step.number)) L.skipMove(x); else L.completeMove(x);
  }
  x.activeMs = 20 * 60e3;
  return L.recordSession(s, x, today);
}

test('day keys survive daylight saving and leap years', () => {
  let k = '2024-01-01';
  for (let i = 0; i < 366; i++) k = addDays(k, 1);
  assert.equal(k, '2025-01-01');
  assert.equal(toKey(new Date(2026, 2, 29, 0, 5)), '2026-03-29');
  assert.equal(addMonths('2026-12', 1), '2027-01');
});

test('Sunday is rest and counts toward the streak', () => {
  const s = fresh();
  for (let i = 0; i < 6; i++) put(s, i);
  assert.equal(L.statusOf(s, day(6), day(6)), 'REST');
  assert.equal(L.streakInfo(s, day(6)).current, 7);
});

test('full, minimum, sick and rest all count', () => {
  const s = fresh();
  put(s, 0); put(s, 1, 'MINIMUM'); put(s, 2, 'SICK'); put(s, 3); put(s, 4); put(s, 5);
  assert.equal(L.streakInfo(s, day(7)).current, 7);
});

test('one miss warns, two in a row break', () => {
  const s = fresh();
  put(s, 0); put(s, 1);
  const warned = L.streakInfo(s, day(3));
  assert.deepEqual([warned.current, warned.warning, warned.broken], [2, true, false]);
  put(s, 3);
  assert.equal(L.streakInfo(s, day(3)).current, 3);
  assert.equal(L.streakInfo(s, day(3)).warning, false);
  const dead = L.streakInfo(s, day(6));
  assert.deepEqual([dead.current, dead.broken, dead.lost, dead.best], [0, true, 3, 3]);
});

test('a rest day between two misses does not save the streak', () => {
  const s = fresh();
  for (let i = 0; i < 5; i++) put(s, i);           // Sat (5) missed, Sun (6) rest
  assert.equal(L.streakInfo(s, day(6)).warning, true);
  assert.equal(L.nextTrainingDay(s, day(6)), day(7));
  assert.equal(L.streakInfo(s, day(8)).broken, true);  // Mon (7) missed too
});

test('sick: today, or yesterday if missed, nothing older, no overwriting work', () => {
  const s = fresh();
  assert.equal(L.markSick(s, day(1), day(3)), false);
  assert.equal(L.markSick(s, day(2), day(3)), true);
  assert.equal(L.markSick(s, day(4), day(3)), false);
  put(s, 3);
  assert.equal(L.markSick(s, day(3), day(3)), false);
  assert.equal(L.markSick(s, day(3), day(4)), false);
  assert.equal(L.markSick(fresh(day(4)), day(3), day(4)), false);
});

test('rest swap: this week only, not once the rest is used, not into the past', () => {
  const s = fresh();
  assert.equal(L.swapRest(s, day(1), day(2)), false);
  assert.equal(L.swapRest(s, day(7), day(2)), false);
  assert.equal(L.swapRest(s, day(3), day(2)), true);
  assert.equal(L.statusOf(s, day(3), day(3)), 'REST');
  assert.equal(L.statusOf(s, day(6), day(6)), 'TODAY');
  assert.deepEqual(L.restOptions(s, day(4)), []);
  assert.equal(L.statusOf(s, day(13), day(13)), 'REST');
});

test('level up after 14 trained days, counting neither rest, sick nor repeats', () => {
  const s = fresh();
  let trained = 0, n = 0;
  for (; s.level === 1; n++) {
    if (L.isRest(s, day(n))) continue;
    if (n === 3) { L.markSick(s, day(n), day(n)); continue; }
    play(s, trained % 2 ? 'plank' : 'full', day(n));
    play(s, 'plank', day(n));
    trained++;
  }
  assert.equal(trained, 14);
  assert.equal(n, 17);
  assert.equal(L.stepBack(s), true);
  assert.deepEqual([s.level, s.levelDays, s.maxLevel], [1, 0, 2]);
});

test('levels stack as written', () => {
  const at = level => {
    const x = L.buildSession({ ...fresh(), level }, 'full', MON);
    const find = id => L.targetText(x.steps.find(st => st.move?.id === id).move);
    const cue = id => x.steps.find(st => st.move?.id === id).move.cue;
    const rests = x.steps.filter(st => st.type === 'rest');
    return { find, cue, rounds: rests.length + 1, rest: rests[0].seconds };
  };
  const l1 = at(1);
  assert.deepEqual([l1.rounds, l1.rest], [2, 45]);
  assert.equal(l1.find('hollow'), '20–30 sec');
  assert.equal(l1.find('ytw'), '8 of each');
  assert.equal(l1.find('birddog'), '8 per side');
  assert.equal(l1.find('vacuum'), '3 × 15–20 sec');
  assert.equal(l1.find('deadbug'), '10 per side · 3-sec lower');
  assert.match(l1.cue('crunch'), /Gallon jug/);
  assert.equal(at(2).rounds, 3);
  const l3 = at(3);
  assert.equal(l3.find('crunch'), '14 reps');
  assert.equal(l3.find('plank2'), '70 sec');
  assert.equal(l3.find('climbers'), '30 sec');
  assert.match(at(4).cue('twists'), /Backpack/);
  const l5 = at(5);
  assert.equal(l5.find('hollow'), '30 sec');
  assert.match(l5.cue('legraise'), /hover/);
  const l6 = at(6);
  assert.deepEqual([l6.rounds, l6.rest], [4, 60]);
});

test('XP: combo grows, a skip breaks it, minimum pays less', () => {
  const s = fresh();
  const full = play(s, 'full', day(0));
  assert.equal(full.status, 'FULL');
  assert.equal(full.combo, 29);
  const skipped = play(s, 'full', day(1), [10]);
  assert.equal(skipped.status, 'FULL');
  assert.equal(skipped.combo, 19);
  assert.ok(skipped.xp < full.xp);
  assert.equal(play(s, 'round', day(2)).status, 'MINIMUM');
  assert.equal(play(s, 'plank', day(3)).xp, 25);
  assert.equal(play(s, 'full', day(4), Array.from({ length: 29 }, (_, i) => i + 1)), null);
  assert.equal(s.days[day(4)], undefined);
});

test('abs only: starts at the abs, counts as FULL, pays less', () => {
  const s = fresh();
  const all = play(s, 'full', day(0)), abs = play(s, 'abs', day(1));
  assert.equal(abs.status, 'FULL');
  assert.ok(abs.xp < all.xp);
  assert.equal(L.buildSession(s, 'abs', day(2)).steps[0].move.id, 'crunch');
});

test('jumping to the abs mid-posture keeps the combo and the work done', () => {
  const x = L.buildSession(fresh(), 'full', MON);
  L.completeMove(x); x.index++; L.completeMove(x); x.index++;
  assert.equal(L.jumpToAbs(x), true);
  assert.deepEqual([x.mode, x.combo, x.done, x.skipped], ['abs', 2, 2, 0]);
  assert.deepEqual([x.steps[2].move.id, x.steps[2].number], ['crunch', 3]);
  assert.equal(L.jumpToAbs(x), false);
});

test('a second session upgrades the day without counting twice', () => {
  const s = fresh();
  play(s, 'plank', day(0));
  play(s, 'full', day(0));
  play(s, 'plank', day(0));
  assert.equal(s.days[day(0)].status, 'FULL');
  assert.equal(s.levelDays, 1);
  assert.equal(L.totals(s).sessions, 1);
});

test('month completion and badges, including a perfect month', () => {
  const s = fresh();
  for (let n = 0; n < 30; n++) if (!L.isRest(s, day(n))) play(s, 'full', day(n));
  assert.equal(L.monthSummary(s, '2026-06', day(30)).percent, 100);
  L.awardBadges(s, day(30));
  for (const id of ['first', 'week', 'streak30', 'full10', 'clean', 'month', 'lvl2']) assert.ok(s.badges[id], id);
  assert.equal(s.badges.comeback, undefined);
  assert.equal(L.monthSummary(s, '2026-07', '2026-07-03').percent, 0);
});

test('weigh-in is once a week, photos every 3 to 4 weeks', () => {
  const s = fresh();
  L.addWeight(s, 80, day(0)); L.addWeight(s, 79, day(6)); L.addWeight(s, 78, day(7));
  assert.deepEqual(s.weights.map(w => w.kg), [79, 78]);
  assert.equal(L.photoStatus(s, day(0)), 'due');
  s.photos.last = day(0);
  assert.deepEqual([20, 21, 28].map(n => L.photoStatus(s, day(n))), ['ok', 'due', 'late']);
});

test('backup round trip, and bad files are refused or cleaned', () => {
  const s = fresh();
  play(s, 'full', day(0)); L.swapRest(s, day(2), day(1)); L.addWeight(s, 80, day(0));
  const loaded = normalise(JSON.parse(JSON.stringify(s)));
  for (const [key, d] of Object.entries(s.days)) assert.deepEqual({ ...loaded.days[key], ...d }, loaded.days[key]);
  for (const key of ['restSwaps', 'weights', 'badges', 'level', 'levelDays', 'startDate']) assert.deepEqual(loaded[key], s[key], key);
  assert.deepEqual(normalise(loaded), loaded);   // moves get their defaults filled in once, then stay put
  assert.throws(() => normalise({ hello: 1 }));
  assert.throws(() => normalise({ ...s, version: 99 }));
  const bad = normalise({ ...s, level: 40, days: { nope: {}, '2026-06-01': { status: 'HACK' } }, weights: [{ date: 1 }], routine: { posture: 'x' } });
  assert.deepEqual([bad.level, Object.keys(bad.days).length, bad.weights.length, bad.routine.posture.length], [6, 0, 0, 10]);
});

test('falling blocks match the target', () => {
  const steps = L.buildSession(fresh(), 'full', MON).steps.filter(x => x.move);
  const line = id => buildTimeline(steps.find(x => x.move.id === id).move);
  assert.equal(line('ytw').count, 24);
  assert.equal(line('birddog').count, 16);
  const words = id => line(id).notes.slice(0, 2).map(n => [n.word, n.len, n.side]);
  assert.deepEqual(words('deadbug'), [['LOWER', 3, 0], ['BACK', 1, 0]]);
  assert.deepEqual(words('ytw'), [['Y UP', 1, null], ['Y DOWN', 1, null]]);
  assert.deepEqual(words('climbers'), [['LEFT', 0.5, 0], ['RIGHT', 0.5, 1]]);
  steps.push(...L.buildSession(fresh(), 'plank', MON).steps, ...L.buildSession({ ...fresh(), level: 6 }, 'full', MON).steps.filter(x => x.move));
  // Every block of every move says something, and blocks fill the whole move without gaps.
  for (const { move } of steps) {
    const { notes, segments, end } = buildTimeline(move);
    assert.ok(notes.every(n => n.word && n.len > 0), move.id);
    const work = segments.length ? segments.reduce((sum, s) => sum + s.end - s.start, 0) : end;
    assert.ok(Math.abs(notes.reduce((sum, n) => sum + n.len, 0) - work) < 1e-9, move.id);
  }
  assert.equal(line('vacuum').segments.length, 3);
  assert.equal(line('sideplank').segments.length, 2);
});
