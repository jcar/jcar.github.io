// The store's app list, shared by the storefront (index.html) and the player (play.html).
// Which apps, in what order, and their kid-friendly words: "store" in ../launcher.config.json.
// Everything else about an app (address, last change): ../projects.json, rebuilt nightly.
const OPENED_KEY = "store:opened";
const NEW_FOR_DAYS = 21;

const getJson = async (path) => {
  const res = await fetch(new URL(path, import.meta.url));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
};

export async function loadStore() {
  const [data, config] = await Promise.all([getJson("../projects.json"), getJson("../launcher.config.json")]);
  const store = config.store || {};
  const listed = store.apps || {};
  const live = new Map(data.projects.map((p) => [p.name, p]));
  // Listed apps first, in the order written. Then anything tagged with the store's topic.
  const tagged = data.projects.filter((p) => p.topics.includes(store.topic || "store") && !listed[p.name]);
  const names = [...Object.keys(listed).filter((n) => live.has(n)), ...tagged.map((p) => p.name)];
  const root = new URL("../", import.meta.url);
  const apps = names.map((name) => {
    const p = live.get(name);
    const own = listed[name] || {};
    return {
      name,
      title: own.title || p.title,
      blurb: own.blurb || "",
      art: own.art ? new URL(own.art, root).href : null,
      icon: p.icon,
      url: p.url,
      // Apps on this same address play inside the store. Others open on their own site,
      // because Safari won't reliably keep saves for a site shown inside another one.
      inside: new URL(p.url).pathname !== "/" && new URL(p.url).hostname === `${data.owner}.github.io`,
      changedAt: Date.parse(p.pushedAt) || 0,
      addedAt: Date.parse(p.addedAt) || 0,
    };
  });
  return { title: store.title || "The Store", apps };
}

export function opened() {
  try { return JSON.parse(localStorage.getItem(OPENED_KEY)) || {}; } catch { return {}; }
}

export function markOpened(name) {
  try { localStorage.setItem(OPENED_KEY, JSON.stringify({ ...opened(), [name]: Date.now() })); } catch { /* private mode */ }
}

export function badge(app, seen = opened(), now = Date.now()) {
  const last = seen[app.name];
  if (!last) return now - app.addedAt < NEW_FOR_DAYS * 864e5 ? "New" : "";
  return app.changedAt > last ? "Updated" : "";
}

// Running from the Home Screen, with no browser buttons around it.
export const installed = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

export const playUrl = (app) => app.inside ? `play.html?app=${encodeURIComponent(app.name)}` : app.url;

export function keepOffline() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
