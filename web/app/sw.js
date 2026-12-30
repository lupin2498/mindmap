/* Keeps the app's files on the device, so it opens without a network. */

const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

/** Filled in by tools/build.js. A new version is a new cache, so files of two versions never mix. */
const VERSION = '';
/** @type {{ url: string, integrity: string }[]} */
const FILES = [];

// Every site of the same user on GitHub Pages shares the caches, so only those with this name are ours.
const CACHE_PREFIX = 'mindflow-';
const CACHE = CACHE_PREFIX + VERSION;

worker.addEventListener('install', (event) => {
  // Fails if a server in between still has an old file. The browser then tries again later.
  const requests = FILES.map(({ url, integrity }) => new Request(url, { integrity, cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

worker.addEventListener('activate', (event) => {
  event.waitUntil(removeOldVersions().then(() => worker.clients.claim()));
});

// A new version waits until the user agrees or closes the app.
worker.addEventListener('message', (event) => {
  if (event.data === 'activate') worker.skipWaiting();
});

worker.addEventListener('fetch', (event) => {
  const { method, url } = event.request;
  if (method === 'GET' && url.startsWith(worker.registration.scope))
    event.respondWith(respond(event.request));
});

async function removeOldVersions() {
  for (const name of await caches.keys()) {
    if (name.startsWith(CACHE_PREFIX) && name !== CACHE) await caches.delete(name);
  }
}

/** @param {Request} request */
async function respond(request) {
  const file = request.mode === 'navigate' ? './' : request;
  return (await caches.match(file, { cacheName: CACHE, ignoreSearch: true })) ?? fetch(request);
}
