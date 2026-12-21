// 网站本体是静态文件（public/）。这个小程序只处理 /r2-archive/ 路径：
// 把网站资料里已有的微博原图，从微博图床存进 R2（bucket: jwjw）。
// 只接受 public/data/posts.json 里列出的图片，避免被拿来存别的东西。

let allow = null, allowAt = 0;

async function loadAllow(env, request) {
  if (allow && Date.now() - allowAt < 60_000) return allow;
  const res = await env.ASSETS.fetch(new URL("/data/posts.json", request.url));
  const data = await res.json();
  const map = new Map();
  for (const p of data.posts) {
    for (const q of [p, p.rt].filter(Boolean)) {
      for (const x of q.pics || []) { if (x.orig && !x.nolink) map.set(x.src, x.orig); if (x.custom) map.set(x.src, "custom"); if (x.vsrc) map.set(x.vsrc.replace(/^https:\/\/[^/]+\/r2-video\//, "video/"), "custom"); if (x.live) map.set(x.live.replace(/\.mp4$/, ".mov"), "custom"); }
      if (q.video && q.video.coverOrig) map.set(q.video.cover, q.video.coverOrig);
    }
  }
  allow = map; allowAt = Date.now();
  return map;
}

// 暂存区：浏览器把抓到的资料传上来，Claude 再取走整理。只有 10 个固定位置、每个最多 90 MB。
const CORS = {"Access-Control-Allow-Origin": "https://weibo.com", "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Access-Control-Max-Age": "86400"};
const STAGING_ORIGINS = ["https://weibo.com", "https://weiboshu.com", "https://m.weibo.cn", "https://s.weibo.com", "https://www.instagram.com"];

// IG 原图：存到 R2 的 ig/<贴文代码>_<序号>.jpg（或 ig/avatar.jpg）。
// POST {url,key}：worker 从 IG 图床抓；抓不到时浏览器可改用 PUT ?key=... 直接上传图片本身。
// GET /r2-ig/<档名>：取回（Claude 做压缩图用）。
const IG_KEY = /^ig\/(video\/[A-Za-z0-9_-]{1,80}\.mp4|[A-Za-z0-9_-]{1,80}\.(jpg|webp|png))$/;
const VMAX = 100 * 1024 * 1024;
const IG_HOST = /(^|\.)(cdninstagram\.com|fbcdn\.net)$/;
const isImg = b => { const u = new Uint8Array(b.slice(0, 12)); return (u[0] === 0xff && u[1] === 0xd8) || (u[0] === 0x89 && u[1] === 0x50) || (u[8] === 0x57 && u[9] === 0x45 && u[10] === 0x42 && u[11] === 0x50) || (u[4] === 0x66 && u[5] === 0x74 && u[6] === 0x79 && u[7] === 0x70); };
const ctOf = k => k.endsWith(".mp4") ? "video/mp4" : k.endsWith(".webp") ? "image/webp" : k.endsWith(".png") ? "image/png" : "image/jpeg";
async function igArchive(request, env, url) {
  const o = request.headers.get("Origin"), C = {...CORS, "Access-Control-Allow-Origin": STAGING_ORIGINS.includes(o) ? o : "https://www.instagram.com"};
  if (request.method === "OPTIONS") return new Response(null, {status: 204, headers: C});
  const res = await igInner(request, env, url);
  const h = new Headers(res.headers); for (const [k, v] of Object.entries(C)) h.set(k, v);
  return new Response(res.body, {status: res.status, headers: h});
}
async function igInner(request, env, url) {
  if (request.method === "GET") {
    const key = "ig/" + decodeURIComponent(url.pathname.slice("/r2-ig/".length));
    if (!IG_KEY.test(key)) return json({error: "bad key"}, 400);
    const obj = await env.BUCKET.get(key);
    if (!obj) return json({key, status: "missing"}, 404);
    return new Response(obj.body, {headers: {"content-type": ctOf(key), "cache-control": "no-store"}});
  }
  if (request.method === "PUT") {
    const key = url.searchParams.get("key") || "";
    if (!IG_KEY.test(key)) return json({error: "bad key"}, 400);
    const body = await request.arrayBuffer();
    if (body.byteLength < 500 || body.byteLength > (key.endsWith(".mp4") ? VMAX : 30 * 1024 * 1024) || !isImg(body)) return json({key, status: "bad-image"}, 400);
    await env.BUCKET.put(key, body, {httpMetadata: {contentType: ctOf(key)}});
    return json({key, status: "saved", size: body.byteLength});
  }
  if (request.method !== "POST") return json({error: "method"}, 405);
  const {url: src, key, force} = await request.json().catch(() => ({}));
  if (!IG_KEY.test(key || "")) return json({error: "bad key"}, 400);
  let u; try { u = new URL(src); } catch { return json({key, error: "bad url"}, 400); }
  if (u.protocol !== "https:" || !IG_HOST.test(u.hostname)) return json({key, error: "not instagram image"}, 403);
  if (!force) { const head = await env.BUCKET.head(key); if (head) return json({key, status: "exists", size: head.size}); }
  const up = await fetch(u.toString(), {headers: {"Referer": "https://www.instagram.com/", "User-Agent": "Mozilla/5.0"}});
  if (!up.ok) return json({key, status: "fetch-failed", code: up.status}, 502);
  if (key.endsWith(".mp4")) {
    // 影片：不整个读进记忆体，直接串流存进 R2
    const len = +(up.headers.get("content-length") || 0), ct = up.headers.get("content-type") || "";
    if (!/^video\//.test(ct) || !len || len > VMAX) return json({key, status: "bad-video", ct, size: len}, 502);
    await env.BUCKET.put(key, up.body, {httpMetadata: {contentType: "video/mp4"}});
    return json({key, status: "saved", size: len});
  }
  const body = await up.arrayBuffer();
  if (body.byteLength < 500 || body.byteLength > 30 * 1024 * 1024 || !isImg(body)) return json({key, status: "bad-image", size: body.byteLength}, 502);
  await env.BUCKET.put(key, body, {httpMetadata: {contentType: ctOf(key)}});
  return json({key, status: "saved", size: body.byteLength});
}
async function staging(request, env, url) {
  const o = request.headers.get("Origin"), C = {...CORS, "Access-Control-Allow-Origin": STAGING_ORIGINS.includes(o) ? o : CORS["Access-Control-Allow-Origin"]};
  if (request.method === "OPTIONS") return new Response(null, {status: 204, headers: C});
  const res = await stagingInner(request, env, url);
  const h = new Headers(res.headers); for (const [k, v] of Object.entries(C)) h.set(k, v);
  return new Response(res.body, {status: res.status, headers: h});
}
async function stagingInner(request, env, url) {
  const slot = url.pathname.slice("/staging/".length);
  if (!/^[0-9]$/.test(slot)) return json({error: "slot must be 0-9"}, 400);
  const key = "staging/" + slot;
  if (request.method === "PUT" || request.method === "POST") {
    const len = +(request.headers.get("content-length") || 0);
    if (len > 90 * 1024 * 1024) return json({error: "too large"}, 413);
    const body = await request.arrayBuffer();
    if (body.byteLength > 90 * 1024 * 1024) return json({error: "too large"}, 413);
    await env.BUCKET.put(key, body, {httpMetadata: {contentType: "application/octet-stream"}, customMetadata: {at: new Date().toISOString()}});
    return json({slot, status: "stored", size: body.byteLength});
  }
  if (request.method === "GET") {
    const obj = await env.BUCKET.get(key);
    if (!obj) return json({slot, status: "empty"}, 404);
    return new Response(obj.body, {headers: {"content-type": "application/octet-stream", "cache-control": "no-store", "x-stored-at": (obj.customMetadata || {}).at || ""}});
  }
  if (request.method === "DELETE") { await env.BUCKET.delete(key); return json({slot, status: "deleted"}); }
  return json({error: "method"}, 405);
}


// Live 图的动态部分：只接受微博 livephoto 播放链接，存到 R2 的 live/<fid>.mov。
async function liveArchive(request, env) {
  if (request.method === "OPTIONS") return new Response(null, {status: 204, headers: CORS});
  const out = await liveInner(request, env);
  const h = new Headers(out.headers); for (const [k, v] of Object.entries(CORS)) h.set(k, v);
  return new Response(out.body, {status: out.status, headers: h});
}
// 直接上传 Live 原档（备份用）：PUT /r2-live-file/<fid>.mov，需要 header X-Upload-Token（Cloudflare secret LIVE_UPLOAD_TOKEN）
async function liveFile(request, env) {
  const o = request.headers.get("Origin") || "";
  const C = {"Access-Control-Allow-Origin": STAGING_ORIGINS.includes(o) ? o : "https://weibo.com", "Access-Control-Allow-Methods": "PUT, GET, OPTIONS", "Access-Control-Allow-Headers": "content-type, x-upload-token"};
  const r = (obj, status = 200) => new Response(JSON.stringify(obj), {status, headers: {...C, "content-type": "application/json; charset=utf-8", "cache-control": "no-store"}});
  if (request.method === "OPTIONS") return new Response(null, {status: 204, headers: C});
  if (request.method !== "PUT") return r({error: "use PUT"}, 405);
  if (!env.LIVE_UPLOAD_TOKEN) return r({error: "upload disabled"}, 503);
  if (request.headers.get("x-upload-token") !== env.LIVE_UPLOAD_TOKEN) return r({error: "unauthorized"}, 401);
  const m = new URL(request.url).pathname.match(/^\/r2-live-file\/([A-Za-z0-9]+)\.mov$/);
  if (!m) return r({error: "bad key"}, 400);
  const len = +(request.headers.get("content-length") || 0);
  if (len > 50 * 1024 * 1024) return r({error: "too large"}, 413);
  const body = await request.arrayBuffer();
  if (body.byteLength < 1000 || body.byteLength > 50 * 1024 * 1024) return r({error: "bad size", size: body.byteLength}, 400);
  const key = "live/" + m[1] + ".mov";
  await env.BUCKET.put(key, body, {httpMetadata: {contentType: "video/quicktime", cacheControl: "public, max-age=31536000"}});
  return r({key, status: "saved", size: body.byteLength});
}

async function liveInner(request, env) {
  if (request.method !== "POST") return json({error: "use POST"}, 405);
  const {url} = await request.json().catch(() => ({}));
  let u; try { u = new URL(url); } catch { return json({error: "bad url"}, 400); }
  if (u.hostname !== "video.weibo.com" || u.pathname !== "/media/play") return json({error: "not livephoto"}, 403);
  const inner = u.searchParams.get("livephoto") || "";
  const m = inner.match(/^https:\/\/(?:us|livephoto\.us)\.sinaimg\.cn\/([A-Za-z0-9]+)\.mov$/);
  if (!m) return json({error: "not livephoto"}, 403);
  const key = "live/" + m[1] + ".mov";
  const head = await env.BUCKET.head(key);
  if (head) return json({key, status: "exists", size: head.size});
  const up = await fetch(u.toString(), {headers: {"Referer": "https://weibo.com/", "User-Agent": "Mozilla/5.0"}});
  if (!up.ok) return json({key, status: "fetch-failed", code: up.status}, 502);
  const body = await up.arrayBuffer();
  if (body.byteLength < 1000 || body.byteLength > 50 * 1024 * 1024) return json({key, status: "bad-size", size: body.byteLength}, 502);
  await env.BUCKET.put(key, body, {httpMetadata: {contentType: "video/quicktime", cacheControl: "public, max-age=31536000"}});
  return json({key, status: "saved", size: body.byteLength});
}

// 用量：统计 R2 里的文件总大小，给每周检查免费额度用。
async function usage(env) {
  let cursor, bytes = 0, objects = 0;
  do {
    const r = await env.BUCKET.list({cursor, limit: 1000});
    for (const o of r.objects) { bytes += o.size; objects++; }
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  const freeBytes = 10 * 1024 ** 3;
  return json({objects, bytes, gb: +(bytes / 1024 ** 3).toFixed(3), freeGb: 10, percent: +(bytes / freeBytes * 100).toFixed(1), at: new Date().toISOString()});
}

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {status, headers: {"content-type": "application/json; charset=utf-8", "cache-control": "no-store"}});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/staging/")) return staging(request, env, url);
    if (url.pathname === "/usage") return usage(env);
    if (url.pathname === "/r2-ig" || url.pathname.startsWith("/r2-ig/")) return igArchive(request, env, url);
    if (url.pathname.startsWith("/r2-live-file/")) return liveFile(request, env);
    if (url.pathname === "/r2-live") return liveArchive(request, env);
    // 用户上传的替换原图／影片／Live 原档：先 PUT 到暂存区，再搬到 posts.json 白名单内的路径（custom 图、vsrc 影片、live 栏位对应的 live/<fid>.mov）。
    if (url.pathname === "/r2-promote" && request.method === "POST") {
      const slot = url.searchParams.get("slot") || "", key = url.searchParams.get("key") || "";
      if (!/^[0-9]$/.test(slot)) return json({error: "slot"}, 400);
      const map = await loadAllow(env, request);
      if (map.get(key) !== "custom") return json({key, status: "not-allowed"}, 403);
      const obj = await env.BUCKET.get("staging/" + slot);
      if (!obj) return json({status: "staging-empty"}, 404);
      const ct = key.endsWith(".mov") ? "video/quicktime" : key.endsWith(".mp4") ? "video/mp4" : key.endsWith(".webp") ? "image/webp" : key.endsWith(".png") ? "image/png" : "image/jpeg";
      await env.BUCKET.put(key, obj.body, {httpMetadata: {contentType: ct}});
      await env.BUCKET.delete("staging/" + slot);
      return json({key, status: "saved"});
    }
    if (url.pathname.startsWith("/r2-video/") && request.method === "GET") {
      const key = "video/" + url.pathname.slice("/r2-video/".length);
      if (!/^video\/[A-Za-z0-9]+\.mp4$/.test(key)) return json({error: "bad key"}, 400);
      const obj = await env.BUCKET.get(key);
      if (!obj) return json({key, status: "missing"}, 404);
      return new Response(obj.body, {headers: {"content-type": "video/mp4"}});
    }
    if (url.pathname.startsWith("/r2-live/") && request.method === "GET") {
      const key = "live/" + url.pathname.slice("/r2-live/".length);
      if (!/^live\/[A-Za-z0-9]+\.mov$/.test(key)) return json({error: "bad key"}, 400);
      const obj = await env.BUCKET.get(key);
      if (!obj) return json({key, status: "missing"}, 404);
      return new Response(obj.body, {headers: {"content-type": "video/quicktime"}});
    }
    if (!url.pathname.startsWith("/r2-archive/")) return env.ASSETS.fetch(request);
    if (request.method !== "POST") return json({error: "use POST"}, 405);
    const key = decodeURIComponent(url.pathname.slice("/r2-archive/".length));
    const map = await loadAllow(env, request);
    const src = map.get(key);
    if (!src) return json({key, status: "not-allowed"}, 403);
    const head = await env.BUCKET.head(key);
    if (head) return json({key, status: "exists", size: head.size});
    const up = await fetch(src.replace(/^http:/, "https:"), {headers: {"Referer": "https://weibo.com/", "User-Agent": "Mozilla/5.0"}});
    if (!up.ok) return json({key, status: "fetch-failed", code: up.status}, 502);
    const body = await up.arrayBuffer();
    await env.BUCKET.put(key, body, {httpMetadata: {contentType: up.headers.get("content-type") || "image/jpeg"}});
    return json({key, status: "saved", size: body.byteLength});
  }
};
