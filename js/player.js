/* Guided workout: one move per screen, with blocks falling toward a hit line.
 *
 * Everything runs off one clock, `now` (seconds in the current step). It starts
 * below zero for the get-ready count, stops while paused, and drives the
 * countdown, the falling blocks and the sounds, so they can never drift apart.
 */
import { PARTS } from './config.js';
import { completeMove, skipMove, targetText, classify } from './logic.js';
import { mascot } from './mascot.js';
import { sounds } from './audio.js';
import { $, esc, holdButton } from './ui.js';

const LIME = '#d4ff3a', WHITE = '#ffffff';
const READY = 4;           // get-ready seconds before every move
const SWITCH_GAP = 4;      // seconds to change sides
const SET_GAP = 8;         // seconds to breathe between holds
const FLASH = 1.2;         // "done" moment between moves
const DONE_AFTER = 0.5;    // DONE unlocks after this share of the reps
const FALL_SECONDS = 3.2;  // time a block takes from the top to the hit line
const pad = n => String(n).padStart(2, '0');

/* Work out when every block lands. Notes: {t, len, lane, label, big}. */
export function buildTimeline(move) {
  const notes = [], segments = [];
  if (move.kind === 'reps') {
    const labels = move.variants || (move.sides || move.total ? ['L', 'R'] : ['']);
    const count = move.reps * (move.sides ? 2 : move.variants ? move.variants.length : 1);
    const period = move.beat + (move.slow || 0);
    for (let i = 0; i < count; i++) {
      // Y-T-W runs all Ys, then Ts, then Ws; left and right take turns.
      const k = move.variants ? Math.floor(i / move.reps) : i % labels.length;
      const lane = labels.length === 1 ? 1 : labels.length === 2 ? k * 2 : k % 3;
      notes.push({ t: i * period + move.beat, len: move.slow || 0, lane, label: labels[k] });
    }
    return { notes, segments, count, end: count * period };
  }
  let t = 0;
  const sides = move.sides ? ['Left side', 'Right side'] : [''];
  const sets = move.sets || 1;
  for (let s = 0; s < sets; s++) {
    sides.forEach((side, d) => {
      if (t) t += d ? SWITCH_GAP : SET_GAP;
      const label = [sets > 1 ? `Hold ${s + 1} of ${sets}` : '', side].filter(Boolean).join(' · ');
      segments.push({ start: t, end: t + move.seconds, min: move.min || 0, label, before: d ? 'Switch sides' : s ? 'Breathe' : 'Get ready' });
      for (let i = 1; i <= move.seconds; i++) {
        const big = i > move.seconds - 3;
        notes.push({ t: t + i, len: 0, lane: big ? 1 : [0, 1, 2, 1][i % 4], label: '', big });
      }
      t += move.seconds;
    });
  }
  return { notes, segments, count: 0, end: t };
}

