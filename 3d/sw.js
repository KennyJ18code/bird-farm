/*
  ================================================================
   BIRD FARM 3D — sw.js (the "service worker")
  ================================================================
  This little helper keeps a copy of the 3D game on the iPad, so it
  opens fast and works with no internet.

  The 3D game is made of lots of files that have to match each other.
  So instead of swapping them one at a time, it saves a whole new set,
  and you get it the NEXT time you open the game.

  If you change the game, bump the version number below.
  ================================================================
*/
const VERSION = "birdfarm3d-v2-3";
const FONTS = "birdfarm3d-fonts";
const FILES = [
  "./",
  "./index.html",
  "./3d.css",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "../game.js",
  "../style.css",
  "../favicon-32.png",
  "./lib/three.core.js",
  "./lib/three.module.js",
  "./js/animals.js",
  "./js/bag.js",
  "./js/birdpaint.js",
  "./js/birds.js",
  "./js/birdshape.js",
  "./js/boot.js",
  "./js/build.js",
  "./js/carpenter.js",
  "./js/catalog.js",
  "./js/explore.js",
  "./js/farms.js",
  "./js/flock.js",
  "./js/fx.js",
  "./js/hooks.js",
  "./js/hud.js",
  "./js/kit.js",
  "./js/land.js",
  "./js/livestock.js",
  "./js/main.js",
  "./js/people.js",
  "./js/places.js",
  "./js/plants.js",
  "./js/player.js",
  "./js/ranch.js",
  "./js/story.js",
  "./js/closeup.js",
  "./js/friends.js",
  "./js/menu.js",
  "./js/storm.js",
  "./js/toys.js",
  "./js/guests.js",
  "./js/textures.js",
  "./js/world.js",
  "./js/taps.js",
];

// Save every game file (straight from the internet, never an old leftover copy)
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

// Throw away older versions of the 3D game (and nothing else)
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("birdfarm3d") && k !== VERSION && k !== FONTS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Use the saved copy. If we don't have one, ask the internet.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url), isFont = url.hostname.endsWith("fonts.googleapis.com") || url.hostname.endsWith("fonts.gstatic.com");
  if (isFont) {
    event.respondWith(caches.open(FONTS).then(async (cache) => (await cache.match(req)) || fetch(req).then((res) => { if (res.ok || res.type === "opaque") cache.put(req, res.clone()); return res; })));
    return;
  }
  if (url.origin !== self.location.origin) return;
  event.respondWith(caches.open(VERSION).then(async (cache) => (await cache.match(req, { ignoreSearch: true })) || fetch(req)));
});
