// Overheavem's Wiki backend: a free Cloudflare Worker + D1 database.
// Accounts, ranks with editable permissions, pages, history. Setup: see README.md in this folder.
const ID_RE = /^[a-z0-9][a-z0-9/_-]{0,99}$/;
const NAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const RANK_RE = /^[a-z0-9_]{2,20}$/;
const MAX_PAGE = 200000;
const PBKDF2_ITER = 100000;

const PERMS = [
  ["edit", "Edit pages"],
  ["create", "Create pages"],
  ["edit_main", "Edit the main page"],
  ["delete", "Delete pages"],
  ["undo", "Undo changes"],
  ["lock", "Lock pages to a rank"],
  ["notice", "Change the site notice"],
  ["block", "Block users"],
  ["assign", "Change users' ranks"],
  ["ranks", "Edit ranks and permissions"]
];
const ALL = PERMS.map(p => p[0]);
const DEFAULT_RANKS = [
  { key: "member", name: "Member", color: "#6b7280", ord: 1, perms: ["edit", "create"] },
  { key: "moderator", name: "Moderator", color: "#a855f7", ord: 2, perms: ["edit", "create", "delete", "undo", "lock", "block"] },
  { key: "administrator", name: "Administrator", color: "#f97316", ord: 3, perms: ["edit", "create", "edit_main", "delete", "undo", "lock", "notice", "block", "assign"] },
  { key: "bureaucrat", name: "Bureaucrat", color: "#ef4444", ord: 4, perms: ALL }
];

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
async function pwHash(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: PBKDF2_ITER }, key, 256);
  return hex(bits);
}
async function body(req) {
  try { const t = await req.text(); if (t.length > MAX_PAGE + 2000) return null; return JSON.parse(t || "{}"); }
  catch { return null; }
}
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS pages (id TEXT PRIMARY KEY, data TEXT NOT NULL DEFAULT '', deleted INTEGER NOT NULL DEFAULT 0, lock TEXT NOT NULL DEFAULT '', updated INTEGER NOT NULL, by TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS site (k TEXT PRIMARY KEY, v TEXT NOT NULL DEFAULT '')",
  "CREATE TABLE IF NOT EXISTS changes (id INTEGER PRIMARY KEY AUTOINCREMENT, page TEXT NOT NULL, before TEXT, after TEXT, by TEXT NOT NULL DEFAULT '', what TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', t INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS changes_page ON changes(page, id)",
  "CREATE INDEX IF NOT EXISTS changes_by ON changes(by, id)",
  "CREATE TABLE IF NOT EXISTS users (name TEXT PRIMARY KEY COLLATE NOCASE, display TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, rank TEXT NOT NULL DEFAULT 'member', blocked INTEGER NOT NULL DEFAULT 0, block_note TEXT NOT NULL DEFAULT '', edits INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS ranks (key TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL, ord INTEGER NOT NULL, perms TEXT NOT NULL DEFAULT '[]')",
  "CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE, created INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS attempts (ip TEXT NOT NULL, t INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS attempts_ip ON attempts(ip, t)"
];
let ready = false;
async function ensure(env) {
  if (ready) return;
  await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM ranks").first();
  if (!n || !n.n) await env.DB.batch(DEFAULT_RANKS.map(r => env.DB.prepare("INSERT OR IGNORE INTO ranks (key, name, color, ord, perms) VALUES (?, ?, ?, ?, ?)").bind(r.key, r.name, r.color, r.ord, JSON.stringify(r.perms))));
  ready = true;
}

