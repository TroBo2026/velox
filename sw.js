/* Versioned, same-origin PWA shell. A running document keeps its installed version. */
const CACHE = "velox-shell-v60";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./design-system.css",
  "./appearance.js",
  "./velox-extras.css",
  "./velox-polish.css",
  "./gps-source.js",
  "./sensor-core.js",
  "./elevation-core.js",
  "./ride-core.js",
  "./charts.js",
  "./wrapped-core.js",
  "./wrapped-worker.js",
  "./wrapped-report.js",
  "./wrapped-session.js",
  "./wrapped-map.js",
  "./wrapped.css",
  "./explorer-storage.js",
  "./explorer-core.js",
  "./explorer-worker.js",
  "./explorer-view.js",
  "./wrapped-view.js",
  "./diagnostics-core.js",
  "./diagnostics-view.js",
  "./app.js",
  "./analytics-core.js",
  "./chart-window.js",
  "./interactive-analysis.js",
  "./analytics-view.js",
  "./analysis-pro.js",
  "./velox-plus.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png"
];
const shellURLs = new Set(SHELL.map(path => new URL(path, self.registration.scope).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Activate only after every required app asset has been stored.
    await cache.addAll(SHELL.map(path => new Request(path, {cache: "reload"})));
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(key => key.startsWith("velox-shell-") && key !== CACHE)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.search = "";
  if (!shellURLs.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(url.href)) || fetch(request);
  })());
});
