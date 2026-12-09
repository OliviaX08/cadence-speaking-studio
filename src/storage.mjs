import { validEvent } from "./data.mjs";

// Each project on a *.github.io origin gets its own stores and draft keys.
const mount = new URL(".", document.baseURI).pathname;
const prefix = "cadence-pages:" + encodeURIComponent(mount);
const preferenceKey = prefix + ":sync";
const emptyConnection = { slot: "device", endpoint: "", token: "" };
const listeners = new Set();
const stores = new Map();
let connection = loadConnection();
let status = connection.token ? "Checking sync…" : "Saved on this device";
let channel;
let running;
let again = false;

function loadConnection() {
  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey));
    if (saved && /^(device|[a-f0-9]{64})$/.test(saved.slot) &&
        typeof saved.endpoint === "string" && typeof saved.token === "string") return saved;
  } catch {}
  return { ...emptyConnection };
}
function emit() { for (const fn of listeners) fn(); }
function setStatus(value) { if (value !== status) { status = value; emit(); } }
export const syncStatus = () => status;
export const workspaceSlot = () => connection.slot;
export const syncSettings = () => ({ endpoint: connection.endpoint, connected: Boolean(connection.token) });
export const draftStorageKey = key => prefix + ":draft:" + connection.slot + ":" + key;

function sendChange(slot) {
  emit();
  channel?.postMessage(slot);
}
export function subscribe(listener) {
  listeners.add(listener);
  if (!channel && typeof BroadcastChannel === "function") {
    channel = new BroadcastChannel(prefix);
    channel.onmessage = event => { if (event.data === connection.slot) emit(); };
  }
  return () => listeners.delete(listener);
}
globalThis.addEventListener?.("storage", event => {
  if (event.key !== preferenceKey) return;
  const next = loadConnection();
  running?.controller.abort();
  if (next.slot !== connection.slot) {
    connection = { ...connection, token: "" };
    setStatus("Device copy · reload to open the other workspace");
  } else {
    connection = next;
    setStatus(next.token ? "Checking sync…" : "Saved on this device");
    if (next.token) void sync();
  }
});

function database(slot) {
  if (!stores.has(slot)) {
    const open = new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) return reject(Error("Allow site storage to save your practice in this browser."));
      const request = indexedDB.open(prefix + ":" + slot, 1);
      request.onupgradeneeded = () => {
        for (const name of ["events", "audio", "pending", "uploads", "meta"]) request.result.createObjectStore(name);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    stores.set(slot, open);
    open.catch(() => stores.delete(slot));
  }
  return stores.get(slot);
}
async function transaction(slot, names, mode, callback) {
  const db = await database(slot);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode);
    let result, reason;
    tx.oncomplete = () => resolve(result?.result);
    tx.onabort = () => reject(reason || tx.error || Error("Saving was interrupted. Your earlier practice is intact."));
    tx.onerror = () => reject(reason || tx.error);
    const abort = error => { reason = error; tx.abort(); };
    try { result = callback(tx, abort); } catch (error) { abort(error); }
  });
}
const all = (slot, store) => transaction(slot, [store], "readonly", tx => tx.objectStore(store).getAll());
const get = (slot, store, id) => transaction(slot, [store], "readonly", tx => tx.objectStore(store).get(id));
const put = (slot, store, id, value) => transaction(slot, [store], "readwrite", tx => tx.objectStore(store).put(value, id));
function remove(slot, store, ids) {
  return transaction(slot, [store], "readwrite", tx => { for (const id of ids) tx.objectStore(store).delete(id); });
}
export const readEvents = () => all(connection.slot, "events");
async function storeEntries(slot, events, clips, queue, cursor) {
  if (!events.every(validEvent)) throw Error("The record format is invalid. Your previous entries are intact.");
  await transaction(slot, ["events","audio","pending","uploads","meta"], "readwrite", (tx, abort) => {
    const rows = tx.objectStore("events");
    for (const e of events) {
      const check = rows.get(e.id);
      check.onsuccess = () => {
        if (check.result && JSON.stringify(check.result) !== JSON.stringify(e)) {
          abort(Error("Two different entries have the same ID. The existing practice was kept."));
          return;
        }
        rows.put(e, e.id);
        if (queue) tx.objectStore("pending").put(e, e.id);
      };
    }
    for (const [id, blob] of clips) {
      tx.objectStore("audio").put(blob, id);
      if (queue) tx.objectStore("uploads").put(id, id);
    }
    if (cursor !== undefined) tx.objectStore("meta").put(cursor, "cursor");
  });
}
export async function commit(events, clips = []) {
  const slot = connection.slot;
  await storeEntries(slot, events, clips, true);
  sendChange(slot);
  void sync();
}

