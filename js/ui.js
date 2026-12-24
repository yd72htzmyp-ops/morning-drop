/* Shared screen helpers: escaping, bottom sheets, toasts, hold buttons, confetti. */
export const $ = (selector, root = document) => root.querySelector(selector);

/* Everything the user can type or import goes through esc() before it becomes HTML. */
export const esc = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 3200);
}

/* Overlays (sheets and full-screen cards) stack inside #overlays.
   A sheet closes by its buttons; tapping outside only works when `dismiss` is on. */
export function openOverlay(html, { full = false, dismiss = false, name = '' } = {}) {
  const el = document.createElement('div');
  el.className = `overlay ${full ? 'full' : 'sheet'}`;
  el.dataset.name = name;
  el.innerHTML = `<div class="panel" role="dialog" aria-modal="true">${html}</div>`;
  if (dismiss) el.addEventListener('click', e => { if (e.target === el) closeOverlay(el); });
  $('#overlays').append(el);
  $('#toast').classList.remove('show');   // never cover a sheet's buttons
  return el;
}
export function closeOverlay(el = $('#overlays').lastElementChild) {
  if (!el || el.classList.contains('closing')) return;
  el.classList.add('closing');
  setTimeout(() => el.remove(), 220);
}
export const closeAll = () => { $('#overlays').innerHTML = ''; };

/* Ask before anything that cannot be undone. */
export function confirmSheet({ title, text, yes, no = 'Cancel', onYes }) {
  const el = openOverlay(`<h2>${esc(title)}</h2><p>${esc(text)}</p>
    <button class="btn primary" data-yes>${esc(yes)}</button><button class="btn ghost" data-no>${esc(no)}</button>`, { name: 'confirm' });
  $('[data-yes]', el).onclick = () => { closeOverlay(el); onYes(); };
  $('[data-no]', el).onclick = () => closeOverlay(el);
}

/* A button that needs a full second of pressing, so a sweaty stray tap does nothing. */
export const HOLD_MS = 1000;
export function holdButton(button, onHold) {
  let timer = null;
  const start = e => {
    if (timer || (e.type === 'keydown' && !['Enter', ' '].includes(e.key))) return;
    button.classList.add('holding');
    timer = setTimeout(() => { stop(); onHold(); }, HOLD_MS);
  };
  const stop = () => {
    clearTimeout(timer);
    timer = null;
    button.classList.remove('holding');
  };
  button.addEventListener('pointerdown', start);
  button.addEventListener('keydown', start);
  for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) button.addEventListener(type, stop);
  button.addEventListener('contextmenu', e => e.preventDefault());
}

export function confetti(root) {
  const box = document.createElement('div');
  box.className = 'confetti';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: 44 }, (_, i) =>
    `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 11) * 0.12}s;animation-duration:${2 + (i % 5) * 0.35}s;${i % 3 ? '' : 'background:#fff'}"></i>`).join('');
  root.append(box);
  setTimeout(() => box.remove(), 5500);
}
