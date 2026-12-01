const CACHE_NAME = "studentspark-pwa-v2";
const STATIC_ASSETS = [
  "/logo/adaptive-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/favicon.png",
  "/images/onboarding/slide-1.jpg",
  "/images/onboarding/slide-2.svg",
  "/images/onboarding/slide-3.svg",
  "/images/onboarding/slide-4.jpg",
  "/images/onboarding/slide-5.jpg",
  "/images/onboarding/slide-6.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache restricted SuperAdmin or Next internal API/data requests
  if (
    url.pathname.startsWith("/superadmin") ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/_next/data")
  ) {
    return;
  }

  // Cache-first for static brand icons, logos & onboarding art
  if (
    url.pathname.startsWith("/logo/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/images/onboarding/")
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        });
      }),
    );
    return;
  }

  // Network-first for HTML/documents so auth & pages stay fresh
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match(request).then((res) => res || Response.error())),
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || "/app";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
