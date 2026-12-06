// SYGIMS - mise en cache de l'application pour l'ouverture hors reseau.
// Ne touche JAMAIS aux appels de l'API (autre domaine) : seules les pages
// et les fichiers du site sont mis en cache.
const VERSION = "sygims-v1";
const COQUILLE = ["/", "/manifest.webmanifest", "/favicon.svg", "/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => Promise.all(COQUILLE.map((u) => cache.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((n) => n !== VERSION).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API et autres domaines : on ne touche pas

  // Pages : reseau d'abord, sinon l'ecran de l'application en cache
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((rep) => {
          const copie = rep.clone();
          caches.open(VERSION).then((c) => c.put("/", copie));
          return rep;
        })
        .catch(() => caches.match("/"))
    );
    return;
  }

  // Fichiers du site (js, css, images) : cache d'abord, puis reseau
  event.respondWith(
    caches.match(req).then((enCache) => {
      if (enCache) return enCache;
      return fetch(req).then((rep) => {
        if (rep && rep.ok) {
          const copie = rep.clone();
          caches.open(VERSION).then((c) => c.put(req, copie));
        }
        return rep;
      });
    })
  );
});