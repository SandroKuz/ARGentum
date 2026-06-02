// ARdesign Service Worker — Cache-first for static assets, network-first for API
const CACHE = "ardesign-v4";
const STATIC = [
  "/",
  "/manifest.webmanifest",
];

// Install — pre-cache shell
self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(STATIC)).then(() => self.skipWaiting())
  );
});

// Activate — clean old caches
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Fetch strategy:
//  • /api/*        → Network-first (always fresh data)
//  • *.glb / *.usdz → Cache-first (heavy 3D models, immutable)
//  • Everything else → Stale-while-revalidate (JS/CSS/HTML)
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  // Skip non-GET and cross-origin except known CDN patterns
  if (e.request.method !== "GET") return;

  // API — network only, no caching
  if (url.pathname.startsWith("/api/")) {
    e.respondWith(fetch(e.request));
    return;
  }

  // 3D models (.glb, .usdz) — cache-first, long-lived
  if (/\.(glb|usdz|gltf)$/i.test(url.pathname)) {
    e.respondWith(
      caches.open(CACHE).then(async cache => {
        const hit = await cache.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      })
    );
    return;
  }

  // Static assets (hashed filenames) — cache-first
  if (url.pathname.startsWith("/assets/")) {
    e.respondWith(
      caches.open(CACHE).then(async cache => {
        const hit = await cache.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      })
    );
    return;
  }

  // HTML navigation — network-first, and DON'T cache the navigation response
  // (the SPA shell references content-hashed bundles; serving a stale shell
  // pins old JS). Only fall back to cache when truly offline.
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request).catch(() =>
        caches.match("/").then(r => r ?? new Response("Offline", { status: 503 }))
      )
    );
    return;
  }

  // Default — stale-while-revalidate
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const hit = await cache.match(e.request);
      const fetchPromise = fetch(e.request).then(res => {
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      });
      return hit ?? fetchPromise;
    })
  );
});

// ── Push notifications ───────────────────────────────────────────────────────
self.addEventListener("push", (e) => {
  let data = { title: "ARdesign", body: "Новое уведомление", url: "/", icon: "/icons/icon-192.png" };
  try { if (e.data) data = { ...data, ...e.data.json() }; } catch {}
  e.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon,
      badge: "/icons/icon-96.png",
      tag: data.tag || "ardesign-push",
      data: { url: data.url },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(clients => {
      const focused = clients.find(c => c.url.includes(self.location.origin) && "focus" in c);
      if (focused) { focused.focus(); focused.navigate(url); }
      else if (self.clients.openWindow) self.clients.openWindow(url);
    })
  );
});
