/* Calendar helpers. A day is a local 'YYYY-MM-DD' key, which also sorts as text.
   Dates are built at noon so daylight-saving changes can never shift the day. */
const pad = n => String(n).padStart(2, '0');

export const toKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toKey(new Date());

export function toDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export function addDays(key, n) {
  const d = toDate(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}
export const diffDays = (a, b) => Math.round((toDate(a) - toDate(b)) / 864e5);
export const isSunday = key => toDate(key).getDay() === 0;

/* Weeks run Monday to Sunday. */
export const weekStart = key => addDays(key, -((toDate(key).getDay() + 6) % 7));
export const weekDays = key => Array.from({ length: 7 }, (_, i) => addDays(weekStart(key), i));

/* Months are 'YYYY-MM'. */
export const monthOf = key => key.slice(0, 7);
export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  return toKey(new Date(y, m - 1 + n, 1, 12)).slice(0, 7);
}
export function monthDays(month) {
  const [y, m] = month.split('-').map(Number);
  return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${pad(i + 1)}`);
}
export const isDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && toKey(toDate(s)) === s;

export const format = (key, options) => toDate(key).toLocaleDateString('en-US', options);
export const dayName = key => format(key, { weekday: 'long' });
export const shortDate = key => format(key, { month: 'short', day: 'numeric' });
