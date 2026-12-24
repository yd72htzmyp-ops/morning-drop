/* Screens and wiring. The rules are in logic.js, the workout itself in player.js. */
import { LEVELS, MAX_LEVEL, DAYS_PER_LEVEL, BADGES, PHOTO_POSES } from './config.js';
import * as D from './dates.js';
import * as store from './store.js';
import * as L from './logic.js';
import * as G from './game.js';
import { mascot, bossArt, wear } from './mascot.js';
import { sounds, unlock, configure, say } from './audio.js';
import { proofCard } from './share.js';
import { Player } from './player.js';
import { openEditor } from './editor.js';
import { $, esc, toast, openOverlay, closeOverlay, closeAll, confirmSheet, confetti } from './ui.js';

let state = store.load();
let today = D.today();
let tab = 'home';
let month = D.monthOf(today);   // month shown in the calendar
let player = null;
let hiddenAt = 0;
let proof = null;               // picture for "Send proof", drawn ahead because iOS only shares straight from a tap

const firstLaunch = !localStorage.getItem('morningdrop.v1');
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function persist() {
  if (!store.save(state)) toast('Your phone refused to save. Free some space, then export a backup.');
}

/* ================= Home ================= */

function mood() {
  const status = L.statusOf(state, today, today);
  const streak = L.streakInfo(state, today);
  if (status === 'SICK') return 'sick';
  if (L.isTrained(status)) return 'party';
  if (streak.warning || (streak.broken && streak.lost)) return 'sad';
  if (status === 'REST') return 'sleepy';
  return state.level >= 4 ? 'sweaty' : 'happy';
}

function homeScreen() {
  const rank = L.rankInfo(L.totalXp(state));
  const { current } = L.streakInfo(state, today);
  return `
    <header class="hero">
      <div>
        <p class="label">Rank ${rank.level} / ${rank.name}</p>
        <h1 id="hype">${esc(L.hypeLine(state, today))}</h1>
        <p class="streak"><b id="streak">${current}</b> day streak ${G.multiplier(state, today) > 1 ? `<b class="mult">x${G.multiplier(state, today).toFixed(1)}</b> XP` : ''}</p>
      </div>
      ${mascot(mood())}
    </header>
    ${nextUp(rank)}
    ${todayCard()}
    ${calendarCard()}
    ${bossCard()}
    ${questCard()}
    ${nudges()}
    ${levelCard()}`;
}

/* The nearest thing worth getting up for, always in sight. */
function nextUp(rank) {
  const gear = G.nextGear(state);
  const { current } = L.streakInfo(state, today);
  const milestone = G.nextMilestone(current);
  const xp = gear ? G.xpForRank(gear.rank) - rank.xp : rank.toNext;
  return `<div class="next-up">
    <span><b>${xp.toLocaleString('en-US')} XP</b> to ${gear ? gear.name.toLowerCase() : `rank ${rank.level + 1}`}</span>
    ${milestone ? `<span><b>${plural(milestone.left, 'day')}</b> to a ${milestone.target}-day streak</span>` : ''}</div>`;
}

const hpBar = boss => `<div class="hp"><i style="width:${boss.max ? boss.hp / boss.max * 100 : 0}%"></i></div>`;

function bossCard() {
  const boss = G.bossInfo(state, today);
  if (!boss.max) return '<section class="card"><p class="label">Weekly boss</p><p>The first one shows up on Monday.</p></section>';
  const sessions = Math.ceil(boss.hp / 100);
  return `<section class="card boss-card">
    <p class="label">Weekly boss</p>
    <div class="row">${bossArt(boss.id, boss.down)}<div class="grow"><h2>${boss.name}</h2>
      <p class="dim">${boss.down ? `Beaten. +${G.BOSS_XP} XP. A new one arrives Monday.` : `“${boss.taunt}”`}</p></div></div>
    ${hpBar(boss)}
    <p>${boss.down ? 'Down.' : `<b>${boss.hp} HP left.</b> ${plural(sessions, 'full session')} by Sunday night finishes it.`}</p>
  </section>`;
}

function questCard() {
  const done = state.days[today]?.quests || [];
  return `<section class="card"><div class="row between"><p class="label">Today's quests</p><span class="dim">+${G.QUEST_XP} XP each, full session</span></div>
    ${G.questsFor(today).map(q => `<div class="quest ${done.includes(q.id) ? 'done' : ''}"><i>${done.includes(q.id) ? '✓' : ''}</i><span><b>${q.name}</b> ${q.how}</span></div>`).join('')}
    <p class="dim">All three: +${G.ALL_QUESTS_XP} more.</p></section>`;
}

/* What a missed day costs, said straight. Empty when nothing is at stake. */
function missedText() {
  const s = L.streakInfo(state, today);
  const must = L.nextTrainingDay(state, today);
  const when = must === today ? 'Today' : must === D.addDays(today, 1) ? 'Tomorrow' : D.dayName(must);
  if (s.warning) {
    return s.current
      ? `You missed a day. ${when} is a must. Miss again and your ${s.current}-day streak is gone.`
      : `You missed a day. ${when} is a must. Never miss twice.`;
  }
  if (s.broken) return s.lost ? `You missed twice in a row. Your ${s.lost}-day streak is over. ${when} starts the next one.` : `${when} is the day it starts again.`;
  return '';
}

