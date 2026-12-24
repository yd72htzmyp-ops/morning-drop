/* A file missing from the service worker's list would break the app offline. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
test('service worker lists exactly the files the app uses', () => {
  const listed = [...fs.readFileSync(new URL('sw.js', root), 'utf8').match(/FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  const real = ['js', 'css', 'icons', 'fonts'].flatMap(dir => fs.readdirSync(new URL(dir, root)).filter(f => !f.endsWith('.txt')).map(f => `${dir}/${f}`));
  assert.deepEqual(listed.filter(f => f.includes('/') && f !== './').sort(), real.sort());
});
