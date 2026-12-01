// Overheavem's Wiki backend: a free Cloudflare Worker + D1 database.
// Stores page edits made in the site's ADMIN panel. Setup: see README.md in this folder.
const ID_RE = /^[a-z0-9][a-z0-9/_-]{0,99}$/;
const MAX_PAGE = 200000;
const AUTH_LIMIT = 10;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400"
};
const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...CORS, ...extra } });
const err = (status, message) => json({ error: message }, status);

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const sha256 = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const randomHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const now = () => Math.floor(Date.now() / 1000);
function sameString(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function body(req) {
  try { const t = await req.text(); if (t.length > MAX_PAGE + 1000) return null; return JSON.parse(t || "{}"); }
  catch { return null; }
}

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS pages (id TEXT PRIMARY KEY, data TEXT NOT NULL DEFAULT '', deleted INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL, by TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS site (k TEXT PRIMARY KEY, v TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS changes (id INTEGER PRIMARY KEY AUTOINCREMENT, page TEXT NOT NULL, before TEXT, after TEXT, by TEXT NOT NULL DEFAULT '', what TEXT NOT NULL DEFAULT '', t INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS changes_page ON changes(page, id)",
  "CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS attempts (ip TEXT NOT NULL, t INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS attempts_ip ON attempts(ip, t)"
];
let ready = false;
async function ensure(env) {
  if (ready) return;
  await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
  ready = true;
}

async function rateLimit(env, req, bucket, limit) {
  const ip = bucket + (req.headers.get("CF-Connecting-IP") || "local");
  const since = now() - 600;
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND t > ?").bind(ip, since).first();
  if (row && row.n >= limit) return false;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO attempts (ip, t) VALUES (?, ?)").bind(ip, now()),
    env.DB.prepare("DELETE FROM attempts WHERE t < ?").bind(since)
  ]);
  return true;
}
const adminKeys = env => String(env.ADMIN_KEYS || "").split(",").map(x => x.trim()).filter(x => x.includes("="))
  .map(x => { const i = x.indexOf("="); return [x.slice(0, i).trim(), x.slice(i + 1)]; }).filter(([n, p]) => n && p.length >= 8);
async function newSession(env, name) {
  const token = randomHex(32);
  await env.DB.prepare("INSERT INTO sessions (token, name, created) VALUES (?, ?, ?)").bind(await sha256(token), name, now()).run();
  return token;
}
async function whoami(env, req) {
  const m = (req.headers.get("Authorization") || "").match(/^Bearer ([0-9a-f]{64})$/);
  if (!m) return null;
  const s = await env.DB.prepare("SELECT name FROM sessions WHERE token = ?").bind(await sha256(m[1])).first();
  if (!s) return null;
  // Still an admin? (Removing someone from ADMIN_KEYS signs them out.)
  return adminKeys(env).some(([n]) => n.toLowerCase() === s.name.toLowerCase()) ? s.name : null;
}

// A row's state, as stored in the change log: null = no server row (the built-in page shows).
const stateOf = row => row ? JSON.stringify({ data: row.data, deleted: row.deleted }) : null;
async function getRow(env, id) {
  return env.DB.prepare("SELECT id, data, deleted, updated, by FROM pages WHERE id = ?").bind(id).first();
}
async function setState(env, id, state, by) {
  if (state == null) return env.DB.prepare("DELETE FROM pages WHERE id = ?").bind(id).run();
  return env.DB.prepare("INSERT INTO pages (id, data, deleted, updated, by) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, deleted = excluded.deleted, updated = excluded.updated, by = excluded.by")
    .bind(id, state.data || "", state.deleted ? 1 : 0, now(), by).run();
}
async function logChange(env, page, before, after, by, what) {
  await env.DB.prepare("INSERT INTO changes (page, before, after, by, what, t) VALUES (?, ?, ?, ?, ?, ?)").bind(page, before, after, by, what, now()).run();
}
const titleOf = (data, id) => { try { return JSON.parse(data).title || id; } catch { return id; } };

function ping(env, ctx, text) {
  if (!env.DISCORD_WEBHOOK) return;
  ctx.waitUntil(fetch(env.DISCORD_WEBHOOK, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: text.slice(0, 1900), allowed_mentions: { parse: [] } })
  }).catch(() => {}));
}
const pageLink = (env, id, title) => {
  const base = String(env.SITE_URL || "").replace(/\/+$/, "");
  return base ? `[${title}](<${base}/#/${id}>)` : `**${title}**`;
};

const PAGES_KEY = "https://wiki-cache.internal/api/pages";
async function purge() { try { await caches.default.delete(new Request(PAGES_KEY)); } catch {} }