function validateEndpoint(input) {
  let url;
  try { url = new URL(input.trim()); } catch { throw Error("Enter the full HTTPS address of your Cadence sync service."); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!(url.protocol === "https:" || (local && url.protocol === "http:")) ||
      url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw Error("Use the HTTPS origin of your service, without a path, query or credentials. HTTP is supported on localhost.");
  }
  return url.origin;
}
async function fingerprint(value) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}
async function request(config, path, options = {}) {
  const headers = new Headers(options.headers);
  headers.set("Authorization", "Bearer " + config.token);
  const response = await fetch(config.endpoint + "/api/" + path, {
    ...options, headers, cache: "no-store", credentials: "omit", redirect: "error"
  });
  if (!response.ok) {
    const json = await response.json().catch(() => ({}));
    throw Error(typeof json.error === "string" ? json.error : "Sync service returned HTTP " + response.status + ".");
  }
  return response;
}
async function stopSync() {
  const previous = running;
  if (previous) { previous.controller.abort(); await previous.promise; }
}
function saveConnection(config) {
  try { localStorage.setItem(preferenceKey, JSON.stringify(config)); }
  catch { throw Error("Allow browser storage to remember your sync connection."); }
  connection = config;
  emit();
}
export async function connectSync(endpointInput, keyInput) {
  const endpoint = validateEndpoint(endpointInput);
  const token = keyInput.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error("Enter the 64-character workspace key from your sync service.");
  const config = { endpoint, token };
  const reply = await request(config, "workspace");
  const data = await reply.json();
  if (data.protocol !== "cadence-sync-v1" || !/^[a-zA-Z0-9_-]{1,64}$/.test(data.workspace)) {
    throw Error("This endpoint did not identify a Cadence sync workspace.");
  }
  const slot = await fingerprint(endpoint + "/" + data.workspace);
  await stopSync();
  if (connection.slot === "device") {
    // The initial device copy remains intact if pairing fails partway.
    const local = connection.slot;
    const events = await all(local, "events");
    for (let i = 0; i < events.length; i += 25) await storeEntries(slot, events.slice(i, i + 25), [], true);
    const ids = await transaction(local, ["audio"], "readonly", tx => tx.objectStore("audio").getAllKeys());
    for (const id of ids) { const clip = await get(local, "audio", id); await storeEntries(slot, [], [[id, clip]], true); }
  }
  saveConnection({ ...config, slot });
  await sync();
  return syncStatus();
}
export async function disconnectSync() {
  await stopSync();
  saveConnection({ ...connection, token: "" });
  setStatus("Saved on this device");
}

