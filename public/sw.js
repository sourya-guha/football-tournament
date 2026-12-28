// Only one job: when a page can't be fetched, show one that keeps trying, instead of the browser's "can't be reached".
// It stores nothing else, so nobody ever sees an old score because of it.
const CACHE = "bbc-offline-1";
const PAGE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([new Request(PAGE, { cache: "reload" })])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  event.respondWith((async () => {
    // Mobile data often drops the first try, just after the phone wakes.
    for (let i = 0; i < 2; i++) {
      try {
        return (i === 0 && (await event.preloadResponse)) || (await fetch(request));
      } catch {
        if (i === 0) await new Promise((r) => setTimeout(r, 700));
      }
    }
    return (await caches.match(PAGE)) ?? Response.error();
  })());
});
