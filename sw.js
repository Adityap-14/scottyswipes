// ScottySwipes service worker.
//
// Strategy:
//   • Navigations (HTML): network-first, falling back to cache when offline —
//     pages change often and auth redirects must stay live.
//   • Same-origin static assets + font/CDN requests: stale-while-revalidate.
//   • Supabase API calls: never intercepted (auth + RLS must always be live).
//
// Bump CACHE_VERSION whenever cached assets change shape.
// v2: app.supabase.js gained the Corrections module ("report wrong") — bump so
// returning users don't run a cached copy without it against the new menus.html.
const CACHE_VERSION = 'ss-v2';
const PRECACHE = [
  'index.html',
  'login.html',
  'marketplace.html',
  'menus.html',
  'tracker.html',
  'profile.html',
  'post-offer.html',
  'meetup.html',
  'faq.html',
  'terms.html',
  'privacy.html',
  'app.supabase.js',
  'data/menus-data.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      // Precache is best-effort: one missing file shouldn't fail the install.
      .then((cache) => Promise.allSettled(PRECACHE.map((u) => cache.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never touch Supabase (auth/data must be live) or non-http schemes.
  if (url.hostname.endsWith('.supabase.co') || !url.protocol.startsWith('http')) return;

  // Pages: network-first so deploys and auth redirects take effect immediately.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          const copy = resp.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          return resp;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('index.html')))
    );
    return;
  }

  // Everything else (JS, fonts, CDN libs, icons, menu data): stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((hit) => {
      const refresh = fetch(req)
        .then((resp) => {
          if (resp && (resp.ok || resp.type === 'opaque')) {
            const copy = resp.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          }
          return resp;
        })
        .catch(() => hit);  // offline: fall back to whatever we had
      return hit || refresh;
    })
  );
});
