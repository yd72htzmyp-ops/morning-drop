/* Screens and wiring. The rules are in logic.js, the workout itself in player.js. */
import { LEVELS, MAX_LEVEL, DAYS_PER_LEVEL, BADGES, PHOTO_POSES } from './config.js';
import * as D from './dates.js';
import * as store from './store.js';
import * as L from './logic.js';
import { mascot } from './mascot.js';
import { sounds, unlock, setEnabled } from './audio.js';
import { Player } from './player.js';
import { openEditor } from './editor.js';
import { $, esc, toast, openOverlay, closeOverlay, closeAll, confirmSheet, confetti } from './ui.js';

let state = store.load();
let today = D.today();
let tab = 'home';
let month = D.monthOf(today);   // month shown in the calendar
let player = null;
let hiddenAt = 0;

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
        <p class="streak"><b id="streak">${current}</b> day streak <span>${rank.xp.toLocaleString('en-US')} XP</span></p>
      </div>
      ${mascot(mood())}
    </header>
    ${todayCard()}
    ${calendarCard()}
    ${nudges()}
    ${levelCard()}`;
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
  return `<section class="card level">
    <p class="label">Workout level</p>
    <div class="row between"><h2>Level ${state.level}</h2><span class="dim">${left === null ? 'Top level' : `${plural(left, 'training day')} to level ${state.level + 1}`}</span></div>
    <div class="pips">${Array.from({ length: DAYS_PER_LEVEL }, (_, i) => `<i class="${i < state.levelDays || left === null ? 'on' : ''}"></i>`).join('')}</div>
    <p>${esc(LEVELS[state.level - 1].summary)}.${nextLevel ? ` <span class="dim">Next: ${esc(nextLevel.summary)}.</span>` : ''}</p>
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
    ${weightCard()}
    ${photoCard()}`;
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

function badgesScreen() {
  const won = Object.keys(state.badges).length;
  return `<header class="page"><p class="label">03 / ${won} of ${BADGES.length}</p><h1>Badges</h1></header>
    <div class="badges">${BADGES.map(b => `<div class="badge ${state.badges[b.id] ? 'won' : ''}">
      <i>${b.icon}</i><b>${b.name}</b><span>${state.badges[b.id] ? D.shortDate(state.badges[b.id]) : b.how}</span></div>`).join('')}</div>`;
}

function settingsScreen() {
  const { sound, unit } = state.settings;
  const row = (action, name, note) => `<button class="list-row" data-do="${action}"><span class="grow"><b>${name}</b><small>${note}</small></span><span aria-hidden="true">›</span></button>`;
  return `<header class="page"><p class="label">04 / Setup</p><h1>Settings</h1></header>
    <div class="list">
      ${row('sound', `Sound: ${sound ? 'on' : 'off'}`, 'Beats and countdown beeps. Turn silent mode off to hear them')}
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
    <li><b>Full</b> means at least 80% of the moves. Less than that, but one abs round, is a minimum.</li>
    <li><b>Minimum</b> is one abs round or a 60-second plank. Half the move XP.</li>
    <li><b>Level up</b> after ${DAYS_PER_LEVEL} days you trained, full or minimum.</li>
    <li><b>Rest</b> is Sunday, or another day that week if you move it before it is used.</li>
    <li><b>No cheating.</b> Past days cannot be marked done. Yesterday can be marked sick until midnight tonight.</li></ul>`;
}

/* ================= Drawing and prompts ================= */

const SCREENS = { home: homeScreen, stats: statsScreen, badges: badgesScreen, settings: settingsScreen };

function render() {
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
  const minutes = Math.round(L.sessionSeconds(L.buildSession(state, 'full', today)) / 60);
  openOverlay(`
    <p class="label">${D.format(today, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
    ${mascot(missed ? 'sad' : 'focus')}
    <h1>Today's<br>not done</h1>
    <p class="${missed ? 'warn' : ''}">${missed || (current ? `${plural(current, 'day')} on the line. Go get number ${current + 1}.` : 'The floor is right there.')}</p>
    <button class="btn primary huge" data-do="${state.session ? 'resume' : 'start'}">${state.session ? 'Pick up where I left' : 'Start'} <small>${state.session ? '' : `about ${minutes} min`}</small></button>
    <button class="btn ghost" data-do="minimum">Rough morning? Do the minimum</button>
    <button class="link" data-do="dodge">Not now</button>`, { full: true, name: 'notdone' });
}

/* Leaving the card is possible, but only after owning it. */
function dodge() {
  const { current } = L.streakInfo(state, today);
  $('[data-name=notdone] .panel').innerHTML = `
    ${mascot('sad')}
    <h1>Later is how it doesn't happen</h1>
    <p>${current ? `Your ${current}-day streak is waiting on you.` : 'Day one keeps moving until you do it.'} A 60-second plank counts.</p>
    <button class="btn primary huge" data-do="plank">Fine. 60-sec plank</button>
    <button class="btn ghost" data-do="start">Do the full thing</button>
    <button class="link" data-do="promise">I'm choosing to put it off. I will do it today</button>`;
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
  player = new Player({
    session: state.session,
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
  const result = L.recordSession(state, session, today);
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
    <p class="dim">${result.lines.map(([name, n]) => `${name} ${n}`).join(' · ')}</p>
    <div class="tiles three">${tile(`x${result.combo}`, 'Best combo')}${tile(time, 'Time')}${tile(result.streak, 'Streak')}</div>
    ${result.badges.map(b => `<div class="won-badge"><i>${b.icon}</i><span><b>${b.name}</b>${b.how}</span></div>`).join('')}
    <button class="btn primary huge" data-do="close">Done</button>
    ${state.level > 1 && !result.levelUp ? '<button class="link" data-do="step-back">Too hard, step back a level</button>' : ''}`, { full: true, name: 'end' });
  confetti(el);
  countUp($('#xpCount', el), result.xp);
  if (result.levelUp) setTimeout(showLevelUp, 1600);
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
  L.recordSession(state, state.session, today);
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
  sound: () => { state.settings.sound = !state.settings.sound; setEnabled(state.settings.sound); persist(); render(); sounds.done(); },
  unit: () => { state.settings.unit = state.settings.unit === 'lb' ? 'kg' : 'lb'; persist(); render(); },
  editor: () => openEditor(state, () => { persist(); }),
  rules: () => openOverlay(`${rulesHtml()}<button class="btn primary" data-do="close">Got it</button>`, { dismiss: true }),
  export: async () => { if (await store.exportFile(state)) toast('Backup ready.'); },
  import: () => $('#importFile').click(),
  welcome: () => { closeAll(); promptToday(); }
};

async function importBackup(file) {
  try {
    const next = store.parseBackup(await file.text());
    const t = L.totals(next);
    confirmSheet({
      title: 'Import this backup?', yes: 'Replace my data',
      text: `It holds ${plural(t.sessions, 'session')}, level ${next.level}, started ${D.format(next.startDate, { month: 'short', day: 'numeric', year: 'numeric' })}. What is on this phone now (${plural(L.totals(state).sessions, 'session')}) is replaced.`,
      onYes: () => {
        state = next;
        setEnabled(state.settings.sound);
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
  if (newDay || awayMs > 15 * 60e3) promptToday();
}
// Catch midnight while the app stays open.
setInterval(() => { if (!document.hidden && !player && D.today() !== today) wake(0); }, 30000);

function boot() {
  setEnabled(state.settings.sound);
  settleOldSession();
  L.awardBadges(state, today);
  persist();
  render();
  if (firstLaunch) {
    openOverlay(`<p class="label">Morning Drop</p>${mascot('happy')}<h1>I'm Zest.<br>Get on the floor</h1>
      <ul class="rules"><li><b>Every morning.</b> Posture, abs, finisher. Follow the falling blocks.</li>
      <li><b>Never miss twice.</b> One miss is a warning, two kills the streak.</li>
      <li><b>Rough morning?</b> A 60-second plank still counts.</li></ul>
      <button class="btn primary huge" data-do="welcome">I'm in</button>`, { full: true, name: 'welcome' });
  } else {
    promptToday();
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
