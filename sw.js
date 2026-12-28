/* 오프라인 캐시: 앱 파일은 캐시 우선 + 백그라운드 갱신, 외부(Supabase)는 건드리지 않음 */
const C = 'bg-v14';
const FILES = ['./', 'index.html', 'styles.css', 'config.js', 'data.js', 'months.js', 'extras.js', 'books.js', 'growth-data.js', 'logkit.js', 'store.js', 'quick.js', 'voice.js', 'talk.js', 'widget.js', 'widget-ios.js', 'widget-android.json', 'app.js', 'sheet.html', 'android.html', 'say/', 'say/manifest.webmanifest', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  e.respondWith(caches.open(C).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