async function route(req, env, ctx) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "");
  const M = req.method;
  if (M === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (path === "" || path === "/api") return json({ ok: true, service: "overheavems-wiki", admins: adminKeys(env).length });

  await ensure(env);

  if (path === "/api/pages" && M === "GET") {
    const key = new Request(PAGES_KEY);
    const hit = await caches.default.match(key).catch(() => null);
    if (hit) return new Response(hit.body, hit);
    const rows = (await env.DB.prepare("SELECT id, data, deleted, updated, by FROM pages").all()).results || [];
    const site = Object.fromEntries(((await env.DB.prepare("SELECT k, v FROM site").all()).results || []).map(r => [r.k, r.v]));
    const out = {
      pages: rows.map(r => {
        let data = null; try { data = r.data ? JSON.parse(r.data) : null; } catch {}
        return { id: r.id, data, deleted: !!r.deleted, updated: r.updated, by: r.by };
      }),
      site
    };
    const res = json(out, 200, { "Cache-Control": "public, max-age=20" });
    ctx.waitUntil(caches.default.put(key, res.clone()).catch(() => {}));
    return res;
  }

  if (path === "/api/admin/login" && M === "POST") {
    if (!(await rateLimit(env, req, "a:", AUTH_LIMIT))) return err(429, "Too many tries. Wait a few minutes.");
    const b = await body(req); if (!b) return err(400, "Bad request.");
    const name = String(b.name || "").trim(), pass = String(b.password || "");
    const hit = adminKeys(env).find(([n]) => n.toLowerCase() === name.toLowerCase());
    const ok = hit && sameString(await sha256("pw:" + pass), await sha256("pw:" + hit[1]));
    if (!ok) return err(401, "Wrong name or password.");
    await env.DB.prepare("DELETE FROM sessions WHERE created < ?").bind(now() - 60 * 86400).run();
    return json({ token: await newSession(env, hit[0]), name: hit[0] });
  }
  if (path === "/api/logout" && M === "POST") {
    const m = (req.headers.get("Authorization") || "").match(/^Bearer ([0-9a-f]{64})$/);
    if (m) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(await sha256(m[1])).run();
    return json({ ok: true });
  }

  if (!path.startsWith("/api/admin/")) return err(404, "Not found.");
  const who = await whoami(env, req);
  if (path === "/api/admin/check") return json({ admin: !!who, name: who || "" });
  if (!who) return err(401, "Sign in again.");

  const pm = path.match(/^\/api\/admin\/pages\/(.+)$/);
  if (pm) {
    const id = decodeURIComponent(pm[1]).toLowerCase();
    if (!ID_RE.test(id)) return err(400, "Bad page id.");
    const before = await getRow(env, id);
    if (M === "PUT") {
      const b = await body(req);
      if (!b || !b.data || typeof b.data !== "object" || Array.isArray(b.data)) return err(400, "Bad request.");
      if (typeof b.data.title !== "string" || !b.data.title.trim()) return err(400, "The page needs a title.");
      const data = JSON.stringify(b.data);
      if (data.length > MAX_PAGE) return err(413, "That page is too big.");
      const after = { data, deleted: 0 };
      await setState(env, id, after, who);
      const what = b.created ? "created" : before && before.deleted ? "restored" : "edited";
      await logChange(env, id, stateOf(before), JSON.stringify(after), who, what);
      await purge();
      ping(env, ctx, `${who} ${what} ${pageLink(env, id, b.data.title.trim())}`);
      return json({ ok: true });
    }
    if (M === "DELETE") {
      if (before && before.deleted) return json({ ok: true });
      const after = { data: before ? before.data : "", deleted: 1 };
      await setState(env, id, after, who);
      await logChange(env, id, stateOf(before), JSON.stringify(after), who, "deleted");
      await purge();
      ping(env, ctx, `${who} deleted **${titleOf(before && before.data, id)}**`);
      return json({ ok: true });
    }
  }

  if (path === "/api/admin/site" && M === "PUT") {
    const b = await body(req); if (!b) return err(400, "Bad request.");
    const notice = String(b.notice || "").slice(0, 2000);
    const old = await env.DB.prepare("SELECT v FROM site WHERE k = 'notice'").first();
    await env.DB.prepare("INSERT INTO site (k, v) VALUES ('notice', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(notice).run();
    await logChange(env, "_site", old ? old.v : "", notice, who, "changed the site notice");
    await purge();
    return json({ ok: true });
  }

  if (path === "/api/admin/changes" && M === "GET") {
    const page = url.searchParams.get("page");
    const q = page
      ? env.DB.prepare("SELECT id, page, by, what, t FROM changes WHERE page = ? ORDER BY id DESC LIMIT 50").bind(page)
      : env.DB.prepare("SELECT id, page, by, what, t FROM changes ORDER BY id DESC LIMIT 60");
    return json({ changes: (await q.all()).results || [] });
  }
  const um = path.match(/^\/api\/admin\/changes\/(\d+)\/undo$/);
  if (um && M === "POST") {
    const c = await env.DB.prepare("SELECT * FROM changes WHERE id = ?").bind(+um[1]).first();
    if (!c) return err(404, "That change doesn't exist.");
    if (c.page === "_site") {
      const cur = await env.DB.prepare("SELECT v FROM site WHERE k = 'notice'").first();
      await env.DB.prepare("INSERT INTO site (k, v) VALUES ('notice', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(c.before || "").run();
      await logChange(env, "_site", cur ? cur.v : "", c.before || "", who, `undid change #${c.id}`);
    } else {
      const cur = await getRow(env, c.page);
      const target = c.before ? JSON.parse(c.before) : null;
      await setState(env, c.page, target, who);
      await logChange(env, c.page, stateOf(cur), c.before, who, `undid change #${c.id}`);
      ping(env, ctx, `${who} undid a change to ${pageLink(env, c.page, titleOf(target ? target.data : cur && cur.data, c.page))}`);
    }
    await purge();
    return json({ ok: true });
  }

  return err(404, "Not found.");
}

export default {
  async fetch(req, env, ctx) {
    try { return await route(req, env, ctx); }
    catch (e) { return err(500, "Server error: " + (e && e.message || e)); }
  }
};
