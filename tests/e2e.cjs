/* Plays the real app in a phone-sized browser with a fake clock.
   Run: node tests/e2e.cjs [folder for screenshots]   (needs Playwright) */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SHOTS = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', mp3: 'audio/mpeg', webmanifest: 'application/manifest+json' };

const server = http.createServer((req, res) => {
  let file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (file.endsWith('/')) file += 'index.html';
  fs.readFile(file, (err, data) => {
    res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[file.split('.').pop()] || 'text/plain' });
    res.end(data);
  });
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  const errors = [];
  const check = (name, ok = true) => { assert.ok(ok, name); console.log('ok -', name); };

  /* A phone at a given moment, optionally with saved data. */
  async function phone(time, saved, options = {}) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', ...options });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await page.clock.install({ time: new Date(time) });
    // Ten frames a second is plenty for the rules and keeps the long workouts quick to simulate.
    await page.addInitScript(() => { window.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 100); });
    // Listen in on the coach and the synth.
    await page.addInitScript(() => {
      window.speechLog = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) { if (this.buffer.duration > 0.31) speechLog.push(this.buffer.duration); return start.apply(this, args); };
      const get = window.fetch;
      window.fetch = (url, ...rest) => { if (/mp3/.test(url)) (window.fetched ||= []).push(url); return get(url, ...rest); };
      window.oscillators = 0;
      const make = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () { window.oscillators++; return make.call(this); };
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (done, ...rest) { return toBlob.call(this, b => { done(b); setTimeout(() => { window.proofReady = true; }); }, ...rest); };
    });
    if (saved) await page.addInitScript(s => { if (!localStorage.getItem('morningdrop.v1')) localStorage.setItem('morningdrop.v1', s); }, JSON.stringify(saved));
    await page.goto(url);
    // Pretend to have a notch and a home bar (older phones and Safari's own bars leave no insets).
    if (page.viewportSize().height > 800) await page.addStyleTag({ content: ':root{--top:47px!important;--bottom:34px!important}' });
    return page;
  }
  const shot = async (page, name) => { if (SHOTS) { await page.clock.runFor(700); await page.waitForTimeout(450); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
  const data = page => page.evaluate(() => JSON.parse(localStorage.getItem('morningdrop.v1')));
  const act = (page, name) => page.locator(`[data-do="${name}"]`).last().click();
  const hold = async (page, selector, ms) => {
    await page.locator(selector).hover();
    await page.mouse.down();
    await page.clock.runFor(ms);
    await page.mouse.up();
  };
  const title = page => page.locator('.p-title h1').textContent();
  const base = extra => ({ app: 'morning-drop', version: 1, startDate: '2026-06-01', reportSeen: '2026-06-15', days: {}, ...extra });
  const full = { status: 'FULL', xp: 600, seconds: 1300, level: 1, combo: 29, clean: true };
  const run = (from, to, d = full) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [`2026-06-${String(from + i).padStart(2, '0')}`, d]));

  /* ---------- First launch ---------- */
  async function workout() {
    let page, saved;
  page = await phone('2026-06-03T06:30:00');
  await shot(page, '01-welcome');
  await act(page, 'welcome');
  await page.fill('[data-name=why] input', 'To <i>feel</i> strong');
  await shot(page, '01b-why');
  await page.locator('[data-name=why] form button').click();
  await page.clock.runFor(700);
  check('"Today\'s not done" card opens', await page.locator('[data-name=notdone]').isVisible());
  await shot(page, '02-not-done');
  await page.mouse.click(195, 60);
  check('tapping around does not dismiss it', await page.locator('[data-name=notdone]').isVisible());
  await act(page, 'dodge');
  check('"Not now" talks back first', /To <i>feel<\/i> strong/.test(await page.locator('[data-name=notdone] .why').textContent()));
  await shot(page, '03-dodge');

  /* ---------- Guided mode safety ---------- */
  await act(page, 'start');
  await page.waitForFunction(() => speechLog.length > 0);
  check('the coach speaks from real recordings', await page.evaluate(() => fetched.some(f => /move-catcow/.test(f)) && speechLog[0] > 1.5));
  check('starts on 01 / Cat-cow', /01 \/ Cat-cow/.test(await title(page)));
  await page.clock.runFor(8000);
  await shot(page, '04-timed');
  check('timed moves have no early DONE', await page.locator('#pDone').isDisabled());
  await page.locator('#pSkip').click();
  await hold(page, '#pSkip', 600);
  await page.clock.runFor(1500);
  check('a tap or short press on skip does nothing', /Cat-cow/.test(await title(page)));
  await page.locator('#pPause').click();
  const frozen = await page.locator('#pCount').textContent();
  await page.clock.runFor(20000);
  check('pause freezes the timer', frozen === await page.locator('#pCount').textContent());
  await shot(page, '05-pause');
  await page.locator('#pQuit').click();
  check('a tap on stop does nothing', await page.locator('#pPauseCard').isVisible());
  await page.locator('#pResume').click();
  await page.clock.runFor(60000);
  check('timed move finishes by itself', /Child's pose/.test(await title(page)));
  await hold(page, '#pSkip', 1100);
  await page.clock.runFor(1500);
  check('holding skip moves on and breaks the combo', /Thread/.test(await title(page)) && (await data(page)).session.combo === 0);

  /* ---------- Survives closing the app ---------- */
  await page.reload();
  check('unfinished workout is offered again', /Pick up/.test(await page.locator('[data-name=notdone]').textContent()));
  await act(page, 'resume');
  check('resumes at the same move', /Thread/.test(await title(page)));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  check('switching apps pauses the workout', await page.locator('#pPauseCard').isVisible());
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await page.locator('#pResume').click();

  /* ---------- Play it to the end ---------- */
  let locked = false, sawRest = false;
  const seen = new Set();
  for (let i = 0; i < 3000 && await page.locator('#player').isVisible(); i++) {
    const heading = await title(page);
    if (!seen.has(heading)) {
      seen.add(heading);
      if (/Y-T-W/.test(heading)) {
        await page.clock.runFor(6000);
        locked = await page.locator('#pDone').isDisabled();
        await shot(page, '06-reps');
      }
      if (/Dead bug/.test(heading)) { await page.clock.runFor(9500); await shot(page, '07-long-note'); }
      if (/Side plank/.test(heading)) { await page.clock.runFor(4000 + 45000 + 1500); await shot(page, '08-switch'); }
      if (/^Rest/.test(heading)) { sawRest = true; await page.clock.runFor(3000); await shot(page, '09-rest'); }
    }
    const done = page.locator('#pDone:enabled');
    if (await done.count()) await done.click();
    await page.clock.runFor(1500);
  }
  check('DONE stays locked early in a rep move', locked);
  check('there is a rest between rounds', sawRest);
  await page.clock.runFor(1500);
  check('music and boss damage ran during the workout', await page.evaluate(() => window.oscillators > 500 && speechLog.length > 5));
  check('end screen appears', await page.locator('[data-name=end]').isVisible());
  await shot(page, '10-end');
  saved = await data(page);
  check('day saved as FULL with XP and minutes', saved.days['2026-06-03'].status === 'FULL' && saved.days['2026-06-03'].xp > 400 && saved.days['2026-06-03'].seconds > 600);
  console.log('   session length with DONE tapped as soon as it unlocks:', Math.round(saved.days['2026-06-03'].seconds / 60), 'min');
  check('the boss took damage and quests were scored', saved.days['2026-06-03'].damage >= 80 && !saved.days['2026-06-03'].quests.includes('nododge'));
  await page.locator('[data-effort="2"]').click();
  check('effort is saved', (await data(page)).days['2026-06-03'].effort === 2);
  await page.evaluate(() => { navigator.canShare = undefined; });
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.proofReady)); i++) await page.waitForTimeout(50);
  const [proof] = await Promise.all([page.waitForEvent('download'), act(page, 'proof')]);
  if (SHOTS) await proof.saveAs(path.join(SHOTS, 'proof.png'));
  check('proof picture is made', proof.suggestedFilename() === 'morning-drop.png');
  await page.locator('[data-name=end] .panel').evaluate(el => el.scrollTo(0, 9999)); await shot(page, '10b-end-bottom');
  await act(page, 'close');
  await shot(page, '11-home-done');
  await page.locator('#screen').evaluate(el => el.scrollTo(0, 820)); await shot(page, '11b-boss');
  await page.reload();
  check('history survives a reload', (await data(page)).days['2026-06-03'].status === 'FULL' && !await page.locator('[data-name=notdone]').count());
  await page.context().close();

  }

  /* ---------- A lived-in month: statuses, warning, swipe, stats ---------- */
  async function month() {
    let page, saved;
  const lived = base({
    startDate: '2026-05-04', level: 2, levelDays: 9, maxLevel: 2,
    days: { ...run(1, 6), ...run(8, 9, { ...full, status: 'MINIMUM', xp: 25 }), '2026-06-10': { status: 'SICK' }, ...run(11, 13), ...run(15, 17) },
    weights: [['05-04', 82.4], ['05-11', 82], ['05-18', 81.7], ['05-25', 81.9], ['06-01', 81], ['06-08', 80.4], ['06-15', 80.1]].map(([d, kg]) => ({ date: '2026-' + d, kg })),
    photos: { last: '2026-05-10', done: [] }
  });
  page = await phone('2026-06-19T06:30:00', lived);
  check('missed day warns that today is a must', /Today is a must/.test(await page.locator('[data-name=notdone]').textContent()));
  await shot(page, '12-missed');
  await act(page, 'dodge'); await act(page, 'promise'); await page.clock.runFor(4000);
  await shot(page, '13-home');
  check('missed day is outlined', await page.locator('[data-day="2026-06-18"].missed').count() === 1);
  await page.locator('[data-day="2026-06-17"]').click();
  check('days can be read, not edited', (await data(page)).days['2026-06-18'] === undefined);

  const swipe = async dx => {
    const box = await page.locator('#calGrid').boundingBox();
    const y = box.y + 120, x = box.x + box.width / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 5; i++) await page.mouse.move(x + dx * i / 5, y);
    await page.mouse.up(); await page.clock.runFor(400);
  };
  await swipe(120);
  check('swipe right shows May', /May/.test(await page.locator('#calendar h2').textContent()));
  await swipe(-120);
  check('swipe left returns to June', /June/.test(await page.locator('#calendar h2').textContent()));

  await page.locator('[data-tab=stats]').click();
  await shot(page, '14-stats');
  await page.fill('#weightForm input', '175,5');
  await page.locator('#weightForm button').click();
  saved = await data(page);
  check('weigh-in corrects this week instead of adding a second', saved.weights.length === 7 && Math.abs(saved.weights[6].kg - 79.6) < 0.1);
  for (const pose of await page.locator('[data-pose]').all()) await pose.click();
  check('photo set is logged', (await data(page)).photos.last === '2026-06-19');
  await page.locator('#screen').evaluate(el => el.scrollTo(0, 380)); await shot(page, '14b-stats');
  await page.locator('[data-tab=badges]').click(); await shot(page, '15-badges');
  await page.locator('[data-gear=shades]').click();
  check('gear can be taken off', (await data(page)).gearOff.includes('shades'));
  await page.locator('[data-tab=settings]').click(); await shot(page, '16-settings');

  /* Editor, export, import */
  await act(page, 'editor'); await shot(page, '17-editor');
  await page.locator('[data-edit="posture.6"]').click();
  await page.fill('form [name=name]', '<b>Bird</b>'); await page.fill('form [name=reps]', '12'); await page.fill('form [name=beats]', 'reach 1, hold 2');
  await shot(page, '18-move');
  await page.locator('text=Save move').click(); await page.clock.runFor(400);
  saved = await data(page);
  check('routine edit is saved and shown as plain text', saved.routine.posture[6].reps === 12 && JSON.stringify(saved.routine.posture[6].beats) === '[["REACH",1],["HOLD",2]]' && /<b>Bird<\/b>/.test(await page.locator('[data-name=editor]').textContent()));
  await page.locator('[data-close]').click(); await page.clock.runFor(400);

  await page.evaluate(() => { navigator.canShare = undefined; });
  const [download] = await Promise.all([page.waitForEvent('download'), act(page, 'export')]);
  const backup = { name: 'backup.json', mimeType: 'application/json', buffer: fs.readFileSync(await download.path()) };
  await page.context().close();

  page = await phone('2026-06-20T06:30:00');
  await act(page, 'welcome'); await page.locator('[data-later]').click(); await page.clock.runFor(700);
  await act(page, 'dodge'); await act(page, 'promise'); await page.clock.runFor(400);
  await page.locator('[data-tab=settings]').click();
  await page.setInputFiles('#importFile', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await page.waitForFunction(() => /not a Morning Drop/.test(document.querySelector('#toast').textContent));
  check('a wrong file is refused');
  await page.setInputFiles('#importFile', backup);
  await page.locator('[data-name=confirm] [data-yes]').click();
  const restored = await data(page);
  check('import restores everything', JSON.stringify(restored.days) === JSON.stringify(saved.days) && restored.weights.length === 7 && restored.level === 2);
  await page.context().close();

  }

  /* ---------- Sick yesterday, rest swap, minimum, level up ---------- */
  async function days() {
    let page, saved;
  page = await phone('2026-06-19T06:30:00', base({ days: { ...run(1, 6), ...run(8, 13), ...run(15, 17) } }));
  await act(page, 'dodge'); await act(page, 'promise'); await page.clock.runFor(400);
  await act(page, 'sick-yesterday'); await page.locator('[data-name=confirm] [data-yes]').click();
  check('yesterday can be marked sick', (await data(page)).days['2026-06-18'].status === 'SICK');
  await page.clock.runFor(400);
  await act(page, 'swap'); await shot(page, '19-swap'); await page.locator('[data-rest="2026-06-19"]').click();
  await page.clock.runFor(400);
  check('rest day moved to today', await page.locator('[data-day="2026-06-19"].rest').count() === 1);
  await shot(page, '20-rest-day');
  await page.context().close();

  // Straight to the abs, from the card and from inside the posture part.
  page = await phone('2026-06-16T06:30:00', base({}));
  await shot(page, '40-choices');
  await act(page, 'abs');
  check('abs only starts with the first ab move', /01 \/ Weighted crunch/.test(await title(page)));
  check('no posture button in the abs', await page.locator('#pAbs').count() === 0);
  // The get-ready count lasts as long as the coach's introduction.
  for (let i = 0; i < 60 && await page.locator('#pDo').textContent() !== 'UP'; i++) await page.clock.runFor(200);
  check('the current block is spelled out', await page.locator('#pDo').textContent() === 'UP');
  await page.clock.runFor(1100);
  check('and follows the block', await page.locator('#pDo').textContent() === 'DOWN');
  await shot(page, '41-crunch');
  await page.context().close();

  page = await phone('2026-06-16T06:30:00', base({}));
  await act(page, 'start');
  await page.clock.runFor(6000);
  await page.locator('#pAbs').click(); await page.clock.runFor(300);
  check('a tap on "straight to abs" does nothing', /Cat-cow/.test(await title(page)));
  await hold(page, '#pAbs', 1100);
  check('holding it jumps to the abs', /Weighted crunch/.test(await title(page)) && (await data(page)).session.mode === 'abs');
  await page.context().close();

  page = await phone('2026-06-16T06:30:00', base({ days: { ...run(1, 6), ...run(8, 13), ...run(15, 15) }, level: 3, maxLevel: 3, levelDays: 13 }));
  await act(page, 'minimum'); await page.clock.runFor(300); await shot(page, '21-minimum'); await act(page, 'plank');
  await page.clock.runFor(74000);
  check('60-sec plank is a MINIMUM check-in', (await data(page)).days['2026-06-16'].status === 'MINIMUM');
  await page.clock.runFor(1500);
  check('14th training day shows LEVEL UP', await page.locator('[data-name=levelup]').isVisible() && (await data(page)).level === 4);
  await shot(page, '22-level-up');
  await act(page, 'close'); await page.clock.runFor(300); await act(page, 'close'); await page.clock.runFor(300);
  await act(page, 'step-back'); await page.locator('[data-name=confirm] [data-yes]').click();
  check('step back a level', (await data(page)).level === 3);
  // Same app left open in the background until the next morning.
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.fastForward('24:00:00');
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  check('next morning it asks again without a restart', await page.locator('[data-name=notdone]').isVisible());
  await page.context().close();

  // Everything unlocked, new week: the report comes first.
  page = await phone('2026-06-16T06:30:00', base({ reportSeen: null, why: 'For me', days: { ...run(1, 6, { ...full, xp: 9000 }), ...run(8, 10), ...run(12, 13), ...run(15, 15) } }));
  check('weekly report shows once', await page.locator('[data-name=report] .grade').textContent() === 'A');
  await shot(page, '30-report');
  await page.locator('[data-next]').click(); await page.clock.runFor(700);
  await shot(page, '31-not-done-geared');
  await page.reload();
  check('and then stays away', await page.locator('[data-name=notdone]').isVisible());
  await page.context().close();

  page = await phone('2026-12-24T06:30:00', base({ startDate: '2026-12-23' }));
  await page.reload();
  const dayOne = await data(page);
  check('day one shows as a full day after a reload', dayOne.days['2026-12-23'].status === 'FULL' && await page.locator('[data-day="2026-12-23"].full').count() === 1);
  await page.context().close();

  page = await phone('2026-06-16T06:30:00', base({ days: { ...run(1, 6), ...run(8, 13), ...run(15, 15) } }));
  await act(page, 'dodge'); await act(page, 'promise'); await page.clock.runFor(400);
  await act(page, 'sick'); await page.locator('[data-name=confirm] [data-yes]').click(); await page.clock.runFor(4000);
  await shot(page, '23-sick');
  check('sick today', (await data(page)).days['2026-06-16'].status === 'SICK');
  await page.context().close();

  }

  /* ---------- Nothing is cut off, also on a small phone and inside Safari's bars ---------- */
  async function sizes([w, h]) {
    let page;
    page = await phone('2026-06-16T06:30:00', base({ level: 3 }), { viewport: { width: w, height: h } });
    const inside = selector => page.locator(selector).last().evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });
    check(`${w}x${h}: start button visible`, await inside('[data-name=notdone] [data-do=start]'));
    await act(page, 'start');
    await page.clock.runFor(1000);
    for (let i = 0; await page.locator('#player').isVisible(); i++) {
      const bad = await page.evaluate(() => {
        const lane = document.querySelector('#pLane'), foot = document.querySelector('.p-foot').getBoundingClientRect();
        return [document.documentElement.scrollWidth > innerWidth && 'sideways scroll',
          !lane.closest('.resting') && document.querySelector('#pMascot svg').getBoundingClientRect().right > lane.getBoundingClientRect().left && 'mascot behind the lane', foot.bottom > innerHeight + 1 && 'buttons cut off',
          !lane.closest('.resting') && lane.clientHeight < 120 && `lane only ${lane.clientHeight}px`].filter(Boolean).join();
      });
      assert.equal(bad, '', `${w}x${h} ${await title(page)}`);
      if (i === 5 && h < 844) await shot(page, `24-small-${w}x${h}`);
      await hold(page, '#pSkip', 1100);
      await page.clock.runFor(1300);
    }
    check(`${w}x${h}: every move fits`);
    check(`${w}x${h}: skipping everything does not count`, await page.locator('[data-name=nocount]').isVisible() && !(await data(page)).days['2026-06-16']);
    await page.context().close();
  }

  /* ---------- Offline ---------- */
  async function offline() {
    let page, saved;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  page = await context.newPage();
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const stored = () => page.evaluate(async () => (await (await caches.open('morningdrop-voice1')).keys()).length === Object.values(VOICE_CLIPS).flat().length);
  for (let i = 0; i < 100 && !await stored(); i++) await page.waitForTimeout(100);
  check('all recordings are saved for offline use', await stored());
  await context.setOffline(true);
  server.close(); server.closeAllConnections();
  await page.goto(url);
  check('the coach works offline', await page.evaluate(async () => (await fetch('voice/halfway-1.mp3')).ok));
  check('app opens offline', await page.locator('.tabs').isVisible() && await page.evaluate(() => document.fonts.load('20px Anton').then(f => f.length > 0)));

  }

  await Promise.all([workout(), month(), days(), ...[[390, 844], [390, 664], [375, 667], [320, 568]].map(sizes)]);
  await offline();  // last: it shuts the server down
  assert.deepEqual(errors, []);
  check('no script errors');
  await browser.close();
})().catch(err => { console.error('FAILED:', err.message); process.exit(1); });
