// Keeps the store itself on the device, so it opens without internet.
// It covers index.html and play.html only (see keepOffline in catalog.js), which is what the
// Home Screen icon opens. Each app looks after its own files with its own worker.
// Every app on this address shares one cache storage, so touch only caches named PREFIX*.
const PREFIX = "store-";
const CACHE = PREFIX + "v2";
const WAIT_MS = 2500;
const ROOT = new URL("./", self.location.href).href;
const SHELL = ["index.html", "play.html", "store.css", "catalog.js", "backup.js", "manifest.webmanifest", "projects.json", "launcher.config.json"]
  .map((p) => ROOT + p);

self.addEventListener("install", (event) => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL.map((u) => new Request(u, { cache: "no-cache" })));
  const config = await (await cache.match(ROOT + "launcher.config.json")).json();
  const art = [...Object.values(config.store?.apps || {}).map((a) => a.art), ...Object.values(config.icons || {})].filter((a) => /\.\w+$/.test(a || ""));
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
  const picture = key.startsWith(ROOT + "art/") || key.startsWith(ROOT + "icons/");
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