async function reconcile(config, signal) {
  const { slot } = config;
  let cursor = (await get(slot, "meta", "cursor")) || 0;
  for (;;) {
    const result = await (await request(config, "records?after=" + cursor, { signal })).json();
    if (!Array.isArray(result.events) || !Number.isSafeInteger(result.cursor) ||
        result.cursor < cursor || (result.more && result.cursor === cursor)) {
      throw Error("The sync service returned an invalid page.");
    }
    if (result.events.length) {
      await storeEntries(slot, result.events, [], false, result.cursor);
      sendChange(slot);
    }
    cursor = result.cursor;
    if (!result.more) break;
  }
  // Immutable events acknowledge independently. Retry after an interruption is safe.
  const pending = await all(slot, "pending");
  let batch = [], bytes = 0;
  const flush = async () => {
    if (!batch.length) return;
    const result = await (await request(config, "records", { method: "POST", signal,
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events: batch }) })).json();
    if (!Array.isArray(result.saved) || !batch.every(e => result.saved.includes(e.id))) throw Error("The sync service did not confirm the saved entries.");
    await remove(slot, "pending", batch.map(e => e.id));
    batch = []; bytes = 0;
  };
  for (const e of pending) {
    const size = new TextEncoder().encode(JSON.stringify(e)).byteLength;
    if (batch.length >= 12 || bytes + size > 1700000) await flush();
    batch.push(e); bytes += size;
  }
  await flush();
  for (const id of await all(slot, "uploads")) {
    const blob = await get(slot, "audio", id);
    if (!blob) throw Error("An audio file is missing on this device.");
    await request(config, "audio/" + encodeURIComponent(id), { method: "PUT", signal, body: blob,
      headers: {"Content-Type": blob.type || "audio/webm", "X-Recording-Bytes": String(blob.size)} });
    await remove(slot, "uploads", [id]);
  }
}
export function sync() {
  const config = connection;
  if (!config.token) { setStatus("Saved on this device"); return Promise.resolve(); }
  if (running) { again = true; return running.promise; }
  const controller = new AbortController();
  const job = { controller, promise: null };
  running = job;
  job.promise = (async () => {
    try {
      do { again = false; await reconcile(config, controller.signal); } while (again && !controller.signal.aborted);
      if (connection === config && !controller.signal.aborted) setStatus("Synced to your workspace");
    } catch (e) {
      if (connection === config && !controller.signal.aborted) setStatus("Saved on this device · sync pending. " + e.message);
    } finally { if (running === job) running = null; }
  })();
  return job.promise;
}
export async function audioBlob(id) {
  const config = connection;
  const local = await get(config.slot, "audio", id);
  if (local) return local;
  if (!config.token) throw Error("This recording is missing on this device. Restore an audio-inclusive backup or connect its sync workspace.");
  const blob = await (await request(config, "audio/" + encodeURIComponent(id))).blob();
  if (!blob.size || !blob.type.startsWith("audio/")) throw Error("The recording could not be loaded.");
  await put(config.slot, "audio", id, blob);
  return blob;
}

const dataUrl = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
export async function exportPractice(withAudio = true) {
  const config = connection;
  await sync();
  const events = await all(config.slot, "events"), recordings = [];
  if (withAudio) {
    for (const e of events.filter(e => e.kind === "attempt" && e.audio)) {
      if (connection.slot !== config.slot) throw Error("The active workspace changed. Retry the export.");
      recordings.push({ id: e.id, data: await dataUrl(await audioBlob(e.id)) });
    }
  }
  const file = new Blob([JSON.stringify({ format: "cadence-studio", version: 1, exportedAt: new Date().toISOString(), events, recordings }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(file), a = document.createElement("a");
  a.href = url; a.download = "cadence-practice-" + new Date().toISOString().slice(0, 10) + ".json";
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  return {events: events.length, clips: recordings.length};
}
export async function importPractice(file) {
  const slot = connection.slot;
  const data = JSON.parse(await file.text());
  if (data.format !== "cadence-studio" || data.version !== 1 || !Array.isArray(data.events) ||
      !Array.isArray(data.recordings) || !data.events.every(validEvent)) throw Error("Choose a valid Cadence JSON backup.");
  const seen = new Map((await all(slot,"events")).map(e => [e.id, e])), fresh = [], clips = [];
  for (const e of data.events) {
    if (seen.has(e.id) && JSON.stringify(e) !== JSON.stringify(seen.get(e.id))) throw Error("The backup has conflicting event IDs. The current practice was kept.");
    if (!seen.has(e.id)) { fresh.push(e); seen.set(e.id,e); }
  }
  for (const c of data.recordings) {
    if (seen.get(c.id)?.kind !== "attempt" || !seen.get(c.id)?.audio || typeof c.data !== "string" ||
        !/^data:audio\/[\w.+-]+(?:;[^,]+)*;base64,[A-Za-z0-9+/=]+$/i.test(c.data)) throw Error("The backup contains an invalid recording.");
    if (await get(slot,"audio",c.id)) continue;
    const split = c.data.indexOf(","), raw = atob(c.data.slice(split + 1));
    const type = c.data.slice(5, split).replace(/;base64$/i, "");
    clips.push([c.id, new Blob([Uint8Array.from(raw, ch => ch.charCodeAt(0))], {type})]);
  }
  if (connection.slot !== slot) throw Error("The active workspace changed. Retry the restore.");
  if (fresh.length || clips.length) await commit(fresh, clips);
  return { events: fresh.length, clips: clips.length };
}
