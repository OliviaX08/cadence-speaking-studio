import { validEvent } from "../src/data.mjs";

const BODY_LIMIT = 2_000_000;
const AUDIO_LIMIT = 90 * 1024 * 1024;
const AUDIO_TYPE = /^audio\/(webm|mp4|ogg|wav|x-wav|mpeg|aac|x-m4a)(;|$)/i;
const ID = /^[a-zA-Z0-9_-]{8,80}$/;

function reply(body, status = 200) { return Response.json(body, { status }); }
function decorate(response, origin) {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store");
  headers.set("Vary", "Origin");
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Recording-Bytes");
    headers.set("Access-Control-Max-Age", "600");
  }
  return new Response(response.body, { status: response.status, headers });
}
async function digest(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
}
async function resolveWorkspace(request, env) {
  const supplied = /^Bearer ([a-f0-9]{64})$/i.exec(request.headers.get("Authorization") || "")?.[1]?.toLowerCase();
  if (!supplied) return null;
  const tokenHash = await digest(supplied);
  for (const entry of String(env.SYNC_KEY_HASHES || "").split(/\r?\n/)) {
    const match = /^([a-zA-Z0-9_-]{1,64})=([a-f0-9]{64})$/i.exec(entry.trim());
    if (match && match[2].toLowerCase() === tokenHash) return match[1];
  }
  return null;
}
async function readBoundedText(request) {
  if (Number(request.headers.get("Content-Length") || 0) > BODY_LIMIT) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let size = 0, text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > BODY_LIMIT) { await reader.cancel(); return null; }
    text += decoder.decode(value, { stream: true });
  }
}
async function records(request, env, owner, url) {
  if (request.method === "GET") {
    const after = Number(url.searchParams.get("after") || 0);
    if (!Number.isSafeInteger(after) || after < 0) return reply({error:"Invalid sync cursor."},400);
    const {results} = await env.DB.prepare("SELECT seq, body FROM studio_events WHERE owner=? AND seq>? ORDER BY seq LIMIT 25")
      .bind(owner, after).all();
    return reply({ events: results.map(row => JSON.parse(row.body)), cursor: results.at(-1)?.seq ?? after, more: results.length === 25 });
  }
  if (request.method !== "POST") return reply({error:"Method unavailable."},405);
  const text = await readBoundedText(request);
  if (text === null) return reply({error:"The practice batch is too large."},413);
  let list;
  try { list = JSON.parse(text).events; } catch { return reply({error:"Invalid JSON."},400); }
  if (!Array.isArray(list) || !list.length || list.length > 25 || !list.every(validEvent)) {
    return reply({error:"Invalid practice record."},400);
  }
  const insert = env.DB.prepare("INSERT INTO studio_events(owner,event_id,body) VALUES (?,?,?) ON CONFLICT(owner,event_id) DO NOTHING");
  const check = env.DB.prepare("SELECT body FROM studio_events WHERE owner=? AND event_id=?");
  const json = list.map(e => JSON.stringify(e));
  const results = await env.DB.batch([
    ...list.map((e,i) => insert.bind(owner,e.id,json[i])),
    ...list.map(e => check.bind(owner,e.id))
  ]);
  if (!list.every((e,i) => results[list.length+i]?.results[0]?.body === json[i])) {
    return reply({error:"An existing record has this ID with different content. Both devices retain their local copies."},409);
  }
  return reply({saved: list.map(e => e.id)});
}
async function recording(request, env, owner, id) {
  if (!ID.test(id)) return reply({error:"Invalid recording ID."},400);
  const key = "recordings/" + owner + "/" + id;
  if (request.method === "GET") {
    const stored = await env.BUCKET.get(key);
    if (!stored) return reply({error:"Recording has not been uploaded yet."},404);
    return new Response(stored.body, {headers:{"Content-Type":stored.httpMetadata?.contentType || "audio/webm", "Content-Length":String(stored.size)}});
  }
  if (request.method !== "PUT") return reply({error:"Method unavailable."},405);
  const type = request.headers.get("Content-Type") || "";
  if (!AUDIO_TYPE.test(type)) return reply({error:"Unsupported audio format."},415);
  const lengthHeader = request.headers.get("Content-Length");
  const size = Number(lengthHeader ?? request.headers.get("X-Recording-Bytes"));
  if (!Number.isSafeInteger(size) || size <= 0 || size > AUDIO_LIMIT || !request.body) {
    return reply({error:"Invalid recording size (90 MiB maximum for sync)."},413);
  }
  const stored = await env.BUCKET.head(key);
  if (stored) return stored.size === size ? reply({saved:true}) : reply({error:"A different recording already has this ID."},409);
  const options = {httpMetadata:{contentType:type},onlyIf:{etagDoesNotMatch:"*"}};
  if (lengthHeader !== null) {
    await env.BUCKET.put(key, request.body, options);
  } else {
    // R2 needs a known-length stream. Enforce the declared size without buffering the clip.
    const fixed = new FixedLengthStream(size);
    await Promise.all([request.body.pipeTo(fixed.writable),env.BUCKET.put(key,fixed.readable,options)]);
  }
  return reply({saved:true});
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(s=>s.trim()).filter(Boolean);
    if (origin && !allowed.includes(origin)) return decorate(reply({error:"This website origin is not enabled for the sync service."},403),null);
    if (request.method === "OPTIONS") return decorate(new Response(null,{status:204}),origin);
    try {
      const owner = await resolveWorkspace(request,env);
      if (!owner) return decorate(reply({error:"The workspace key is missing or invalid."},401),origin);
      const url = new URL(request.url);
      let response;
      if (url.pathname === "/api/workspace" && request.method === "GET") {
        response = reply({protocol:"cadence-sync-v1",workspace:owner});
      } else if (url.pathname === "/api/records") {
        response = await records(request,env,owner,url);
      } else if (url.pathname.startsWith("/api/audio/")) {
        response = await recording(request,env,owner,url.pathname.slice("/api/audio/".length));
      } else { response = reply({error:"Unknown Cadence service route."},404); }
      return decorate(response,origin);
    } catch { return decorate(reply({error:"Sync storage is unavailable. Keep this device copy and retry."},503),origin); }
  }
};
