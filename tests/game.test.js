import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import * as L from '../js/logic.js';
import { addDays } from '../js/dates.js';
import { freshState, normalise } from '../js/store.js';

const MON = '2026-06-01';
const day = n => addDays(MON, n);
const fresh = extra => ({ ...freshState(), startDate: MON, ...extra });
function play(s, mode, n, { minutes = 400, skips = 0 } = {}) {
  const x = L.buildSession(s, mode, day(n));
  for (; x.index < x.steps.length; x.index++) {
    if (x.steps[x.index].type === 'rest') continue;
    if (skips-- > 0) L.skipMove(x); else L.completeMove(x);
  }
  return G.finishSession(s, x, day(n), minutes);
}

test('boss: five full sessions out of six win, paid once', () => {
  const s = fresh();
  assert.equal(G.bossInfo(s, MON).max, 480);
  for (let n = 0; n < 4; n++) assert.equal(play(s, 'full', n).bossDown, false);
  const win = play(s, 'full', 4);
  assert.equal(win.bossDown, true);
  assert.ok(win.lines.some(([name]) => name === 'Boss down'));
  assert.equal(play(s, 'full', 5).bossDown, false);
  assert.equal(G.records(s).bosses, 1);
  assert.notEqual(G.bossInfo(s, day(7)).id, G.bossInfo(s, MON).id);
  assert.equal(G.bossInfo(s, day(7)).hp, 480);
});

test('boss: a sick day shrinks it, a Sunday start has none, repeats do not stack damage', () => {
  const s = fresh();
  L.markSick(s, day(0), day(0));
  assert.equal(G.bossInfo(s, day(0)).max, 400);
  play(s, 'plank', 1); play(s, 'plank', 1);
  assert.equal(G.bossInfo(s, day(1)).hp, 375);
  assert.equal(G.bossInfo({ ...fresh(), startDate: day(6) }, day(6)).max, 0);
});

test('quests: stable per day, three different ones, only paid on a full session', () => {
  const ids = n => G.questsFor(day(n)).map(q => q.id);
  assert.deepEqual(ids(3), ids(3));
  const seen = new Set();
  for (let n = 0; n < 60; n++) { assert.equal(new Set(ids(n)).size, 3); ids(n).forEach(i => seen.add(i)); }
  assert.equal(seen.size, G.QUESTS.length);
  const s = fresh();
  assert.deepEqual(play(s, 'plank', 0).quests, []);
  assert.equal(play(s, 'full', 0).quests.length, 3);
});

test('streak multiplier: +10% a week, capped, gone after a broken streak', () => {
  assert.deepEqual([0, 6, 7, 21, 70, 400].map(G.multiplierFor), [1, 1, 1.1, 1.3, 2, 2]);
  const s = fresh();
  for (let n = 0; n < 9; n++) if (!L.isRest(s, day(n))) play(s, 'full', n);
  assert.equal(s.days[day(8)].mult, 1.1);
  assert.equal(G.multiplier(s, day(11)), 1);
});

test('XP on the receipt always adds up to the day, also after an upgrade', () => {
  const s = fresh();
  for (const mode of ['plank', 'full', 'round']) {
    const result = play(s, mode, 0);
    assert.equal(result.lines.reduce((sum, [, n]) => sum + n, 0), s.days[day(0)].xp);
  }
  assert.equal(L.totalXp(s), s.days[day(0)].xp);
});

test('gear unlocks by rank and can be taken off', () => {
  const s = fresh();
  assert.deepEqual(G.wornGear(s), []);
  s.days[day(0)] = { status: 'FULL', xp: G.xpForRank(5) };
  assert.deepEqual(G.wornGear(s), ['shades', 'cape']);
  s.gearOff = ['cape'];
  assert.deepEqual(G.wornGear(s), ['shades']);
  assert.equal(G.nextGear(s).id, 'medal');
});

test('weekly report grades last week, and stays quiet without one', () => {
  const s = fresh();
  assert.equal(G.weeklyReport(s, day(3)), null);
  [0, 1, 2, 4, 5].forEach(n => play(s, 'full', n));
  const r = G.weeklyReport(s, day(7));
  assert.deepEqual([r.grade, r.trained, r.missed], ['A', 5, 1]);
  assert.equal(G.weeklyReport(s, day(14)).grade, 'F');
});

test('level forecast follows the real pace', () => {
  const s = fresh();
  assert.equal(G.levelForecast(s, day(0)), null);
  for (let n = 0; n < 6; n++) play(s, 'full', n);
  assert.equal(G.levelForecast(s, day(5)), day(13));   // 6 for 6, 8 to go
});

test('version 1 data moves over without losing anything', () => {
  const old = { app: 'morning-drop', version: 1, startDate: MON, days: { [MON]: { status: 'FULL', xp: 600, seconds: 1200, level: 1, combo: 29, clean: true } }, routine: { finisher: [{ id: 'twists', name: 'Russian twists', kind: 'reps', reps: 20, total: true, beat: 1.4 }] } };
  const s = normalise(old);
  assert.equal(s.days[MON].xp, 600);
  assert.deepEqual(s.routine.finisher[0].beats, [['TURN', 1.5]]);
  const once = normalise(s);
  assert.deepEqual(normalise(once), once);
});

test('day one is credited once, only on a phone that had the app that day', () => {
  const D1 = '2026-12-23', next = '2026-12-24';
  const s = { ...freshState(), startDate: D1 };
  assert.equal(G.creditDayOne(s, next), true);
  assert.deepEqual([s.days[D1].status, s.levelDays, L.streakInfo(s, next).current], ['FULL', 1, 1]);
  const saved = structuredClone(s);
  assert.equal(G.creditDayOne(s, next), false);
  assert.deepEqual(s, saved);
  assert.equal(G.creditDayOne({ ...freshState(), startDate: next }, next), false);
  const real = { ...freshState(), startDate: D1, days: { [D1]: { status: 'FULL', xp: 512 } } };
  assert.equal(G.creditDayOne(real, next), false);
  assert.equal(real.days[D1].xp, 512);
  const partial = { ...freshState(), startDate: D1, levelDays: 1, days: { [D1]: { status: 'MINIMUM', xp: 25, seconds: 60, level: 1 } } };
  G.creditDayOne(partial, next);
  assert.deepEqual([partial.days[D1].status, partial.levelDays], ['FULL', 1]);
});