function todayCard() {
  const status = L.statusOf(state, today, today);
  const missed = missedText();
  const day = state.days[today];
  const sickYesterday = L.canBeSickYesterday(state, today) ? '<button class="link" data-do="sick-yesterday">Sick yesterday</button>' : '';
  const swap = L.restOptions(state, today).length > 1 ? '<button class="link" data-do="swap">Swap rest day</button>' : '';

  if (status === 'TODAY') {
    const resume = state.session;
    return `<section class="card today open">
      <p class="label">${D.format(today, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
      <h2>Today's not done</h2>
      ${missed ? `<p class="warn">${missed}</p>` : ''}
      <button class="btn primary huge" data-do="${resume ? 'resume' : 'start'}">${resume ? 'Pick up where I left' : 'Start'}</button>
      ${resume ? '' : '<button class="btn ghost" data-do="abs">Skip posture, straight to abs</button>'}
      <button class="btn ghost" data-do="minimum">Rough morning? Do the minimum</button>
      <div class="links"><button class="link" data-do="sick">I'm sick</button>${swap}${sickYesterday}</div>
    </section>`;
  }
  const card = (title, text, buttons = '') => `<section class="card today">
      <p class="label">${D.format(today, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
      <h2>${title}</h2><p>${text}</p>${buttons}</section>`;
  if (status === 'FULL') return card('Done. Full session', `+${day.xp} XP. Same time tomorrow.`);
  if (status === 'MINIMUM') {
    return card('Minimum banked', `+${day.xp} XP and the streak is alive. Got more in you?`,
      `<button class="btn ghost" data-do="${state.session ? 'resume' : 'start'}">${state.session ? 'Pick up where I left' : 'Go for the full one'}</button>`);
  }
  if (status === 'SICK') return card('Sick day', 'Streak safe, level on pause. Sleep, drink, repeat.', '<button class="btn ghost" data-do="start">Feeling better? Train</button>');
  return card('Rest day', missed || 'You earned it. Muscles grow today.',
    `<button class="btn ghost" data-do="${state.session ? 'resume' : 'start'}">Train anyway</button><div class="links">${swap}${sickYesterday}</div>`);
}

const LEGEND = [['full', 'Full'], ['minimum', 'Minimum'], ['rest', 'Rest'], ['sick', 'Sick'], ['missed', 'Missed']];

