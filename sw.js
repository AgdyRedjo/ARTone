const CACHE_NAME = "ar-tone-v7";

const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/style.css",
  "./javascript/main.js",
  "./javascript/knob/KnobControllers.js",
  "./javascript/slider/SliderControllers.js",
  "./javascript/home/homeController.js",
  "./javascript/ble/lf100Ble.js",
  "./javascript/launch/pwa.js",
  "./img/logo/arlogo.png",
  "./img/logo/icon-192.png",
  "./img/logo/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      return cached || fetch(event.request);
    })
  );
});
