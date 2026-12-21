/* من الآخر — service worker: التطبيق يفتح أوفلاين */
const VERSION = "manhag-v1";
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function timeout(ms, p) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // صفحات الموقع: الأحدث من الشبكة، ولو مفيش نت يرجع من الكاش
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const fresh = await timeout(5000, fetch(req));
        if (fresh && fresh.ok) {
          const c = await caches.open(VERSION);
          c.put("./index.html", fresh.clone()).catch(() => {});
          return fresh;
        }
        throw new Error("bad response");
      } catch (err) {
        const c = await caches.open(VERSION);
        const hit = (await c.match(req, { ignoreSearch: true })) || (await c.match("./index.html"));
        return hit || Response.error();
      }
    })());
    return;
  }

  // ملفات الموقع الثابتة (أيقونات/مانيفست): من الكاش وبنحدّثها في الخلفية
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      const hit = await c.match(req, { ignoreSearch: true });
      const net = fetch(req).then((r) => { if (r && r.ok) c.put(req, r.clone()).catch(() => {}); return r; }).catch(() => null);
      return hit || (await net) || Response.error();
    })());
    return;
  }

  // خطوط جوجل: كاش الأول مع تحديث في الخلفية
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith((async () => {
      const c = await caches.open(VERSION + "-fonts");
      const hit = await c.match(req);
      const net = fetch(req).then((r) => { if (r && r.ok) c.put(req, r.clone()).catch(() => {}); return r; }).catch(() => null);
      return hit || (await net) || Response.error();
    })());
    return;
  }
});