function calendarCard() {
  const days = D.monthDays(month);
  const offset = (D.toDate(days[0]).getDay() + 6) % 7;
  const cells = days.map(day => {
    const status = L.statusOf(state, day, today);
    const classes = ['day', (status || 'none').toLowerCase(), day === today ? 'now' : ''].join(' ');
    return `<button class="${classes}" data-day="${day}" aria-label="${D.shortDate(day)}: ${(status || 'not started').toLowerCase()}">${Number(day.slice(8))}</button>`;
  });
  return `<section class="card calendar" id="calendar">
    <div class="row between">
      <button class="icon-btn" data-do="month-prev" aria-label="Previous month" ${canShowMonth(-1) ? '' : 'disabled'}>‹</button>
      <h2>${D.format(days[0], { month: 'long' })} <em>${month.slice(0, 4)}</em></h2>
      <button class="icon-btn" data-do="month-next" aria-label="Next month" ${canShowMonth(1) ? '' : 'disabled'}>›</button>
    </div>
    <div class="cal-grid" id="calGrid">
      ${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="dow">${d}</span>`).join('')}
      ${'<span></span>'.repeat(offset)}${cells.join('')}
    </div>
    <div class="legend">${LEGEND.map(([c, name]) => `<span><i class="day ${c}"></i>${name}</span>`).join('')}</div>
  </section>`;
}

/* From the month before the first one up to next month. */
function canShowMonth(step) {
  const target = D.addMonths(month, step);
  return target >= D.addMonths(D.monthOf(state.startDate), -1) && target <= D.addMonths(D.monthOf(today), 1);
}
function showMonth(step) {
  if (!canShowMonth(step)) return;
  month = D.addMonths(month, step);
  $('#calendar').outerHTML = calendarCard();
  $('#calGrid').classList.add(step > 0 ? 'from-right' : 'from-left');
  bindSwipe();
}

/* Drag the grid sideways to change month; vertical drags still scroll the page. */
function bindSwipe() {
  const card = $('#calendar');
  if (!card) return;
  const grid = $('#calGrid');
  let startX = null, dx = 0;
  const finish = () => {
    if (startX === null) return;
    startX = null;
    grid.style.transform = '';
    if (Math.abs(dx) > 50) showMonth(dx < 0 ? 1 : -1);
  };
  card.addEventListener('pointerdown', e => { startX = e.clientX; dx = 0; });
  card.addEventListener('pointermove', e => {
    if (startX === null) return;
    dx = e.clientX - startX;
    if (Math.abs(dx) > 8) grid.style.transform = `translateX(${dx * (canShowMonth(dx < 0 ? 1 : -1) ? 0.6 : 0.15)}px)`;
  });
  card.addEventListener('pointerup', finish);
  card.addEventListener('pointerleave', finish);
  card.addEventListener('pointercancel', () => { startX = null; grid.style.transform = ''; });
  // The tap that ends a swipe must not also open a day.
  card.addEventListener('click', e => { if (Math.abs(dx) > 8) { e.stopPropagation(); dx = 0; } }, true);
}

function showDay(day) {
  const status = L.statusOf(state, day, today);
  const d = state.days[day];
  const text = {
    FULL: 'Full session', MINIMUM: 'Minimum', REST: 'Rest day', SICK: 'Sick day', MISSED: 'Missed. It stays on the record',
    TODAY: 'Still open', FUTURE: 'Not here yet'
  }[status] || 'Before you started';
  toast(`${D.shortDate(day)}: ${text}${d && L.isTrained(d.status) ? ` · ${d.xp} XP · ${Math.max(1, Math.round(d.seconds / 60))} min · level ${d.level}` : ''}`);
}

function nudges() {
  const photos = L.photoStatus(state, today);
  let html = '';
  if (!installed) {
    html += `<section class="card nudge"><h3>Put it on your home screen</h3>
      <p>In Safari tap Share, then Add to Home Screen. Do it before you start: the icon keeps its own separate history.</p></section>`;
  }
  if (!state.why) html += '<section class="card nudge"><h3>Why are you doing this?</h3><p>Write it once. Zest brings it up when you want to quit.</p><button class="btn ghost" data-do="why">Write my why</button></section>';
  if (G.tooHard(state)) html += `<section class="card nudge"><h3>Level ${state.level} is winning</h3><p>You called it brutal twice in your last three sessions. Stepping back a level is a plan, not a defeat.</p></section>`;
  if (!L.weighInThisWeek(state, today)) {
    html += '<section class="card nudge"><h3>Weekly weigh-in</h3><p>Once a week, same scale, before breakfast.</p><button class="btn ghost" data-do="go-weight">Enter weight</button></section>';
  }
  if (photos !== 'ok') {
    html += `<section class="card nudge"><h3>${!state.photos.last ? 'Take your before photos' : photos === 'late' ? 'Progress photos are overdue' : 'Progress photo time'}</h3>
      <p>${PHOTO_POSES.join(', ')}. Same spot, same light.</p><button class="btn ghost" data-do="photos">Open checklist</button></section>`;
  }
  return html;
}

function levelCard() {
  const left = L.daysToNextLevel(state);
  const nextLevel = LEVELS[state.level];
  const eta = G.levelForecast(state, today);
  return `<section class="card level">
    <p class="label">Workout level</p>
    <div class="row between"><h2>Level ${state.level}</h2><span class="dim">${left === null ? 'Top level' : `${plural(left, 'training day')} to level ${state.level + 1}`}</span></div>
    <div class="pips">${Array.from({ length: DAYS_PER_LEVEL }, (_, i) => `<i class="${i < state.levelDays || left === null ? 'on' : ''}"></i>`).join('')}</div>
    <p>${esc(LEVELS[state.level - 1].summary)}.${nextLevel ? ` <span class="dim">Next: ${esc(nextLevel.summary)}.</span>` : ''}</p>
    ${eta ? `<p>At your pace you get there <b class="lime">${D.format(eta, { weekday: 'short', month: 'short', day: 'numeric' })}</b>.</p>` : ''}
    ${state.level > 1 ? '<button class="btn ghost" data-do="step-back">Too hard, step back a level</button>' : ''}
  </section>`;
}

/* ================= Stats, badges, settings ================= */

function statsScreen() {
  const m = L.monthSummary(state, D.monthOf(today), today);
  const s = L.streakInfo(state, today);
  const t = L.totals(state);
  const left = L.daysToNextLevel(state);
  const tile = (value, name) => `<div class="tile"><b>${value}</b><span>${name}</span></div>`;
  return `<header class="page"><p class="label">02 / Progress</p><h1>Stats</h1></header>
    <div class="tiles">
      ${tile(m.percent === null ? '–' : `${m.percent}%`, `${D.format(today, { month: 'long' })} completion`)}
      ${tile(s.best, 'Best streak')}
      ${tile(t.sessions, 'Total sessions')}
      ${tile(t.minutes, 'Total minutes')}
      ${tile(state.level, 'Current level')}
      ${tile(left === null ? 'Max' : left, left === null ? 'Level reached' : `Days to level ${state.level + 1}`)}
    </div>
    ${xpCard()}
    ${recordsCard()}
    ${weightCard()}
    ${photoCard()}`;
}

/* XP per week for the last eight weeks; this week is the lime one. */
function xpCard() {
  const weeks = Array.from({ length: 8 }, (_, i) => G.weekSummary(state, D.addDays(D.weekStart(today), (i - 7) * 7), today));
  const top = Math.max(1, ...weeks.map(w => w.xp));
  const report = G.weeklyReport(state, today);
  return `<section class="card"><h2>XP by week</h2>
    <div class="bars">${weeks.map((w, i) => `<div><b>${w.xp ? (w.xp >= 1000 ? `${(w.xp / 1000).toFixed(1)}k` : w.xp) : ''}</b><i class="${i === 7 ? 'now' : ''}" style="height:${w.xp / top * 100}px"></i><span>${i === 7 ? 'Now' : D.format(w.monday, { month: 'numeric', day: 'numeric' })}</span></div>`).join('')}</div>
    ${report ? '<button class="btn ghost" data-do="report">Last week\'s report</button>' : ''}</section>`;
}

function recordsCard() {
  const r = G.records(state);
  const row = (name, value, date) => `<div class="record"><span>${name}</span><b>${value}</b><small>${date ? D.shortDate(date) : ''}</small></div>`;
  return `<section class="card"><h2>Records</h2>
    ${row('Biggest day', r.xp.value ? `${r.xp.value} XP` : '–', r.xp.date)}
    ${row('Best combo', r.combo.value ? `x${r.combo.value}` : '–', r.combo.date)}
    ${row('Bosses beaten', r.bosses)}</section>`;
}

function weightCard() {
  const { unit } = state.settings;
  const thisWeek = L.weighInThisWeek(state, today);
  const last = state.weights[state.weights.length - 1];
  return `<section class="card" id="weight">
    <div class="row between"><h2>Weight</h2>${last ? `<span class="big">${L.fromKg(last.kg, unit)} <small>${unit}</small></span>` : ''}</div>
    ${weightChart()}
    <form id="weightForm" class="row">
      <input name="weight" type="text" inputmode="decimal" autocomplete="off" placeholder="${thisWeek ? 'Fix this week' : 'This week'} (${unit})" aria-label="Weight in ${unit}">
      <button class="btn primary">${thisWeek ? 'Update' : 'Save'}</button>
    </form>
    <p class="dim">${thisWeek ? `Done for this week. Next one from ${D.shortDate(D.addDays(D.weekStart(today), 7))}.` : 'One weigh-in per week. The line matters, not the day.'}</p>
  </section>`;
}

/* A plain line over time: x is the real date, y is padded so small changes stay readable. */
function weightChart() {
  const { unit } = state.settings;
  const points = state.weights.map(w => ({ date: w.date, v: L.fromKg(w.kg, unit) }));
  if (!points.length) return '<p class="empty">Your line starts with the first weigh-in.</p>';
  const W = 330, H = 150, left = 40, right = 12, top = 12, bottom = 24;
  const first = points[0].date, last = points[points.length - 1].date;
  const span = Math.max(1, D.diffDays(last, first));
  const lo = Math.min(...points.map(p => p.v)) - 1, hi = Math.max(...points.map(p => p.v)) + 1;
  const x = p => (points.length === 1 ? (left + W - right) / 2 : left + (D.diffDays(p.date, first) / span) * (W - left - right));
  const y = v => top + ((hi - v) / (hi - lo)) * (H - top - bottom);
  const grid = [hi - 1, lo + 1].filter((v, i, all) => all.indexOf(v) === i);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight from ${points[0].v} to ${points[points.length - 1].v} ${unit}">
    ${grid.map(v => `<line x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${v.toFixed(1)}</text>`).join('')}
    <polyline points="${points.map(p => `${x(p).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')}"/>
    ${points.map((p, i) => (points.length <= 16 || i === points.length - 1 ? `<circle cx="${x(p).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4"/>` : '')).join('')}
    ${points.length === 1 ? `<text x="${x(points[0])}" y="${H - 4}" text-anchor="middle">${D.shortDate(first)}</text>`
    : `<text x="${left}" y="${H - 4}">${D.shortDate(first)}</text><text x="${W - right}" y="${H - 4}" text-anchor="end">${D.shortDate(last)}</text>`}
  </svg>`;
}

function photoCard() {
  const { last, done } = state.photos;
  const status = L.photoStatus(state, today);
  return `<section class="card" id="photos">
    <h2>Progress photos</h2>
    <p class="dim">${last ? `Last set: ${D.shortDate(last)}. ${status === 'ok' ? `Next from ${D.shortDate(D.addDays(last, 21))}.` : 'Time for a new set.'}` : 'Take a before set now, then one every 3–4 weeks.'}
      Shoot with the Camera app and tick them off. Photos never enter this app.</p>
    ${status === 'ok' ? '' : PHOTO_POSES.map((p, i) => `<label class="check"><input type="checkbox" data-pose="${i}" ${done.includes(p) ? 'checked' : ''}><span>${p}</span></label>`).join('')}
  </section>`;
}

/* Zest's locker: tap unlocked gear to put it on or take it off. */
function gearCard() {
  const worn = G.wornGear(state), unlocked = G.unlockedGear(state);
  return `<section class="card locker"><div>${mascot('happy')}</div>
    <div class="chips">${G.GEAR.map(g => (unlocked.includes(g)
    ? `<button class="chip ${worn.includes(g.id) ? 'on' : ''}" data-gear="${g.id}" aria-pressed="${worn.includes(g.id)}">${g.name}</button>`
    : `<span class="chip locked">${g.name} <small>rank ${g.rank}</small></span>`)).join('')}</div></section>`;
}

function badgesScreen() {
  const won = Object.keys(state.badges).length;
  return `<header class="page"><p class="label">03 / ${won} of ${BADGES.length}</p><h1>Rewards</h1></header>
    ${gearCard()}
    <div class="badges">${BADGES.map(b => `<div class="badge ${state.badges[b.id] ? 'won' : ''}">
      <i>${b.icon}</i><b>${b.name}</b><span>${state.badges[b.id] ? D.shortDate(state.badges[b.id]) : b.how}</span></div>`).join('')}</div>`;
}

function settingsScreen() {
  const { sound, voice, music, unit } = state.settings;
  const on = value => (value ? 'on' : 'off');
  const row = (action, name, note) => `<button class="list-row" data-do="${action}"><span class="grow"><b>${name}</b><small>${note}</small></span><span aria-hidden="true">›</span></button>`;
  return `<header class="page"><p class="label">04 / Setup</p><h1>Settings</h1></header>
    <div class="list">
      ${row('voice', `Voice coach: ${on(voice)}`, 'Calls every move, so the phone can stay on the floor')}
      ${row('music', `Music: ${on(music)}`, 'Builds as your combo grows. Turn it off to play your own')}
      ${row('sound', `Beeps: ${on(sound)}`, 'Beats and countdown. Turn silent mode off to hear any of this')}
      ${row('alarm', 'Morning alarm', 'A daily calendar alert, so your phone nags you too')}
      ${row('why', 'My why', state.why ? esc(state.why) : 'Not written yet')}
      ${row('unit', `Weight in ${unit}`, `Tap for ${unit === 'lb' ? 'kg' : 'lb'}`)}
      ${row('editor', 'Edit routine', 'Moves, reps, seconds, tempo, cues')}
      ${row('rules', 'The rules', 'Streaks, levels, XP')}
    </div>
    <h3 class="label">Your data</h3>
    <div class="list">
      ${row('export', 'Export backup', 'A JSON file with your whole history')}
      ${row('import', 'Import backup', 'Replaces what is on this phone')}
    </div>
    <input type="file" id="importFile" accept=".json,application/json" hidden>
    <p class="dim">Everything lives on this phone only. Deleting the home screen icon deletes it too, so export now and then.</p>`;
}

function rulesHtml() {
  return `<h2>The rules</h2><ul class="rules">
    <li><b>Never miss twice.</b> One missed day is a warning. A second one before you train again ends the streak. A rest or sick day in between does not clear the warning.</li>
    <li><b>Full, minimum, rest and sick days</b> all keep the streak going.</li>
    <li><b>Blocks.</b> When a block hits the line, do its word until the block is gone. Longer block, slower move.</li>
    <li><b>Straight to abs</b> skips the posture part. It still counts as a full day, but with fewer moves to earn XP and 75 boss damage instead of 100.</li>
    <li><b>Full</b> means at least 80% of the moves. Less than that, but one abs round, is a minimum.</li>
    <li><b>Minimum</b> is one abs round or a 60-second plank. Half the move XP.</li>
    <li><b>Level up</b> after ${DAYS_PER_LEVEL} days you trained, full or minimum.</li>
    <li><b>Streak bonus.</b> Every full week of streak adds 10% XP, up to double. Break it and it is gone.</li>
    <li><b>Weekly boss.</b> A full session deals 100 damage, abs only 75, one abs round 40, a plank 25. Beat it by Sunday for ${G.BOSS_XP} XP. Sick days shrink it.</li>
    <li><b>Quests.</b> Three a day. They only pay on a full session.</li>
    <li><b>Rest</b> is Sunday, or another day that week if you move it before it is used.</li>
    <li><b>No cheating.</b> Past days cannot be marked done. Yesterday can be marked sick until midnight tonight.</li></ul>`;
}

/* ================= Drawing and prompts ================= */

const SCREENS = { home: homeScreen, stats: statsScreen, badges: badgesScreen, settings: settingsScreen };

function render() {
  wear(G.wornGear(state));
  $('#screen').innerHTML = SCREENS[tab]();
  $('#topBar').style.width = `${L.rankInfo(L.totalXp(state)).progress * 100}%`;
  document.querySelectorAll('.tabs button').forEach(b => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  if (tab === 'home') bindSwipe();
}
function go(to) {
  tab = to;
  render();
  $('#screen').scrollTop = 0;
}

/* The full-screen "today's not done" card, shown each time the app is opened. */
function promptToday() {
  if (player || $('#overlays').childElementCount || L.statusOf(state, today, today) !== 'TODAY') return;
  const missed = missedText();
  const { current } = L.streakInfo(state, today);
  const boss = G.bossInfo(state, today);
  const mult = G.multiplier(state, today);
  const minutes = Math.round(L.sessionSeconds(L.buildSession(state, 'full', today)) / 60);
  openOverlay(`
    <p class="label">${D.format(today, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
    <div class="versus">${mascot(missed ? 'sad' : 'focus')}${boss.max && !boss.down ? bossArt(boss.id) : ''}</div>
    <h1>Today's<br>not done</h1>
    <p class="${missed ? 'warn' : ''}">${missed || (current ? `${plural(current, 'day')} on the line. Go get number ${current + 1}.` : 'The floor is right there.')}</p>
    <div class="stakes">
      ${mult > 1 ? `<span>x${mult.toFixed(1)} XP at stake</span>` : ''}
      ${boss.max && !boss.down ? `<span>${boss.name}: ${boss.hp} HP</span>` : ''}
      ${G.questsFor(today).map(q => `<span>${q.name}: ${q.how}</span>`).join('')}
    </div>
    <button class="btn primary huge" data-do="${state.session ? 'resume' : 'start'}">${state.session ? 'Pick up where I left' : 'Start'} <small>${state.session ? '' : `about ${minutes} min`}</small></button>
    ${state.session ? '' : `<button class="btn ghost" data-do="abs">Skip posture, straight to abs <small>about ${Math.round(L.sessionSeconds(L.buildSession(state, 'abs', today)) / 60)} min</small></button>`}
    <button class="btn ghost" data-do="minimum">Rough morning? Do the minimum</button>
    <button class="link" data-do="dodge">Not now</button>`, { full: true, name: 'notdone' });
}

/* Leaving the card is possible, but only after owning it. */
function dodge() {
  state.dodged = today;
  persist();
  const { current } = L.streakInfo(state, today);
  $('[data-name=notdone] .panel').innerHTML = `
    ${mascot('sad')}
    <h1>${state.why ? 'You wrote this' : "Later is how it doesn't happen"}</h1>
    ${state.why ? `<p class="why">“${esc(state.why)}”</p>` : ''}
    <p>${current ? `Your ${current}-day streak is waiting on you.` : 'Day one keeps moving until you do it.'} A 60-second plank counts.</p>
    <button class="btn primary huge" data-do="plank">Fine. 60-sec plank</button>
    <button class="btn ghost" data-do="start">Do the full thing</button>
    <button class="link" data-do="promise">I'm choosing to put it off. I will do it today</button>`;
}

/* ================= Why, alarm, weekly report ================= */

function askWhy(then) {
  const el = openOverlay(`<h1>Why are you doing this?</h1>
    <p>One honest line. You will see it on the mornings you want to quit.</p>
    <form><input name="why" maxlength="120" autocomplete="off" aria-label="My why" placeholder="So I like what I see by summer" value="${esc(state.why)}">
    <button class="btn primary huge">That's my why</button></form>
    <button class="link" data-later>${state.why ? 'Keep it as it is' : 'Later'}</button>`, { full: true, name: 'why' });
  const finish = () => { closeOverlay(el); render(); if (then) setTimeout(then, 240); };
  $('form', el).onsubmit = e => {
    e.preventDefault();
    state.why = e.target.why.value.trim();
    persist();
    finish();
  };
  $('[data-later]', el).onclick = finish;
}

/* Each time is a small calendar file; opening it lets iOS add a repeating alert. */
function chooseAlarm() {
  const times = [];
  for (let m = 270; m <= 600; m += 15) times.push([Math.floor(m / 60), m % 60]);
  const pad = n => String(n).padStart(2, '0');
  const el = openOverlay(`<h2>Morning alarm</h2><p>Pick a time, then tap Add in the calendar that opens. It repeats Monday to Saturday.</p>
    <select aria-label="Time">${times.map(([h, m]) => `<option value="${pad(h)}${pad(m)}" ${h === 6 && m === 30 ? 'selected' : ''}>${h}:${pad(m)} AM</option>`).join('')}</select>
    <a class="btn primary" target="_blank" rel="noopener" href="alarms/0630.ics">Add to my calendar</a>
    <p class="dim">Changing the time later? Delete the old event in Calendar first.</p>
    <button class="btn ghost" data-do="close">Back</button>`, { dismiss: true, name: 'alarm' });
  $('select', el).onchange = e => { $('a', el).href = `alarms/${e.target.value}.ics`; };
}

function showReport(then) {
  const r = G.weeklyReport(state, today);
  const change = (now, before) => (before.percent === null ? '' : now === 0 ? 'same as before' : `${now > 0 ? '+' : '−'}${Math.abs(now)} vs the week before`);
  const tile = (value, name, note = '') => `<div class="tile"><b>${value}</b><span>${name}</span><small>${note}</small></div>`;
  state.reportSeen = D.weekStart(today);
  persist();
  const el = openOverlay(`<p class="label">Week of ${D.shortDate(r.monday)}</p>
    <h1>Your report card</h1><div class="grade">${r.grade}</div><p class="warn">${r.verdict}</p>
    <div class="tiles">${tile(`${r.trained}/${r.trained + r.missed}`, 'Days trained', change(r.trained - r.before.trained, r.before))}
      ${tile(r.xp.toLocaleString('en-US'), 'XP', change(r.xp - r.before.xp, r.before))}</div>
    <div class="row report-boss">${bossArt(r.boss.id, r.boss.down)}<p>${r.boss.down ? `${r.boss.name} went down.` : `${r.boss.name} got away with ${r.boss.hp} HP.`}</p></div>
    <button class="btn primary huge" data-next>${then ? 'New week. Go' : 'Close'}</button>`, { full: true, name: 'report' });
  $('[data-next]', el).onclick = () => { closeOverlay(el); if (then) setTimeout(then, 240); };
}

/* What the app opens with: last week's report once, then today's card. */
function greet() {
  if (player || $('#overlays').childElementCount) return;
  if (state.reportSeen !== D.weekStart(today) && G.weeklyReport(state, today)) showReport(promptToday);
  else promptToday();
}

function chooseMinimum() {
  const round = L.buildSession(state, 'round', today);
  openOverlay(`<h2>Rough morning</h2><p>Showing up is the win. Pick one.</p>
    <button class="btn primary huge" data-do="plank">60-sec plank</button>
    <button class="btn primary huge" data-do="round">1 abs round <small>about ${Math.round(L.sessionSeconds(round) / 60)} min</small></button>
    <button class="btn ghost" data-do="close">Back</button>`, { dismiss: true, name: 'minimum' });
}

function chooseRest() {
  const options = L.restOptions(state, today);
  const now = L.restDayOf(state, today);
  openOverlay(`<h2>Swap rest day</h2><p>One rest day a week. Move it and ${D.dayName(now)} becomes a training day.</p>
    ${options.map(day => `<button class="btn ${day === now ? 'primary' : 'ghost'}" data-rest="${day}">${D.dayName(day)}${day === today ? ' (today)' : ''}${day === now ? ' · current' : ''}</button>`).join('')}
    <button class="btn ghost" data-do="close">Back</button>`, { dismiss: true, name: 'swap' });
}

/* ================= Workout ================= */

function startWorkout(mode, session = null) {
  if (player) return;
  closeAll();
  state.session = session || L.buildSession(state, mode, today);
  const boss = G.bossInfo(state, today);
  player = new Player({
    session: state.session,
    boss: boss.max && !boss.down ? { ...boss, already: state.days[today]?.damage || 0 } : null,
    why: state.why,
    root: $('#player'),
    onSave: persist,
    onLeave: () => { player = null; persist(); render(); toast('Saved. Pick it up again before midnight.'); },
    onEnd: finished => { player = null; finishWorkout(finished); }
  });
}
function start(mode) {
  if (!state.session) return startWorkout(mode);
  confirmSheet({
    title: 'Drop the unfinished one?', text: 'You have a workout in progress. Starting this one replaces it.', yes: 'Start this one', no: 'Keep it',
    onYes: () => startWorkout(mode)
  });
}

function finishWorkout(session) {
  const now = new Date();
  const result = G.finishSession(state, session, today, now.getHours() * 60 + now.getMinutes());
  if (!result) {
    // Reached the end by skipping: say so, count nothing.
    state.session = null;
    persist();
    render();
    openOverlay(`${mascot('sad')}<h1>That one doesn't count</h1><p>Too many skips for a check-in. A 60-second plank still saves today.</p>
      <button class="btn primary huge" data-do="plank">60-sec plank</button><button class="btn ghost" data-do="close">Back</button>`, { full: true, name: 'nocount' });
    return;
  }
  persist();
  render();
  sounds.finish();
  const time = `${Math.floor(result.seconds / 60)}:${String(result.seconds % 60).padStart(2, '0')}`;
  const tile = (value, name) => `<div class="tile"><b>${value}</b><span>${name}</span></div>`;
  const el = openOverlay(`
    <p class="label">${result.status === 'FULL' ? 'Full session' : 'Minimum check-in'}</p>
    ${mascot('party')}
    <h1>${result.status === 'FULL' ? 'Morning destroyed' : 'You showed up'}</h1>
    <div class="xp">+<b id="xpCount">${result.xp}</b> XP</div>
    <div class="receipt">${result.lines.map(([name, n]) => `<div><span>${name}</span><b>+${n}</b></div>`).join('')}</div>
    <div class="tiles three">${tile(`x${result.combo}`, 'Best combo')}${tile(time, 'Time')}${tile(result.streak, 'Streak')}</div>
    ${result.milestone ? `<div class="won-badge"><i>${result.milestone}</i><span><b>${result.milestone}-day streak</b>Most people never get here</span></div>` : ''}
    ${result.boss.max ? `<div class="won-badge boss-row">${bossArt(result.boss.id, result.boss.down)}<span class="grow"><b>${result.bossDown ? `${result.boss.name} is down!` : result.boss.name}</b>${result.boss.down ? 'Beaten this week' : `${result.damage} damage today. ${result.boss.hp} HP left`}${hpBar(result.boss)}</span></div>` : ''}
    ${result.gear.map(g => `<div class="won-badge gear">${mascot('happy', [g.id])}<span><b>New gear: ${g.name}</b>Zest is wearing it now</span></div>`).join('')}
    ${result.rankUp ? `<div class="won-badge"><i>${result.rankUp.level}</i><span><b>Rank ${result.rankUp.level}: ${result.rankUp.name}</b>Rank up</span></div>` : ''}
    ${result.badges.map(b => `<div class="won-badge"><i>${b.icon}</i><span><b>${b.name}</b>${b.how}</span></div>`).join('')}
    <div class="effort"><p>How hard was it?</p><div class="chips">${['Easy', 'Just right', 'Brutal'].map((name, i) => `<button class="chip" data-effort="${i + 1}">${name}</button>`).join('')}</div></div>
    <p class="hook">${tomorrowLine(result.streak)}</p>
    <button class="btn ghost" data-do="proof">Send proof to a friend</button>
    <button class="btn primary huge" data-do="close">Done</button>
    ${state.level > 1 && !result.levelUp ? '<button class="link" data-do="step-back">Too hard, step back a level</button>' : ''}`, { full: true, name: 'end' });
  confetti(el);
  countUp($('#xpCount', el), result.xp);
  say(result.bossDown ? `Session done. ${result.boss.name} is down. ${result.xp} X P.` : `Session done. ${result.xp} X P. Day ${result.streak}.`);
  proof = null;
  proofCard({
    title: result.status === 'FULL' ? 'Morning destroyed' : 'Showed up', date: D.format(today, { weekday: 'long', month: 'long', day: 'numeric' }),
    streak: result.streak, xp: result.xp, minutes: Math.max(1, Math.round(result.seconds / 60)), combo: result.combo, boss: result.boss.max ? result.boss : null
  }).then(file => { proof = file; }).catch(() => {});
  if (result.levelUp) setTimeout(showLevelUp, 1600);
}

/* The last thing on the end screen is a reason to come back. */
function tomorrowLine(streak) {
  const next = G.nextMilestone(streak);
  const boss = G.bossInfo(state, today);
  if (next && next.left === 1) return `Tomorrow makes ${next.target} days. Do not blow it.`;
  if (G.multiplierFor(streak + 1) > G.multiplierFor(streak)) return `Tomorrow your XP bonus goes up to x${G.multiplierFor(streak + 1).toFixed(1)}.`;
  if (!boss.down && boss.hp && boss.hp <= 100) return `${boss.name} is one full session from going down.`;
  return next ? `${plural(next.left, 'day')} to a ${next.target}-day streak.` : 'See you tomorrow.';
}

function countUp(el, to) {
  const from = performance.now();
  const step = now => {
    const t = Math.min(1, (now - from) / 900);
    el.textContent = Math.round(to * (1 - (1 - t) ** 3));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function showLevelUp() {
  const el = openOverlay(`
    <div class="burst" aria-hidden="true"></div>
    <h1 class="levelup"><span>Level</span><span>up</span></h1>
    ${mascot('party')}
    <div class="lvl-number">${state.level - 1} <em>›</em> <b>${state.level}</b></div>
    <p>${esc(LEVELS[state.level - 1].summary)}</p>
    <button class="btn primary huge" data-do="close">Bring it</button>`, { full: true, name: 'levelup' });
  confetti(el);
  sounds.levelUp();
}

/* A workout left open on an earlier day: real work still counts for that day, the rest is dropped. */
function settleOldSession() {
  if (!state.session || state.session.date === today) return;
  G.finishSession(state, state.session, today, 24 * 60);
  state.session = null;
  persist();
}

/* ================= Actions ================= */

function sick(day) {
  const isToday = day === today;
  confirmSheet({
    title: isToday ? 'Really sick?' : 'Sick yesterday?',
    text: isToday ? 'Tired is not sick. If you are, rest: the streak holds and level progress waits.' : 'Be honest. It will show as a sick day and the streak holds.',
    yes: isToday ? "Yes, I'm sick" : 'Yes, I was sick', no: 'No',
    onYes: () => { L.markSick(state, day, today); persist(); closeAll(); render(); }
  });
}

const ACTIONS = {
  start: () => start('full'),
  abs: () => start('abs'),
  round: () => start('round'),
  plank: () => start('plank'),
  resume: () => startWorkout(null, state.session),
  minimum: chooseMinimum,
  dodge,
  promise: () => { closeOverlay(); toast('Said it. Now do it.'); },
  close: () => closeOverlay(),
  sick: () => sick(today),
  'sick-yesterday': () => sick(D.addDays(today, -1)),
  swap: chooseRest,
  'month-prev': () => showMonth(-1),
  'month-next': () => showMonth(1),
  'go-weight': () => { go('stats'); $('#weight').scrollIntoView(); },
  photos: () => { go('stats'); $('#photos').scrollIntoView(); },
  'step-back': () => confirmSheet({
    title: `Back to level ${state.level - 1}?`,
    text: `${LEVELS[state.level - 2].summary}. You need ${DAYS_PER_LEVEL} training days to climb back. Clean reps beat ugly ones.`,
    yes: 'Step back', no: 'I can take it',
    onYes: () => { L.stepBack(state); state.session = null; persist(); render(); toast(`Level ${state.level}. Own it, then come back.`); }
  }),
  sound: () => { toggle('sound'); sounds.done(); },
  voice: () => { toggle('voice'); say('Voice coach on. Get on the floor.'); },
  music: () => toggle('music'),
  why: () => askWhy(),
  alarm: chooseAlarm,
  report: () => showReport(),
  proof: async () => {
    if (!proof) return toast('Still drawing it. Try again in a second.');
    if (await store.giveFile(proof, `Day ${L.streakInfo(state, today).current}. Done. Your turn.`)) toast('Proof is out there. No backing down now.');
  },
  unit: () => { state.settings.unit = state.settings.unit === 'lb' ? 'kg' : 'lb'; persist(); render(); },
  editor: () => openEditor(state, () => { persist(); }),
  rules: () => openOverlay(`${rulesHtml()}<button class="btn primary" data-do="close">Got it</button>`, { dismiss: true }),
  export: async () => { if (await store.exportFile(state)) toast('Backup ready.'); },
  import: () => $('#importFile').click(),
  welcome: () => { closeAll(); askWhy(promptToday); }
};

function toggle(name) {
  state.settings[name] = !state.settings[name];
  configure(state.settings);
  persist();
  render();
}

async function importBackup(file) {
  try {
    const next = store.parseBackup(await file.text());
    const t = L.totals(next);
    confirmSheet({
      title: 'Import this backup?', yes: 'Replace my data',
      text: `It holds ${plural(t.sessions, 'session')}, level ${next.level}, started ${D.format(next.startDate, { month: 'short', day: 'numeric', year: 'numeric' })}. What is on this phone now (${plural(L.totals(state).sessions, 'session')}) is replaced.`,
      onYes: () => {
        state = next;
        configure(state.settings);
        month = D.monthOf(today);
        persist();
        go('home');
        toast('Backup restored.');
      }
    });
  } catch (err) {
    toast(err.message);
  }
}

document.addEventListener('click', e => {
  unlock();
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab) go(b.dataset.tab);
  else if (b.dataset.day) showDay(b.dataset.day);
  else if (b.dataset.gear) {
    const { gear } = b.dataset;
    state.gearOff = state.gearOff.includes(gear) ? state.gearOff.filter(g => g !== gear) : [...state.gearOff, gear];
    persist();
    render();
  } else if (b.dataset.effort) {
    state.days[today].effort = Number(b.dataset.effort);
    persist();
    b.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
  }
  else if (b.dataset.rest) {
    L.swapRest(state, b.dataset.rest, today);
    persist();
    closeAll();
    render();
    toast(`Rest day this week: ${D.dayName(L.restDayOf(state, today))}.`);
  } else if (ACTIONS[b.dataset.do]) ACTIONS[b.dataset.do]();
});

document.addEventListener('submit', e => {
  if (e.target.id !== 'weightForm') return;
  e.preventDefault();
  const { unit } = state.settings;
  const value = Number(e.target.weight.value.trim().replace(',', '.'));
  const kg = L.toKg(value, unit);
  if (!(kg >= 25 && kg <= 400)) return toast(`Enter your weight in ${unit}, like ${unit === 'lb' ? '172.4' : '78.2'}.`);
  L.addWeight(state, kg, today);
  persist();
  render();
  toast('Logged.');
});

document.addEventListener('change', e => {
  if (e.target.id === 'importFile') {
    const [file] = e.target.files;
    e.target.value = '';
    if (file) importBackup(file);
  } else if (e.target.dataset.pose) {
    const pose = PHOTO_POSES[e.target.dataset.pose];
    const done = state.photos.done.filter(p => p !== pose);
    if (e.target.checked) done.push(pose);
    const complete = done.length === PHOTO_POSES.length;
    state.photos = complete ? { last: today, done: [] } : { ...state.photos, done };
    persist();
    if (complete) { render(); toast('Set complete. Next one in three weeks.'); }
  }
});

/* ================= Lifecycle ================= */

/* iOS keeps the app in memory for days, so "opening" it is often just this event. */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    if (player) player.pause();
    return;
  }
  wake(Date.now() - hiddenAt);
});

