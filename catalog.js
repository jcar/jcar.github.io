// The app list, shared by the front page (index.html) and the player (play.html).
// Every project is in projects.json, rebuilt nightly. The ones under "store" in
// launcher.config.json (or tagged with its topic) get a picture card at the top.
const OPENED_KEY = "store:opened";
const NEW_FOR_DAYS = 21;

const getJson = async (path) => {
  const res = await fetch(new URL(path, import.meta.url));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
};

export async function loadStore() {
  const [data, config] = await Promise.all([getJson("projects.json"), getJson("launcher.config.json")]);
  const store = config.store || {};
  const listed = store.apps || {};
  const live = new Map(data.projects.map((p) => [p.name, p]));
  // Listed apps first, in the order written. Then anything tagged with the store's topic.
  const tagged = data.projects.filter((p) => p.topics.includes(store.topic || "store") && !listed[p.name]);
  const top = [...Object.keys(listed).filter((n) => live.has(n)), ...tagged.map((p) => p.name)];
  const names = [...top, ...data.projects.map((p) => p.name).filter((n) => !top.includes(n))];
  const root = new URL("./", import.meta.url);
  const apps = names.map((name) => {
    const p = live.get(name);
    const own = listed[name] || {};
    return {
      name,
      title: own.title || p.title,
      blurb: own.blurb || "",
      description: p.description,
      topics: p.topics,
      top: top.includes(name),
      art: own.art ? new URL(own.art, root).href : null,
      icon: p.icon,
      url: p.url,
      // On the Home Screen, apps on this same address play inside the store. Others open on their own site,
      // because Safari won't reliably keep saves for a site shown inside another one.
      inside: new URL(p.url).pathname !== "/" && new URL(p.url).hostname === `${data.owner}.github.io`,
      changedAt: Date.parse(p.pushedAt) || 0,
      addedAt: Date.parse(p.addedAt) || 0,
    };
  });
  return { title: store.title || config.title, apps, categories: config.categories || [], otherLabel: config.otherLabel || "Everything else" };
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

// iPads say they are Macs, but no Mac has a touch screen. Off where the browser can't fill the screen.
export const fillsScreen = () => /iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 &&
  Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled);

// Only works straight from a tap. If the browser says no, the app still fills the page.
export function fillScreen(el) {
  try { (el.requestFullscreen || el.webkitRequestFullscreen).call(el)?.catch?.(() => {}); } catch { /* stay in the page */ }
}

// The Home Screen version has no back button, so it plays apps in play.html, which adds one.
// In a browser, apps open at their own address.
export const playUrl = (app) => app.inside && installed() ? `play.html?app=${encodeURIComponent(app.name)}` : app.url;

export function keepOffline() {
  if (!("serviceWorker" in navigator)) return;
  // Only these two pages, never "/": a worker for "/" would also take charge of every app on
  // this address that has no worker of its own, and confuse the update checks of those that do.
  for (const scope of ["index.html", "play.html"]) navigator.serviceWorker.register("sw.js", { scope }).catch(() => {});
}
