const CACHE_NAME = 'marketplace-v3';
const IMAGE_CACHE = 'marketplace-images-v1';
const STATIC_ASSETS = ['/', '/manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys
        .filter((k) => k !== CACHE_NAME && k !== IMAGE_CACHE)
        .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Skip Supabase API calls and auth — always network
  if (url.hostname.includes('supabase.co') || url.hostname.includes('supabase.in')) return;

  // For navigation: serve shell from cache instantly, update in background
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('/').then((cached) => {
        const networkFetch = fetch(request)
          .then((res) => {
            if (res.ok) caches.open(CACHE_NAME).then((c) => c.put('/', res.clone()));
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // For JS/CSS/fonts/icons — cache-first (fast app shell)
  if (url.pathname.match(/\.(js|css|woff2?|ttf|svg|ico|json)$/)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request).then((res) => {
          if (res.ok) caches.open(CACHE_NAME).then((c) => c.put(request, res.clone()));
          return res;
        });
        return cached || networkFetch;
      })
    );
    return;
  }

  // For images: stale-while-revalidate (show cached instantly, refresh in background)
  if (url.pathname.match(/\.(jpg|jpeg|png|webp|gif)$/) ||
      url.hostname.includes('ui-avatars.com') ||
      url.hostname.includes('storage.googleapis.com')) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then((cache) => {
        return cache.match(request).then((cached) => {
          const networkFetch = fetch(request)
            .then((res) => {
              if (res.ok) cache.put(request, res.clone());
              return res;
            })
            .catch(() => cached);

          // Return cached immediately if available, update in background
          if (cached) {
            networkFetch.catch(() => {}); // background update
            return cached;
          }
          return networkFetch;
        });
      })
    );
    return;
  }
});

// Background sync for queued messages
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-messages') {
    event.waitUntil(syncPendingMessages());
  }
});

async function syncPendingMessages() {
  // Notify clients to process offline queue
  const clients = await self.clients.matchAll();
  clients.forEach((client) => client.postMessage({ type: 'SYNC_QUEUE' }));
}