function wake(awayMs) {
  const newDay = D.today() !== today;
  if (player) {
    if (!newDay || awayMs < 36e5) return;   // still the same workout, even across midnight
    player.close();
    player = null;
  }
  if (newDay) {
    today = D.today();
    month = D.monthOf(today);
    closeAll();
    settleOldSession();
    if (L.awardBadges(state, today).length) persist();
    render();
  }
  if (newDay || awayMs > 15 * 60e3) greet();
}
// Catch midnight while the app stays open.
setInterval(() => { if (!document.hidden && !player && D.today() !== today) wake(0); }, 30000);

function boot() {
  configure(state.settings);
  settleOldSession();
  L.awardBadges(state, today);
  persist();
  render();
  if (firstLaunch) {
    openOverlay(`<p class="label">Morning Drop</p>${mascot('happy')}<h1>I'm Zest.<br>Get on the floor</h1>
      <ul class="rules"><li><b>Follow the blocks.</b> When one hits the line, do the word on it until it is gone.</li>
      <li><b>Never miss twice.</b> One miss is a warning, two kills the streak.</li>
      <li><b>Rough morning?</b> A 60-second plank still counts.</li></ul>
      <button class="btn primary huge" data-do="welcome">I'm in</button>`, { full: true, name: 'welcome' });
  } else {
    greet();
  }

  // Ask the browser not to clear our storage when space runs low.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    // Top up the offline copy in case anything was cleared from it.
    navigator.serviceWorker.ready.then(reg => reg.active.postMessage('refill'));
  }
}
boot();