async function rateLimit(env, req, bucket, limit, windowSec = 600) {
  const ip = bucket + (req.headers.get("CF-Connecting-IP") || "local");
  const since = now() - windowSec;
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND t > ?").bind(ip, since).first();
  if (row && row.n >= limit) return false;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO attempts (ip, t) VALUES (?, ?)").bind(ip, now()),
    env.DB.prepare("DELETE FROM attempts WHERE t < ?").bind(now() - 86400)
  ]);
  return true;
}
const owners = env => String(env.OWNERS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
const isOwner = (env, name) => owners(env).includes(String(name).toLowerCase());

async function loadRanks(env) {
  const rows = (await env.DB.prepare("SELECT key, name, color, ord, perms FROM ranks ORDER BY ord").all()).results || [];
  return rows.map(r => {
    let perms = []; try { perms = JSON.parse(r.perms); } catch {}
    if (r.key === "bureaucrat") perms = ALL;
    return { key: r.key, name: r.name, color: r.color, ord: r.ord, perms: perms.filter(p => ALL.includes(p)) };
  });
}
async function actor(env, req) {
  const m = (req.headers.get("Authorization") || "").match(/^Bearer ([0-9a-f]{64})$/);
  if (!m) return null;
  const s = await env.DB.prepare("SELECT name FROM sessions WHERE token = ?").bind(await sha256(m[1])).first();
  if (!s) return null;
  const u = await env.DB.prepare("SELECT name, display, rank, blocked, block_note FROM users WHERE name = ?").bind(s.name).first();
  if (!u) return null;
  const ranks = await loadRanks(env);
  const owner = isOwner(env, u.name);
  const rank = ranks.find(r => r.key === (owner ? "bureaucrat" : u.rank)) || ranks.find(r => r.key === "member") || { key: "member", ord: 1, perms: [] };
  const perms = u.blocked ? [] : rank.perms;
  return { name: u.display, key: u.name, rank: rank.key, ord: rank.ord, perms, blocked: !!u.blocked, blockNote: u.block_note, owner, ranks };
}
const can = (a, p) => !!a && a.perms.includes(p);
async function newSession(env, name) {
  const token = randomHex(32);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sessions (token, name, created) VALUES (?, ?, ?)").bind(await sha256(token), name, now()),
    env.DB.prepare("DELETE FROM sessions WHERE created < ?").bind(now() - 90 * 86400)
  ]);
  return token;
}
async function turnstileOk(env, req, token) {
  if (!env.TURNSTILE_SECRET) return true;
  const fd = new FormData();
  fd.append("secret", env.TURNSTILE_SECRET); fd.append("response", String(token || ""));
  fd.append("remoteip", req.headers.get("CF-Connecting-IP") || "");
  try { const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: fd }); return !!(await r.json()).success; }
  catch { return false; }
}

