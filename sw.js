/* Top Pronos service worker — cache the app shell, network-first for daily JSON. */
const SHELL = "toppronos-shell-v10";
const DATA = "toppronos-data-v3";
const SHELL_URLS = [
  "./",
  "./index.html",
  "./css/app.css",
  "./js/app.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((c) => c.addAll(SHELL_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== SHELL && k !== DATA).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isData = /\/data\/.+\.json$/.test(url.pathname);
  if (isData) {
    event.respondWith(networkFirst(req, DATA));
    return;
  }
  event.respondWith(cacheFirst(req, SHELL));
});

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match(req);
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "NOTIFY_RESULTS") return;
  event.waitUntil(
    self.registration.showNotification(data.title || "Top Pronos", {
      body: data.body || "De nouveaux résultats sont disponibles.",
      icon: "./icons/icon-192.png",
      badge: "./icons/icon-96.png",
      lang: "fr",
      tag: "toppronos-results",
      renotify: true,
      data: { url: data.url || "./?tab=results" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "./?tab=results";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const c of clients) {
        if (c.url && "focus" in c) {
          c.postMessage({ type: "OPEN_TAB", tab: "results" });
          return c.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
