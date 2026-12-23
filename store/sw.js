// Keeps the store itself on the device, so it opens without internet.
// It covers /store/ only. Each game looks after its own files with its own worker.
// Every app on this address shares one cache storage, so touch only caches named PREFIX*.
const PREFIX = "store-";
const CACHE = PREFIX + "v1";
const WAIT_MS = 2500;
const SCOPE = self.registration.scope;
const ROOT = new URL("../", SCOPE).href;
const SHELL = ["./", "play.html", "store.css", "catalog.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-180.png", "../projects.json", "../launcher.config.json"]
  .map((p) => new URL(p, SCOPE).href);

self.addEventListener("install", (event) => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL.map((u) => new Request(u, { cache: "no-cache" })));
  const config = await (await cache.match(ROOT + "launcher.config.json")).json();
  const art = Object.values(config.store?.apps || {}).map((a) => a.art).filter(Boolean);
  await Promise.all(art.map((a) => cache.add(ROOT + a).catch(() => {})));
  await self.skipWaiting();
})()));

self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  url.search = "";
  const key = url.href;
  const picture = key.startsWith(SCOPE + "art/") || key.startsWith(SCOPE + "icons/") || key.startsWith(ROOT + "icons/");
  if (!picture && !SHELL.includes(key)) return;

  const fresh = caches.open(CACHE).then(async (cache) => {
    const res = await fetch(key, { cache: "no-cache" });
    if (res.ok) await cache.put(key, res.clone());
    return res;
  });
  event.waitUntil(fresh.catch(() => {}));
  event.respondWith((async () => {
    const saved = await caches.match(key, { cacheName: CACHE });
    if (!saved) return fresh;
    if (picture) return saved;
    // Newest version if it comes quickly, otherwise the saved one.
    const late = new Promise((done) => setTimeout(done, WAIT_MS, null));
    const res = await Promise.race([fresh.catch(() => null), late]);
    return res?.ok ? res : saved;
  })());
});
