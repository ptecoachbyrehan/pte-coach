/* Keeps the app, played audio and the speech files on the phone, so practice also works without internet. */
const SHELL = 'shell-159bd25d12', AUDIO = 'audio-1', SPEECH = 'speech-1', FILES = ["./", "style.css", "config.js", "score.js", "engine.js", "speech.js", "speech-worker.js", "app.js", "phone.js", "bank.json", "words.txt", "icon.png", "background.svg", "icon-192.png", "manifest.webmanifest"];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('shell-') && x !== SHELL).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', self.location).pathname;
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(base) || e.request.headers.has('range') || e.request.headers.has('x-keep')) return;  // x-keep: speech-worker.js saves it itself
  const p = u.pathname.slice(base.length), store = p.startsWith('audio/') ? AUDIO : p.startsWith('speech/') ? SPEECH : SHELL;
  if (store === SHELL && p && !FILES.includes(p)) return;
  e.respondWith(caches.open(store).then(async c => {
    const key = p ? e.request : './', hit = await c.match(key, {ignoreSearch: true}); if (hit) return hit;
    const r = await fetch(e.request); if (r.status === 200 && store !== SHELL) e.waitUntil(c.put(key, r.clone()).catch(() => {})); return r;
  }));
});