const stateOf = row => row ? JSON.stringify({ data: row.data, deleted: row.deleted, lock: row.lock }) : null;
const getRow = (env, id) => env.DB.prepare("SELECT id, data, deleted, lock, updated, by FROM pages WHERE id = ?").bind(id).first();
async function setState(env, id, state, by) {
  if (state == null) return env.DB.prepare("DELETE FROM pages WHERE id = ?").bind(id).run();
  return env.DB.prepare("INSERT INTO pages (id, data, deleted, lock, updated, by) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, deleted = excluded.deleted, lock = excluded.lock, updated = excluded.updated, by = excluded.by")
    .bind(id, state.data || "", state.deleted ? 1 : 0, state.lock || "", now(), by).run();
}
async function logChange(env, page, before, after, by, what, summary = "") {
  await env.DB.batch([
    env.DB.prepare("INSERT INTO changes (page, before, after, by, what, summary, t) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(page, before, after, by, what, clip(summary, 300), now()),
    env.DB.prepare("UPDATE users SET edits = edits + 1 WHERE name = ?").bind(by)
  ]);
}
const titleOf = (data, id) => { try { return JSON.parse(data).title || id; } catch { return id; } };
function lockOk(a, row) {
  if (!row || !row.lock) return true;
  const r = a.ranks.find(x => x.key === row.lock);
  return !r || a.ord >= r.ord;
}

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
  if (path === "" || path === "/api") return json({ ok: true, service: "overheavems-wiki", owners: owners(env).length, turnstile: !!env.TURNSTILE_SECRET });
  await ensure(env);

  // ----- public reads -----
  if (path === "/api/pages" && M === "GET") {
    const key = new Request(PAGES_KEY);
    const hit = await caches.default.match(key).catch(() => null);
    if (hit) return new Response(hit.body, hit);
    const rows = (await env.DB.prepare("SELECT id, data, deleted, lock, updated, by FROM pages").all()).results || [];
    const site = Object.fromEntries(((await env.DB.prepare("SELECT k, v FROM site").all()).results || []).map(r => [r.k, r.v]));
    const out = {
      pages: rows.map(r => { let data = null; try { data = r.data ? JSON.parse(r.data) : null; } catch {} return { id: r.id, data, deleted: !!r.deleted, lock: r.lock, updated: r.updated, by: r.by }; }),
      site
    };
    const res = json(out, 200, { "Cache-Control": "public, max-age=20" });
    ctx.waitUntil(caches.default.put(key, res.clone()).catch(() => {}));
    return res;
  }
  if (path === "/api/ranks" && M === "GET") return json({ ranks: await loadRanks(env), perms: PERMS });
  if (path === "/api/stats" && M === "GET") {
    const places = String(url.searchParams.get("places") || "").split(",").filter(x => /^\d{1,20}$/.test(x)).slice(0, 4);
    const key = new Request("https://wiki-cache.internal/api/stats?" + places.join(","));
    const hit = await caches.default.match(key).catch(() => null);
    if (hit) return new Response(hit.body, hit);
    const one = async q => (await env.DB.prepare(q).bind(now() - 30 * 86400).first()) || {};
    const [e, u, act] = await Promise.all([
      one("SELECT COUNT(*) AS n FROM changes WHERE ? > 0"),
      one("SELECT COUNT(*) AS n FROM users WHERE ? > 0"),
      one("SELECT COUNT(DISTINCT by) AS n FROM changes WHERE t > ?")
    ]);
    const players = {};
    await Promise.all(places.map(async pid => {
      try {
        const uv = await (await fetch(`https://apis.roblox.com/universes/v1/places/${pid}/universe`)).json();
        const g = await (await fetch(`https://games.roblox.com/v1/games?universeIds=${uv.universeId}`)).json();
        players[pid] = g.data && g.data[0] ? g.data[0].playing : null;
      } catch { players[pid] = null; }
    }));
    const res = json({ edits: e.n || 0, users: u.n || 0, active: act.n || 0, players }, 200, { "Cache-Control": "public, max-age=60" });
    ctx.waitUntil(caches.default.put(key, res.clone()).catch(() => {}));
    return res;
  }
  if (path === "/api/users" && M === "GET") {
    const rows = (await env.DB.prepare("SELECT display, rank, blocked, edits, created FROM users ORDER BY created").all()).results || [];
    return json({ users: rows.map(u => ({ name: u.display, rank: isOwner(env, u.display) ? "bureaucrat" : u.rank, blocked: !!u.blocked, edits: u.edits, created: u.created, owner: isOwner(env, u.display) })) });
  }
  if (path === "/api/changes" && M === "GET") {
    const page = url.searchParams.get("page"), user = url.searchParams.get("user");
    const before = Number(url.searchParams.get("before")) || 1e15;
    const limit = Math.min(100, Number(url.searchParams.get("limit")) || 50);
    let q;
    if (page) q = env.DB.prepare("SELECT id, page, by, what, summary, t FROM changes WHERE page = ? AND id < ? ORDER BY id DESC LIMIT ?").bind(page, before, limit);
    else if (user) q = env.DB.prepare("SELECT id, page, by, what, summary, t FROM changes WHERE by = ? COLLATE NOCASE AND id < ? ORDER BY id DESC LIMIT ?").bind(user, before, limit);
    else q = env.DB.prepare("SELECT id, page, by, what, summary, t FROM changes WHERE id < ? ORDER BY id DESC LIMIT ?").bind(before, limit);
    return json({ changes: (await q.all()).results || [] });
  }
  const cm = path.match(/^\/api\/changes\/(\d+)$/);
  if (cm && M === "GET") {
    const c = await env.DB.prepare("SELECT * FROM changes WHERE id = ?").bind(+cm[1]).first();
    return c ? json({ change: c }) : err(404, "That change doesn't exist.");
  }

  // ----- accounts -----
  if (path === "/api/register" && M === "POST") {
    const b = await body(req); if (!b) return err(400, "Bad request.");
    const name = String(b.name || "").trim(), pass = String(b.password || "");
    if (!NAME_RE.test(name)) return err(400, "Names are 3–20 letters, numbers or _.");
    if (pass.length < 8 || pass.length > 200) return err(400, "Passwords need at least 8 characters.");
    if (!(await rateLimit(env, req, "r:", 3, 3600))) return err(429, "Too many new accounts from here. Try again later.");
    if (!(await turnstileOk(env, req, b.turnstile))) return err(400, "Please complete the check.");
    if (await env.DB.prepare("SELECT 1 FROM users WHERE name = ?").bind(name).first()) return err(409, "That name is taken.");
    const salt = randomHex(16);
    await env.DB.prepare("INSERT INTO users (name, display, salt, hash, rank, created) VALUES (?, ?, ?, ?, ?, ?)").bind(name, name, salt, await pwHash(pass, salt), isOwner(env, name) ? "bureaucrat" : "member", now()).run();
    return json({ token: await newSession(env, name), name });
  }
  if (path === "/api/login" && M === "POST") {
    if (!(await rateLimit(env, req, "l:", 10))) return err(429, "Too many tries. Wait a few minutes.");
    const b = await body(req); if (!b) return err(400, "Bad request.");
    const u = await env.DB.prepare("SELECT name, display, salt, hash FROM users WHERE name = ?").bind(String(b.name || "").trim()).first();
    const ok = u && sameString(await pwHash(String(b.password || ""), u.salt), u.hash);
    if (!ok) return err(401, "Wrong name or password.");
    return json({ token: await newSession(env, u.name), name: u.display });
  }
  if (path === "/api/logout" && M === "POST") {
    const m = (req.headers.get("Authorization") || "").match(/^Bearer ([0-9a-f]{64})$/);
    if (m) await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(await sha256(m[1])).run();
    return json({ ok: true });
  }

  const a = await actor(env, req);
  if (path === "/api/me" && M === "GET") return json({ user: a ? { name: a.name, rank: a.rank, perms: a.perms, blocked: a.blocked, blockNote: a.blockNote, owner: a.owner } : null });
  if (!a) return err(401, "Sign in first.");
  if (a.blocked) return err(403, "Your account is blocked" + (a.blockNote ? ": " + a.blockNote : "."));
  if (path === "/api/password" && M === "POST") {
    const b = await body(req); if (!b) return err(400, "Bad request.");
    const u = await env.DB.prepare("SELECT salt, hash FROM users WHERE name = ?").bind(a.key).first();
    if (!u || !sameString(await pwHash(String(b.old || ""), u.salt), u.hash)) return err(401, "Your current password is wrong.");
    const pass = String(b.password || ""); if (pass.length < 8) return err(400, "Passwords need at least 8 characters.");
    const salt = randomHex(16);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET salt = ?, hash = ? WHERE name = ?").bind(salt, await pwHash(pass, salt), a.key),
      env.DB.prepare("DELETE FROM sessions WHERE name = ?").bind(a.key)
    ]);
    return json({ token: await newSession(env, a.key) });
  }

  // ----- pages -----
  const pm = path.match(/^\/api\/pages\/(.+?)(\/lock)?$/);
  if (pm) {
    const id = decodeURIComponent(pm[1]).toLowerCase();
    if (!ID_RE.test(id)) return err(400, "Bad page id.");
    const before = await getRow(env, id);
    if (pm[2] && M === "PUT") {
      if (!can(a, "lock")) return err(403, "Your rank can't lock pages.");
      const b = await body(req); const lock = String((b && b.lock) || "");
      if (lock) { const r = a.ranks.find(x => x.key === lock); if (!r) return err(400, "Unknown rank."); if (r.ord > a.ord) return err(403, "You can't lock above your own rank."); }
      if (!lockOk(a, before)) return err(403, "This page is locked above your rank.");
      let data = before ? before.data : "";
      if (!before) { if (!b || !b.data) return err(400, "Bad request."); data = JSON.stringify(b.data); }
      const after = { data, deleted: before ? before.deleted : 0, lock };
      await setState(env, id, after, a.name);
      await logChange(env, id, stateOf(before), JSON.stringify(after), a.name, lock ? "locked" : "unlocked", lock ? "Only " + (a.ranks.find(x => x.key === lock) || {}).name + " and up can edit" : "");
      await purge();
      return json({ ok: true });
    }
    if (pm[2]) return err(404, "Not found.");
    if (!lockOk(a, before)) return err(403, "This page is locked above your rank.");
    if (M === "PUT") {
      const b = await body(req);
      if (!b || !b.data || typeof b.data !== "object" || Array.isArray(b.data)) return err(400, "Bad request.");
      if (typeof b.data.title !== "string" || !b.data.title.trim()) return err(400, "The page needs a title.");
      if (id === "home" && !can(a, "edit_main")) return err(403, "Your rank can't edit the main page.");
      if (b.created && !can(a, "create")) return err(403, "Your rank can't create pages.");
      if (!b.created && !can(a, "edit")) return err(403, "Your rank can't edit pages.");
      const data = JSON.stringify(b.data);
      if (data.length > MAX_PAGE) return err(413, "That page is too big.");
      const after = { data, deleted: 0, lock: before ? before.lock : "" };
      await setState(env, id, after, a.name);
      const what = b.created ? "created" : before && before.deleted ? "restored" : "edited";
      await logChange(env, id, stateOf(before), JSON.stringify(after), a.name, what, b.summary);
      await purge();
      ping(env, ctx, `${a.name} ${what} ${pageLink(env, id, b.data.title.trim())}${b.summary ? ": " + clip(b.summary, 200) : ""}`);
      return json({ ok: true });
    }
    if (M === "DELETE") {
      if (!can(a, "delete")) return err(403, "Your rank can't delete pages.");
      if (id === "home") return err(400, "The main page can't be deleted.");
      if (before && before.deleted) return json({ ok: true });
      const b = await body(req) || {};
      const after = { data: before ? before.data : "", deleted: 1, lock: before ? before.lock : "" };
      await setState(env, id, after, a.name);
      await logChange(env, id, stateOf(before), JSON.stringify(after), a.name, "deleted", b.summary);
      await purge();
      ping(env, ctx, `${a.name} deleted **${titleOf(before && before.data, id)}**`);
      return json({ ok: true });
    }
  }

  const um = path.match(/^\/api\/changes\/(\d+)\/undo$/);
  if (um && M === "POST") {
    if (!can(a, "undo")) return err(403, "Your rank can't undo changes.");
    const c = await env.DB.prepare("SELECT * FROM changes WHERE id = ?").bind(+um[1]).first();
    if (!c) return err(404, "That change doesn't exist.");
    if (c.page.startsWith("_") && c.page !== "_site") return err(400, "Rank, block and permission changes are undone from the Users and Ranks pages.");
    if (c.page === "_site") {
      if (!can(a, "notice")) return err(403, "Your rank can't change the site notice.");
      const cur = await env.DB.prepare("SELECT v FROM site WHERE k = 'notice'").first();
      await env.DB.prepare("INSERT INTO site (k, v) VALUES ('notice', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(c.before || "").run();
      await logChange(env, "_site", cur ? cur.v : "", c.before || "", a.name, "undo", `Undid change #${c.id}`);
    } else {
      const cur = await getRow(env, c.page);
      if (!lockOk(a, cur)) return err(403, "This page is locked above your rank.");
      if (c.page === "home" && !can(a, "edit_main")) return err(403, "Your rank can't edit the main page.");
      const target = c.before ? JSON.parse(c.before) : null;
      await setState(env, c.page, target, a.name);
      await logChange(env, c.page, stateOf(cur), c.before, a.name, "undo", `Undid change #${c.id} by ${c.by}`);
      ping(env, ctx, `${a.name} undid a change to ${pageLink(env, c.page, titleOf(target ? target.data : cur && cur.data, c.page))}`);
    }
    await purge();
    return json({ ok: true });
  }

  if (path === "/api/site" && M === "PUT") {
    if (!can(a, "notice")) return err(403, "Your rank can't change the site notice.");
    const b = await body(req); if (!b) return err(400, "Bad request.");
    for (const [k, max] of [["notice", 2000], ["background", 500]]) {
      if (b[k] === undefined) continue;
      const v = clip(b[k], max);
      if (k === "background" && v && !/^https:\/\//i.test(v)) return err(400, "The background must be an https:// link.");
      const old = await env.DB.prepare("SELECT v FROM site WHERE k = ?").bind(k).first();
      if ((old ? old.v : "") === v) continue;
      await env.DB.prepare("INSERT INTO site (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, v).run();
      if (k === "notice") await logChange(env, "_site", old ? old.v : "", v, a.name, "notice", "Changed the site notice");
      else await logChange(env, "_site/background", null, null, a.name, "background", "Changed the background picture");
    }
    await purge();
    return json({ ok: true });
  }

  // ----- users -----
  const usm = path.match(/^\/api\/users\/([A-Za-z0-9_]{3,20})$/);
  if (usm && M === "PUT") {
    const b = await body(req); if (!b) return err(400, "Bad request.");
    const t = await env.DB.prepare("SELECT name, display, rank FROM users WHERE name = ?").bind(usm[1]).first();
    if (!t) return err(404, "No such user.");
    if (isOwner(env, t.name)) return err(403, "Owner accounts can't be changed.");
    const tr = a.ranks.find(r => r.key === t.rank) || { ord: 1 };
    const above = a.owner || tr.ord < a.ord;
    if (t.name.toLowerCase() === a.key.toLowerCase()) return err(403, "You can't change your own account here.");
    if (b.rank !== undefined) {
      if (!can(a, "assign")) return err(403, "Your rank can't change ranks.");
      const nr = a.ranks.find(r => r.key === b.rank); if (!nr) return err(400, "Unknown rank.");
      if (!above) return err(403, "You can only change people below your rank.");
      if (!(a.owner || nr.ord < a.ord || (nr.ord === a.ord && can(a, "ranks")))) return err(403, "You can't give a rank higher than your own.");
      await env.DB.prepare("UPDATE users SET rank = ? WHERE name = ?").bind(nr.key, t.name).run();
      await logChange(env, "_user/" + t.display, null, null, a.name, "rank", `${t.display} → ${nr.name}`);
    }
    if (b.blocked !== undefined) {
      if (!can(a, "block")) return err(403, "Your rank can't block users.");
      if (!above) return err(403, "You can only block people below your rank.");
      await env.DB.prepare("UPDATE users SET blocked = ?, block_note = ? WHERE name = ?").bind(b.blocked ? 1 : 0, clip(b.note, 200), t.name).run();
      await logChange(env, "_user/" + t.display, null, null, a.name, b.blocked ? "block" : "unblock", b.blocked ? `Blocked ${t.display}${b.note ? ": " + clip(b.note, 150) : ""}` : `Unblocked ${t.display}`);
    }
    return json({ ok: true });
  }

  // ----- ranks -----
  if (path === "/api/ranks" && M === "PUT") {
    if (!can(a, "ranks")) return err(403, "Your rank can't edit ranks.");
    const b = await body(req); if (!b || !Array.isArray(b.ranks) || b.ranks.length > 20) return err(400, "Bad request.");
    const list = b.ranks.map(r => ({ key: String(r.key || "").toLowerCase(), name: clip(r.name, 30).trim(), color: /^#[0-9a-fA-F]{6}$/.test(r.color) ? r.color : "#6b7280", ord: Number(r.ord) || 1, perms: (Array.isArray(r.perms) ? r.perms : []).filter(p => ALL.includes(p)) }));
    if (list.some(r => !RANK_RE.test(r.key) || !r.name)) return err(400, "Each rank needs a name and a key (2–20 lowercase letters, numbers, _).");
    if (new Set(list.map(r => r.key)).size !== list.length) return err(400, "Two ranks share a key.");
    if (!list.find(r => r.key === "member") || !list.find(r => r.key === "bureaucrat")) return err(400, "Member and Bureaucrat can't be removed.");
    const bur = list.find(r => r.key === "bureaucrat"); bur.perms = ALL;
    if (list.some(r => r.key !== "bureaucrat" && r.ord >= bur.ord)) return err(400, "Bureaucrat must stay the highest rank.");
    const old = await loadRanks(env);
    const gone = old.filter(o => !list.find(r => r.key === o.key)).map(o => o.key);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM ranks"),
      ...list.map(r => env.DB.prepare("INSERT INTO ranks (key, name, color, ord, perms) VALUES (?, ?, ?, ?, ?)").bind(r.key, r.name, r.color, r.ord, JSON.stringify(r.perms))),
      ...gone.map(k => env.DB.prepare("UPDATE users SET rank = 'member' WHERE rank = ?").bind(k)),
      ...gone.map(k => env.DB.prepare("UPDATE pages SET lock = '' WHERE lock = ?").bind(k))
    ]);
    await logChange(env, "_ranks", JSON.stringify(old), JSON.stringify(list), a.name, "ranks", "Changed ranks and permissions");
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
