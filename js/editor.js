/* Settings > Edit routine: a list of moves, and a form for one move. */
import { DEFAULT_ROUTINE, PARTS } from './config.js';
import { targetText } from './logic.js';
import { cleanMove } from './store.js';
import { $, esc, openOverlay, closeOverlay, confirmSheet, toast } from './ui.js';

export function openEditor(state, onChange) {
  const el = openOverlay('', { full: true, name: 'editor' });
  const panel = $('.panel', el);

  const draw = () => {
    const top = panel.scrollTop;
    panel.innerHTML = `
      <div class="row between"><h2>Edit routine</h2><button class="chip" data-close>Close</button></div>
      <p class="dim">These are the level 1 numbers. Levels add their extra reps, seconds and rounds on top.</p>
      ${Object.entries(PARTS).map(([part, name]) => `
        <h3 class="label">${name}</h3>
        <div class="list">${state.routine[part].map((m, i) => `
          <div class="list-row">
            <button class="grow" data-edit="${part}.${i}"><b>${esc(m.name)}</b><small>${esc(targetText(m))}</small></button>
            <button class="mini" data-move="${part}.${i}" aria-label="Move ${esc(m.name)} up" ${i ? '' : 'disabled'}>↑</button>
          </div>`).join('')}
        </div>
        <button class="btn ghost" data-add="${part}">+ Add to ${name}</button>`).join('')}
      <button class="btn ghost danger" data-reset>Back to the original routine</button>`;
    panel.scrollTop = top;
  };

  panel.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const [part, i] = (b.dataset.edit || b.dataset.move || '').split('.');
    if ('close' in b.dataset) closeOverlay(el);
    else if (b.dataset.edit) openForm(state, part, Number(i), changed);
    else if (b.dataset.add) openForm(state, b.dataset.add, -1, changed);
    else if (b.dataset.move) {
      const list = state.routine[part];
      list.splice(i - 1, 0, list.splice(i, 1)[0]);
      changed();
    } else if ('reset' in b.dataset) {
      confirmSheet({
        title: 'Reset the routine?', text: 'Every change you made to the moves is lost. Your history stays.', yes: 'Reset routine',
        onYes: () => { state.routine = JSON.parse(JSON.stringify(DEFAULT_ROUTINE)); changed(); }
      });
    }
  };
  const changed = () => { onChange(); draw(); };
  draw();
}

function openForm(state, part, index, changed) {
  const list = state.routine[part];
  const m = index >= 0 ? list[index] : cleanMove({ name: 'New move', kind: 'reps', reps: 10 });
  const number = (name, label, value, attrs) => `<label>${label}<input name="${name}" type="number" inputmode="decimal" value="${value}" ${attrs} required></label>`;
  const check = (name, label, on) => `<label class="check"><input name="${name}" type="checkbox" ${on ? 'checked' : ''}><span>${label}</span></label>`;

  const el = openOverlay(`
    <h2>${index >= 0 ? 'Edit move' : 'Add a move'}</h2>
    <form>
      <label>Name<input name="name" maxlength="40" value="${esc(m.name)}" required></label>
      <label>Type<select name="kind"><option value="reps" ${m.kind === 'reps' ? 'selected' : ''}>Reps</option><option value="time" ${m.kind === 'time' ? 'selected' : ''}>Timed</option></select></label>
      <div data-kind="reps" class="grid2">
        ${number('reps', 'Reps', m.reps ?? 10, 'min="1" max="200" step="1"')}
      </div>
      <div data-kind="time" class="grid2">
        ${number('seconds', 'Seconds', m.seconds ?? 30, 'min="5" max="1800" step="1"')}
        ${number('min', 'Can stop from (0 = no)', m.min ?? 0, 'min="0" max="1800" step="1"')}
        ${number('sets', 'Holds', m.sets ?? 1, 'min="1" max="20" step="1"')}
        ${check('hold', 'Levels add seconds', m.hold)}
      </div>
      ${check('sides', 'Per side (left and right)', m.sides)}
      <label>Falling blocks: word and seconds<input name="beats" maxlength="90" autocapitalize="characters" value="${esc(m.beats.map(b => b.join(' ')).join(', '))}" placeholder="UP 1, LOWER 3" required></label>
      <label>Form cue<input name="cue" maxlength="120" value="${esc(m.cue)}"></label>
      <button class="btn primary">Save move</button>
      <button class="btn ghost" type="button" data-cancel>Cancel</button>
      ${index >= 0 ? '<button class="btn ghost danger" type="button" data-delete>Delete move</button>' : ''}
    </form>`, { name: 'move' });

  const form = $('form', el);
  const showKind = () => form.querySelectorAll('[data-kind]').forEach(group => {
    const on = group.dataset.kind === form.kind.value;
    group.hidden = !on;
    group.querySelectorAll('input').forEach(input => { input.disabled = !on; });
  });
  form.kind.onchange = showKind;
  showKind();

  form.onsubmit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const beats = f.beats.split(',').map(part => part.trim().match(/^(.+?)\s+(\d+(?:\.\d+)?)$/)).map(hit => hit && [hit[1], Number(hit[2])]);
    if (beats.includes(null)) return toast('Write the blocks like this: UP 1, LOWER 3');
    const next = cleanMove({ ...m, ...f, beats, id: index >= 0 ? m.id : '', sides: 'sides' in f, hold: 'hold' in f });
    if (index >= 0) list[index] = next; else list.push(next);
    closeOverlay(el);
    changed();
  };
  $('[data-cancel]', el).onclick = () => closeOverlay(el);
  if (index >= 0) $('[data-delete]', el).onclick = () => {
    if (list.length === 1) return toast('Keep at least one move in each part.');
    confirmSheet({ title: `Delete ${m.name}?`, text: 'It disappears from future workouts.', yes: 'Delete', onYes: () => { list.splice(index, 1); closeOverlay(el); changed(); } });
  };
}