export class Player {
  /* onSave(session) after every step, onEnd(session) when finished, onLeave() when parked. */
  constructor({ session, root, onSave, onEnd, onLeave }) {
    Object.assign(this, { session, root, onSave, onEnd, onLeave });
    this.moveCount = session.steps.filter(s => s.type === 'move').length;
    this.paused = false;
    this.over = false;
    this.frame = this.frame.bind(this);
    root.hidden = false;
    this.showStep();
    this.keepAwake();
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  get step() { return this.session.steps[this.session.index]; }

  /* ---------- Building a step ---------- */

  showStep() {
    const { session, step } = this;
    const isRest = step.type === 'rest';
    this.flash = null;
    this.line = isRest
      ? { notes: [], segments: [{ start: 0, end: step.seconds, min: 0, label: '', before: '' }], count: 0, end: step.seconds }
      : buildTimeline(step.move);
    this.now = isRest ? 0 : -READY;
    this.hits = 0;

    const round = step.rounds ? ` · Round ${step.round}/${step.rounds}` : '';
    const next = session.steps[session.index + 1];
    const mood = isRest ? 'sleepy' : session.level >= 4 || step.part === 'finisher' ? 'sweaty' : step.part === 'posture' ? 'happy' : 'focus';
    const partNumber = pad(Object.keys(PARTS).indexOf(step.part) + 1);
    this.root.innerHTML = `
      <div class="topbar"><i id="pBar" style="width:${(this.movesPassed() / this.moveCount) * 100}%"></i></div>
      <header class="p-head">
        <button class="icon-btn" id="pPause" aria-label="Pause"><svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg></button>
        <span class="label">${isRest ? `Rest${round}` : `${partNumber} / ${PARTS[step.part]}${round}`}</span>
        <span class="combo ${session.combo > 1 ? 'on' : ''}" id="pCombo"><b>${session.combo}</b> combo</span>
      </header>
      <div class="p-title">
        <h1>${isRest ? 'Rest' : `<em>${pad(step.number)} /</em> ${esc(step.move.name)}`}</h1>
        <p class="target">${isRest ? `${step.seconds} sec` : esc(targetText(step.move))}</p>
        <p class="cue">${isRest ? `Next: ${esc(next.move.name)}, ${esc(targetText(next.move))}` : esc(step.move.cue)}</p>
      </div>
      <div class="stage ${isRest ? 'resting' : ''}">
        <div class="stage-left">
          <div class="count" id="pCount" aria-live="off"></div>
          <div class="count-label" id="pNote"></div>
          <div id="pMascot">${mascot(mood)}</div>
        </div>
        <canvas id="pLane" aria-hidden="true"></canvas>
      </div>
      <footer class="p-foot">
        ${isRest ? '' : '<button class="btn primary huge" id="pDone" disabled><i></i><span></span></button>'}
        <button class="btn hold" id="pSkip"><i></i><span>${isRest ? 'Hold to end rest' : 'Hold to skip'}</span></button>
      </footer>
      <div class="pause" id="pPauseCard" hidden>
        ${mascot('sleepy')}<h1>Paused</h1><p>Your spot is saved. The floor is waiting.</p>
        <button class="btn primary huge" id="pResume">Keep going</button>
        <button class="btn hold" id="pQuit"><i></i><span>Hold to stop here</span></button>
        <p class="small" id="pQuitNote"></p>
      </div>`;
    this.els = Object.fromEntries(['Count', 'Note', 'Lane', 'Done', 'Mascot', 'Combo'].map(n => [n, $('#p' + n, this.root)]));
    this.sizeCanvas();
    $('#pPause', this.root).onclick = () => this.pause();
    $('#pResume', this.root).onclick = () => this.resume();
    if (this.els.Done) this.els.Done.onclick = () => this.tapDone();
    // A press that began on the previous screen must not skip this one.
    const { index } = session;
    holdButton($('#pSkip', this.root), () => { if (session.index === index) this.skip(); });
    holdButton($('#pQuit', this.root), () => this.quit());
    this.onSave(session);
  }

  movesPassed() {
    return this.session.steps.slice(0, this.session.index).filter(s => s.type === 'move').length;
  }

  sizeCanvas() {
    const canvas = this.els.Lane;
    const scale = Math.min(3, window.devicePixelRatio || 1);
    this.w = canvas.clientWidth;
    this.h = canvas.clientHeight;
    canvas.width = this.w * scale;
    canvas.height = this.h * scale;
    this.g = canvas.getContext('2d');
    this.g.scale(scale, scale);
  }

  /* ---------- The clock ---------- */

  frame(time) {
    if (this.over) return;
    // A long gap means the phone was busy or asleep; never let it eat the timer.
    const dt = Math.min(1, Math.max(0, (time - this.last) / 1000));
    this.last = time;
    if (!this.paused) {
      this.session.activeMs += dt * 1000;
      if (this.flash !== null) {
        this.flash -= dt;
        if (this.flash <= 0) this.advance();
      } else {
        this.tick(dt);
      }
      if (!this.over && this.step.type === 'move') this.draw();
    }
    requestAnimationFrame(this.frame);
  }

  tick(dt) {
    const before = this.now;
    this.now += dt;
    const crossed = t => before < t && this.now >= t;
    const { notes, segments, end } = this.line;
    const isRest = this.step.type === 'rest';

    if (!isRest) {
      if ([-3, -2, -1].some(crossed)) sounds.count();
      if (crossed(0)) sounds.go();
    }
    for (const seg of segments) {
      if ([seg.end - 3, seg.end - 2, seg.end - 1].some(crossed)) sounds.count();
      if (seg.start > 0 && crossed(seg.start)) sounds.go();
      if (seg.end < end && crossed(seg.end)) sounds.done();
    }
    for (const n of notes) if (crossed(n.t) && !n.big) sounds.beat();
    this.hits = notes.filter(n => n.t + n.len <= this.now).length;

    // Timed steps end by themselves; rep moves wait for the DONE tap.
    if (segments.length && this.now >= end) {
      if (isRest) this.advance(); else this.complete();
    } else {
      this.updateText();
    }
  }

  updateText() {
    const { Count, Note, Done } = this.els;
    const { segments, notes, count, end } = this.line;
    const { now, step } = this;
    const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    const button = (text, enabled, fill) => {
      if (!Done) return;
      set($('span', Done), text);
      Done.disabled = !enabled;
      $('i', Done).style.transform = `scaleX(${Math.min(1, Math.max(0, fill))})`;
    };

    if (now < 0) {
      set(Count, String(Math.ceil(-now)));
      set(Note, 'Get ready');
      return button('Get ready', false, 0);
    }
    if (segments.length) {
      const seg = segments.find(s => now < s.end);
      if (now < seg.start) {
        set(Count, String(Math.ceil(seg.start - now)));
        set(Note, seg.before);
        return button(seg.before, false, 0);
      }
      const left = Math.ceil(seg.end - now);
      Count.classList.toggle('last', left <= 3);
      set(Count, left > 99 ? `${Math.floor(left / 60)}:${pad(left % 60)}` : String(left));
      set(Note, step.type === 'rest' ? 'Breathe' : seg.label || 'Seconds');
      const canEnd = seg.min > 0 && now - seg.start >= seg.min;
      return button(canEnd ? 'Done' : step.move?.hold ? 'Hold it' : 'Keep going', canEnd, (now - seg.start) / (seg.end - seg.start));
    }
    const slow = notes.find(n => n.len && now >= n.t && now < n.t + n.len);
    set(Count, String(this.hits));
    set(Note, slow ? `${step.move.slowWord} ${Math.ceil(slow.t + slow.len - now)}` : now >= end ? 'Tap done' : `of ${count}`);
    const share = now / end;
    button(share >= DONE_AFTER ? 'Done' : 'Keep the beat', share >= DONE_AFTER, share);
    Done.classList.toggle('pulse', now >= end);
  }

  /* ---------- Falling blocks ---------- */

  draw() {
    const { g, w, h, now } = this;
    const hitY = h - 34, speed = (hitY + 20) / FALL_SECONDS, laneW = w / 3;
    g.clearRect(0, 0, w, h);

    g.fillStyle = 'rgba(255,255,255,.05)';
    for (let i = 0; i < 3; i++) g.fillRect(i * laneW + 3, 0, laneW - 6, h);

    let glow = 0;
    for (const n of this.line.notes) {
      const y = hitY - (n.t - now) * speed;         // where the block's lower edge is
      const held = n.len && now >= n.t && now < n.t + n.len;
      if (now >= n.t) glow = Math.max(glow, held ? 1 : 1 - (now - n.t) / 0.25);
      if (y < -10 || now >= n.t + n.len) continue;
      const tall = Math.max(n.big ? 26 : 20, n.len * speed - 8);
      const top = y - tall, bottom = Math.min(y, hitY);
      if (bottom <= 0) continue;
      const wide = n.big || n.lane === 1 && this.line.count > 0 && !n.label;
      const x = wide ? 6 : n.lane * laneW + 6, width = wide ? w - 12 : laneW - 12;
      g.fillStyle = n.big ? WHITE : LIME;
      g.globalAlpha = n.len && !held ? 0.8 : 1;
      g.beginPath();
      if (g.roundRect) g.roundRect(x, top, width, bottom - top, 6); else g.rect(x, top, width, bottom - top);
      g.fill();
      g.globalAlpha = 1;
      if (n.label && bottom - top > 16) {
        g.fillStyle = '#0d0d0d';
        g.font = '16px Anton, sans-serif';
        g.textAlign = 'center';
        g.fillText(n.label, x + width / 2, bottom - 4);
      }
    }
    // Hit line, flaring on every beat.
    g.fillStyle = WHITE;
    g.shadowColor = LIME;
    g.shadowBlur = 6 + glow * 22;
    g.fillRect(0, hitY, w, 4 + glow * 3);
    g.shadowBlur = 0;
    if (glow > 0) {
      g.fillStyle = `rgba(212,255,58,${glow * 0.28})`;
      g.fillRect(0, hitY + 6, w, h - hitY - 6);
    }
  }

  /* ---------- Finishing a step ---------- */

  tapDone() {
    if (this.flash !== null || this.paused || this.els.Done.disabled) return;
    const { segments, end } = this.line;
    const seg = segments.find(s => this.now < s.end);
    if (seg && seg.end < end) {          // ended one hold early, more to come
      this.now = seg.end;
      sounds.done();
    } else {
      this.complete();
    }
  }

  complete() {
    const xp = completeMove(this.session);
    const { combo } = this.session;
    sounds.done();
    this.els.Mascot.innerHTML = mascot('party');
    this.els.Combo.innerHTML = `<b>${combo}</b> combo`;
    this.els.Combo.classList.toggle('on', combo > 1);
    this.showFlash(combo > 1 ? `x${combo}` : 'Yes!', `+${xp} XP`);
  }

  skip() {
    if (this.flash !== null || this.paused) return;
    if (this.step.type === 'rest') return this.advance();
    skipMove(this.session);
    sounds.skip();
    this.els.Mascot.innerHTML = mascot('sad');
    this.els.Combo.innerHTML = '<b>0</b> combo';
    this.els.Combo.classList.remove('on');
    this.showFlash('Skip', 'Combo lost');
  }

  showFlash(big, small) {
    this.flash = FLASH;
    this.line = { ...this.line, notes: [] };
    this.root.querySelectorAll('.p-foot button').forEach(b => { b.disabled = true; });
    this.els.Count.textContent = big;
    this.els.Count.className = 'count pop';
    this.els.Note.textContent = small;
  }

  advance() {
    if (this.session.index + 1 >= this.session.steps.length) return this.end();
    this.session.index++;
    this.showStep();
  }

  /* ---------- Pause, stop, leave ---------- */

  pause() {
    if (this.paused || this.over) return;
    // A move that is already counted must not be offered again after a resume.
    if (this.flash !== null) this.advance();
    if (this.over) return;
    this.paused = true;
    const worth = classify(this.session);
    $('#pQuitNote', this.root).textContent = worth
      ? `Stopping now saves today as ${worth}.`
      : 'Not enough yet to count as a check-in. You can pick it up again today.';
    $('#pPauseCard', this.root).hidden = false;
    this.onSave(this.session);
  }

  resume() {
    this.paused = false;
    this.last = performance.now();
    $('#pPauseCard', this.root).hidden = true;
    this.keepAwake();
  }

  quit() {
    if (classify(this.session)) return this.end();
    this.close();
    this.onLeave();
  }

  end() {
    this.close();
    this.onEnd(this.session);
  }

  close() {
    this.over = true;
    this.root.hidden = true;
    this.root.innerHTML = '';
    if (this.lock) this.lock.release().catch(() => {});
    this.lock = null;
  }

  /* Stop the screen from dimming mid-plank, where the phone supports it. */
  async keepAwake() {
    try {
      if (navigator.wakeLock && (!this.lock || this.lock.released)) {
        const lock = await navigator.wakeLock.request('screen');
        if (this.over) lock.release(); else this.lock = lock;
      }
    } catch (err) { /* refused, e.g. in low power mode: the workout still runs */ }
  }
}
