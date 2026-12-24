/* A file missing from the service worker's list would break the app offline. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
test('service worker lists exactly the files the app uses', () => {
  const listed = [...fs.readFileSync(new URL('sw.js', root), 'utf8').match(/FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  const real = ['js', 'css', 'icons', 'fonts'].flatMap(dir => fs.readdirSync(new URL(dir, root)).filter(f => !f.endsWith('.txt')).map(f => `${dir}/${f}`));
  assert.deepEqual(listed.filter(f => f.includes('/') && f !== './' && !f.startsWith('voice/')).sort(), real.sort());
});

test('every recording exists, and every default move and block word has one', async () => {
  await import('../voice/clips.js');
  const clips = globalThis.VOICE_CLIPS;
  const files = Object.values(clips).flat().map(([file]) => file).sort();
  assert.deepEqual(files, fs.readdirSync(new URL('voice', root)).filter(f => f.endsWith('.mp3')).sort());
  const { DEFAULT_ROUTINE } = await import('../js/config.js');
  const oneWordOnly = ['LEFT', 'RIGHT', 'TAP', 'TURN'];   // too quick to say on every beat
  for (const m of Object.values(DEFAULT_ROUTINE).flat()) {
    assert.ok(clips[`move-${m.id}`], m.id);
    for (const [word] of m.beats) assert.ok(oneWordOnly.includes(word) || clips[`word-${word.toLowerCase().replace(' ', '-')}`], word);
  }
});
