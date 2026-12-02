const CACHE_NAME = 'assetgoal-shell-v2';
const APP_SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith('assetgoal-shell-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if(event.request.method !== 'GET') return;
  event.respondWith((async () => {
    const isSameOrigin = new URL(event.request.url).origin === self.location.origin;
    const cached = await caches.match(event.request);
    let response;
    try {
      response = await fetch(
        event.request,
        isSameOrigin ? { cache: 'no-cache' } : undefined
      );
    } catch(error) {
      if(cached) return cached;
      if(event.request.mode === 'navigate') {
        const appShell = await caches.match('./index.html');
        if(appShell) return appShell;
      }
      throw error;
    }

    if(response.ok && isSameOrigin) {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(event.request, response.clone());
      } catch(error) {
        console.warn('Offline app cache could not be updated.', error);
      }
    }
    return response;
  })());
});
