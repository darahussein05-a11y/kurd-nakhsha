// Only cache first-party program assets. Never store map tiles or searches here.
const key = "rey-min-shell-v5.0";
const assets = [
  "/",
  "/index.html",
  "/app.js",
  "/driver.js",
  "/family.js",
  "/iraq.js",
  "/languages.js",
  "/style.css",
  "/pin.svg",
  "/icon192.png",
  "/icon512.png",
  "/manifest.webmanifest",
  "/vendor/leaflet.js",
  "/vendor/leaflet.css",
  "/vendor/maplibre-gl.css",
  "/vendor/maplibre-gl.js",
];
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(key).then((cache) => cache.addAll(assets))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("rey-min-shell-") && k !== key)
            .map((k) => caches.delete(k)),
        ),
      ),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (
    req.method !== "GET" ||
    url.origin !== location.origin ||
    !assets.includes(url.pathname)
  )
    return;
  event.respondWith(fetch(req).catch(() => caches.match(url.pathname)));
});
