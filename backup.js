// "Back up progress": everything the apps on this address keep on this device, in one file.
// Most apps save in localStorage. Godot games (Dragon School, Downwind) save in IndexedDB.
// Apps with their own domain keep their own saves, which this page can't see.
const FORMAT = "basecamp-backup";
const LAST_KEY = "store:last-backup";
const UNDO_DB = "basecamp-undo";
// Offline-file bookkeeping, not progress. Restoring it would confuse the workers.
const SKIP_DB = (name) => name === UNDO_DB || name.startsWith("workbox");
// Godot's graphics cache and logs. It makes new ones.
const SKIP_FILE = (name, key) => name === "/userfs" && /\/(shader_cache|logs)(\/|$)/.test(String(key));

// Whose save is it? Used to name the apps in a backup, and to replace one app's saves as a whole.
// An app missing here is still backed up; it just isn't named.
const OWNERS = [
  [/^alicorn-adventures-/, "alicorn-adventures"], [/^wasteland-/, "wasteland-racers"], [/^chessquest:/, "chess-club"],
  [/^oq:/, "chess-drills-kids"], [/^blackbass\./, "black-bass"], [/^bluemarlin\./, "blue-marlin"], [/^openinglab:/, "chess-openings"],
  [/^downwind\.|^\/userfs.*downwind/i, "downwind"], [/^space-sim\./, "space-sim"], [/^dove\./, "dove-forecaster"], [/^\/userfs.*dragon/i, "dragon-school"],
];
const owner = (key) => OWNERS.find(([is]) => is.test(key))?.[1] || key;

const done = (request) => new Promise((ok, no) => { request.onsuccess = () => ok(request.result); request.onerror = () => no(request.error); });
const finished = (tx) => new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });

// JSON can't hold dates or raw bytes, so those are wrapped.
const VIEWS = { Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array };
const toText = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
function pack(v) {
  if (v === undefined) return { $: "undefined" };
  if (v === null || typeof v !== "object") return v;
  if (v instanceof Date) return { $: "Date", v: v.getTime() };
  if (v instanceof ArrayBuffer) return { $: "ArrayBuffer", v: toText(new Uint8Array(v)) };
  const kind = Object.keys(VIEWS).find((k) => v instanceof VIEWS[k]);
  if (kind) return { $: kind, v: toText(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
  if (Array.isArray(v)) return v.map(pack);
  if (Object.getPrototypeOf(v) !== Object.prototype) throw new Error("A save has a kind of data the backup can't hold.");
  return { $: "Object", v: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)])) };
}
function unpack(v) {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(unpack);
  if (v.$ === "undefined") return undefined;
  if (v.$ === "Date") return new Date(v.v);
  if (v.$ === "ArrayBuffer") return toBytes(v.v).buffer;
  if (v.$ === "Object") return Object.fromEntries(Object.entries(v.v).map(([k, x]) => [k, unpack(x)]));
  if (VIEWS[v.$]) return new VIEWS[v.$](toBytes(v.v).buffer);
  throw new Error("Unknown data in the backup.");
}

async function readDatabase(name) {
  const db = await done(indexedDB.open(name));
  try {
    const stores = [];
    for (const store of db.objectStoreNames) {
      const s = db.transaction(store).objectStore(store);
      const [keys, values] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]);
      stores.push({
        name: store, keyPath: s.keyPath, autoIncrement: s.autoIncrement,
        indexes: [...s.indexNames].map((n) => { const i = s.index(n); return { name: n, keyPath: i.keyPath, unique: i.unique, multiEntry: i.multiEntry }; }),
        records: keys.map((k, i) => [k, values[i]]).filter(([k]) => !SKIP_FILE(name, k)).map((r) => r.map(pack)),
      });
    }
    return { name, version: db.version, stores };
  } finally { db.close(); }
}

export async function readAll() {
  const local = {};
  for (const key of Object.keys(localStorage)) if (key !== LAST_KEY) local[key] = localStorage.getItem(key);
  const databases = [];
  for (const { name } of await indexedDB.databases()) if (!SKIP_DB(name)) databases.push(await readDatabase(name));
  return { format: FORMAT, version: 1, madeAt: new Date().toISOString(), local, databases };
}

export function owners(data) {
  const all = new Set(Object.keys(data.local).map(owner));
  for (const d of data.databases) for (const s of d.stores) for (const [k] of s.records) all.add(owner(d.name + String(unpack(k))));
  return all;
}

