// The store moved to the front page. This replaces its old worker on devices that have it, then removes itself.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(caches.delete("store-v1").then(() => self.registration.unregister())));
