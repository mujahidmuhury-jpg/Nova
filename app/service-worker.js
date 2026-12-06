const CACHE = "xevorin-web-shell-v13";
const SHELL = [
  "./",
  "./index.html",
  "./app.js",
  "./agent-core.mjs",
  "./workspace.js",
  "./capabilities.js",
  "./capabilities.css",
  "./firebase-config.js",
  "./manifest.webmanifest",
  "./nova-icon.svg"
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const isAppCode = /\\.(?:js|css|html)$/.test(url.pathname);
  // Always check the network first for the app shell and executable code. This prevents
  // an older cached app.js from continuing to send an obsolete Firebase media payload.
  if (request.mode === "navigate" || isAppCode) {
    event.respondWith(fetch(request, { cache: "no-store" }).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(request);
      return cached || (request.mode === "navigate" ? caches.match("./index.html") : Response.error());
    }));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok && url.pathname.startsWith(new URL(self.registration.scope).pathname)) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy));
    }
    return response;
  })));
});