export function parse(text) {
  let data;
  try { data = JSON.parse(text); } catch { /* not ours */ }
  const good = data?.format === FORMAT && data.local && typeof data.local === "object" && !Array.isArray(data.local) &&
    Object.values(data.local).every((v) => typeof v === "string") && Array.isArray(data.databases) && !Number.isNaN(Date.parse(data.madeAt)) &&
    data.databases.every((d) => typeof d.name === "string" && !SKIP_DB(d.name) && Array.isArray(d.stores) && d.stores.every((s) => Array.isArray(s.records)));
  if (!good) throw new Error("That file isn't a Basecamp backup.");
  if (data.version > 1) throw new Error("That backup is from a newer Basecamp. Refresh this page and try again.");
  return data;
}

// Replaces the saves of the apps in `whose`, and leaves every other app alone.
async function write(data, whose) {
  const existing = new Set((await indexedDB.databases()).map((d) => d.name));
  for (const d of data.databases) {
    const open = existing.has(d.name) ? indexedDB.open(d.name) : indexedDB.open(d.name, d.version);
    if (!existing.has(d.name)) open.onupgradeneeded = () => {
      for (const s of d.stores) {
        const made = open.result.createObjectStore(s.name, { keyPath: s.keyPath, autoIncrement: s.autoIncrement });
        for (const i of s.indexes) made.createIndex(i.name, i.keyPath, { unique: i.unique, multiEntry: i.multiEntry });
      }
    };
    const db = await done(open);
    try {
      for (const s of d.stores) {
        const tx = db.transaction(s.name, "readwrite");
        const end = finished(tx);
        const store = tx.objectStore(s.name);
        for (const k of await done(store.getAllKeys())) if (whose.has(owner(d.name + String(k)))) store.delete(k);
        for (const [k, v] of s.records) {
          const key = unpack(k);
          if (whose.has(owner(d.name + String(key)))) s.keyPath === null ? store.put(unpack(v), key) : store.put(unpack(v));
        }
        await end;
      }
    } finally { db.close(); }
  }
  for (const key of Object.keys(localStorage)) if (key !== LAST_KEY && whose.has(owner(key))) localStorage.removeItem(key);
  for (const [key, value] of Object.entries(data.local)) if (key !== LAST_KEY && whose.has(owner(key))) localStorage.setItem(key, value);
}

async function undoStore(mode, act) {
  const open = indexedDB.open(UNDO_DB, 1);
  open.onupgradeneeded = () => open.result.createObjectStore("undo");
  const db = await done(open);
  try {
    const tx = db.transaction("undo", mode);
    const end = finished(tx);
    const result = await done(act(tx.objectStore("undo")));
    await end;
    return result;
  } finally { db.close(); }
}
export const lastUndo = () => undoStore("readonly", (s) => s.get("last")).catch(() => null);

// What a database had before is part of the undo even when it was empty or missing.
const withEmpty = (before, data) => ({ ...before, databases: data.databases.map((d) => before.databases.find((b) => b.name === d.name) || { ...d, stores: d.stores.map((s) => ({ ...s, records: [] })) }) });

export async function restore(data) {
  const whose = owners(data);
  const before = withEmpty(await readAll(), data);
  await undoStore("readwrite", (s) => s.put({ before, whose: [...whose] }, "last"));
  try { await write(data, whose); } catch (err) {
    await write(before, whose); // all or nothing
    throw err;
  }
}

export async function undoRestore() {
  const last = await lastUndo();
  if (!last) return;
  await write(last.before, new Set(last.whose));
  await undoStore("readwrite", (s) => s.delete("last"));
}

export const lastBackup = () => Number(localStorage.getItem(LAST_KEY)) || 0;
export const isEmpty = (data) => ![...owners(data)].some((o) => !o.startsWith("store:") && !o.startsWith("/userfs"));

// iPads and phones get the Share sheet, where "Save to Files" is. Computers get a download.
// Returns false if the person closed the Share sheet without saving.
export async function save(data) {
  const day = new Date(data.madeAt);
  const name = `basecamp-backup-${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}.json`;
  const file = new File([JSON.stringify(data)], name, { type: "application/json" });
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (err) {
      if (err.name === "AbortError") return false;
      throw err;
    }
  } else {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  localStorage.setItem(LAST_KEY, Date.now());
  return true;
}
