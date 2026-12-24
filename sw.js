/* Offline support. All files are served from the cache; a new version is fetched
   in the background and used the next time the app opens.
   >>> Bump VERSION whenever any file changes, or phones keep the old one. <<<
   Other apps share this github.io address, so only caches with our prefix are touched. */
const VERSION = 'v5';
const PREFIX = 'morningdrop-';
const CACHE = PREFIX + VERSION;
// The coach's recordings (2 MB) have their own cache, so an app update does not download them again.
const VOICE_VERSION = 'voice1';
const VOICE_CACHE = PREFIX + VOICE_VERSION;
importScripts('voice/clips.js');
const VOICE_FILES = Object.values(self.VOICE_CLIPS).flat().map(([file]) => `voice/${file}`);
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/styles.css', 'voice/clips.js',
  'js/app.js', 'js/audio.js', 'js/coach.js', 'js/config.js', 'js/dates.js', 'js/editor.js', 'js/game.js', 'js/logic.js',
  'js/mascot.js', 'js/player.js', 'js/share.js', 'js/store.js', 'js/ui.js',
  'fonts/anton.woff2', 'fonts/barlow-condensed-500.woff2', 'fonts/barlow-condensed-700.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'
];
const fresh = file => new Request(file, { cache: 'reload' });

self.addEventListener('install', e => {
  // The app must not wait for, or fail on, the recordings: 'refill' fetches those.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(fresh))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE && k !== VOICE_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const file = e.request.mode === 'navigate' ? './' : e.request;
  const cache = e.request.url.endsWith('.mp3') ? VOICE_CACHE : CACHE;
  e.respondWith(caches.open(cache)
    .then(c => c.match(file, { ignoreSearch: true }))
    .then(hit => hit || fetch(e.request)));
});

/* The page sends 'refill' on every launch: put back anything that went missing. */
self.addEventListener('message', e => {
  if (e.data !== 'refill') return;
  const fill = (name, files) => caches.open(name).then(c => Promise.all(files.map(async f => {
    if (!(await c.match(f))) await c.add(fresh(f));
  })));
  e.waitUntil(fill(CACHE, FILES).then(() => fill(VOICE_CACHE, VOICE_FILES)).catch(() => {}));
});
