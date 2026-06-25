const CACHE_NAME = 'gongkao-app-v1';

const STATIC_ASSETS = [
    './',
    './index.html',
    './css/app.css',
    './js/app.js',
    './js/api.js',
    './js/system-prompt.js',
    './js/offline-questions.js',
    './js/storage.js',
    './js/ui.js',
    './assets/icon-192.png',
    './assets/icon-512.png'
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
    );
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((names) => {
            return Promise.all(
                names
                    .filter((n) => n !== CACHE_NAME)
                    .map((n) => caches.delete(n))
            );
        })
    );
    self.clients.claim();
});

self.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET') return;

    if (e.request.url.includes('api.anthropic.com')) {
        return;
    }

    e.respondWith(
        caches.match(e.request).then((cached) => {
            const fetched = fetch(e.request)
                .then((res) => {
                    if (res.ok) {
                        const clone = res.clone();
                        caches.open(CACHE_NAME).then((cache) => {
                            cache.put(e.request, clone);
                        });
                    }
                    return res;
                })
                .catch(() => cached);
            return cached || fetched;
        })
    );
});
