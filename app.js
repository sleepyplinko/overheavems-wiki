// Overheavem's Wiki: site code (router, page renderer, search, admin panel).
(() => {
"use strict";

const API = String((typeof WIKI_CLOUD !== "undefined" && WIKI_CLOUD.api) || "").replace(/\/+$/, "");
const GAMES = WIKI_GAMES;
const FALLBACK = "images/FallbackPlaceholder.jpg";
const RANKS = { bureaucrat: "#ef4444", administrator: "#f97316", admin: "#f97316", moderator: "#a855f7" };
const PAGE_DEFAULTS = { game: "wiki", type: "article", section: "", order: 50, image: "", accent: "", intro: "", body: "", hidden: false };
const LIST_KEYS = ["info", "passives", "moves", "combos", "ultimates", "variants"];

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slug = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const gameById = id => GAMES.find(g => g.id === id) || GAMES[GAMES.length - 1];
const fmtDate = t => t ? new Date(t * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "";

// ---------- data ----------
const seed = new Map(WIKI_PAGES.map(p => [p.id, p]));
let server = new Map();          // id -> { data, deleted, updated, by }
let site = { notice: "" };
let pages = new Map();
let admin = store.get("ow_admin"); // { token, name }

function normalize(p, id) {
  const out = Object.assign({}, PAGE_DEFAULTS, p || {});
  out.id = id == null ? out.id : id;
  out.order = Number(out.order) || 0;
  LIST_KEYS.forEach(k => { out[k] = Array.isArray(out[k]) ? out[k].map(x => Object.assign({}, x)) : []; });
  return out;
}
function rebuild() {
  pages = new Map();
  for (const [id, p] of seed) pages.set(id, normalize(p, id));
  for (const [id, r] of server) {
    if (r.deleted) pages.delete(id);
    else if (r.data) pages.set(id, normalize(r.data, id));
  }
}
function applyServer(j) {
  server = new Map((j.pages || []).map(r => [r.id, r]));
  site = Object.assign({ notice: "" }, j.site || {});
  rebuild();
}

async function api(path, opts = {}) {
  if (!API) throw new Error("The backend isn't set up yet (config.js).");
  const headers = { "Content-Type": "application/json" };
  if (admin && admin.token) headers.Authorization = "Bearer " + admin.token;
  let res;
  try { res = await fetch(API + path, { method: opts.method || "GET", headers, body: opts.body ? JSON.stringify(opts.body) : undefined, cache: "no-store" }); }
  catch { throw new Error("Couldn't reach the server."); }
  let j = {}; try { j = await res.json(); } catch {}
  if (!res.ok) {
    if (res.status === 401 && admin && path.startsWith("/api/admin/")) signOutLocal();
    throw new Error(j.error || "Server error (" + res.status + ").");
  }
  return j;
}
async function loadServer(fresh) {
  if (!API) return;
  try {
    const j = await api("/api/pages" + (fresh ? "?t=" + Date.now() : ""));
    applyServer(j); store.set("ow_cache", j);
  } catch (e) { console.warn("[wiki]", e.message); }
}

// ---------- markdown ----------
const attr = esc;
function imgUrl(u) {
  u = String(u || "").trim();
  if (!u || u === "FallbackPlaceholder.jpg") return FALLBACK;
  if (/^(https?:)?\/\//i.test(u) || u.startsWith("images/") || u.startsWith("data:image/")) return u;
  if (!u.includes("/")) return "images/" + u;
  return u;
}
function findPage(target) {
  const t = String(target || "").trim().replace(/^#\//, "");
  if (pages.has(t)) return t;
  const low = t.toLowerCase();
  for (const [id, p] of pages) if (p.title.toLowerCase() === low) return id;
  const s = slug(t);
  for (const [id] of pages) if (id.split("/").pop() === s) return id;
  return null;
}
function wikiLink(target, label) {
  const id = findPage(target);
  const p = id && pages.get(id);
  const text = label || esc(p ? p.title : target);
  if (!id) return `<a class="missing" href="#/${attr(slug(target) || target)}" title="This page doesn't exist yet">${text}</a>`;
  return `<a href="#/${attr(id)}">${text}</a>`;
}
function rank(r) {
  const c = RANKS[String(r).trim().toLowerCase()] || "#aaaaaa";
  return `<span class="rank" style="color:${c}">${esc(r.trim())}</span>`;
}
function inline(s) {
  const keep = [];
  const hold = h => { keep.push(h); return "\u0000" + (keep.length - 1) + "\u0000"; };
  s = String(s);
  s = s.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`));
  s = s.replace(/\{\{\s*rank\s*\|\s*([^}|]+?)\s*\}\}/gi, (_, r) => hold(rank(r)));
  s = s.replace(/\{\{\s*colou?r\s*\|\s*(#[0-9a-fA-F]{3,8}|[a-zA-Z]+)\s*\|([^}]*)\}\}/g, (_, c, t) => `<span style="color:${c}">${t}</span>`);
  s = s.replace(/!\[([^\]]*)\]\(\s*([^)\s]*)\s*(?:(\d+))?\s*\)/g, (_, a, u, w) => hold(`<img src="${attr(imgUrl(u))}" alt="${attr(a)}"${w ? ` width="${w}"` : ""} loading="lazy">`));
  s = s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t, l) => hold(wikiLink(t, l)));
  s = s.replace(/\[([^\]]+)\]\(\s*([^)\s]+)\s*\)/g, (_, t, u) => {
    const id = !/^(https?:|mailto:|#|\/)/i.test(u) && findPage(u);
    const href = id ? "#/" + id : u;
    const ext = /^https?:/i.test(u);
    return hold(`<a href="${attr(href)}"${ext ? ' target="_blank" rel="noopener"' : ""}>`) + t + hold("</a>");
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<i>$2</i>");
  s = s.replace(/~~([^~]+)~~/g, "<s>$1</s>");
  s = s.replace(/PLACEHOLDER:([^<\u0000\n]*)/g, '<span class="ph">PLACEHOLDER:$1</span>');
  s = s.replace(/(^|[\s(>|])___(?=$|[\s.,;:)<|])/g, '$1<span class="ph">___</span>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]);
}

const isBlockStart = l => /^(:::|```|#{1,4}\s|>|\||\s*([-*]|\d+\.)\s+|<\/?[a-zA-Z])/.test(l) || /^(-{3,}|\*{3,})\s*$/.test(l);
function blocks(src) {
  const lines = String(src || "").replace(/\r\n?/g, "\n").split("\n");
  let out = "", i = 0, m;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if ((m = l.match(/^:::\s*([a-zA-Z]+)\s*(.*)$/))) {
      let depth = 1, j = i + 1; const inner = [];
      for (; j < lines.length; j++) {
        const t = lines[j];
        if (/^:::\s*[a-zA-Z]+/.test(t)) depth++;
        else if (/^:::\s*$/.test(t) && --depth === 0) break;
        inner.push(t);
      }
      out += directive(m[1].toLowerCase(), m[2].trim(), inner.join("\n"));
      i = j + 1; continue;
    }
    if (l.startsWith("```")) {
      let j = i + 1; const code = [];
      while (j < lines.length && !lines[j].startsWith("```")) code.push(lines[j++]);
      out += `<pre><code>${esc(code.join("\n"))}</code></pre>`; i = j + 1; continue;
    }
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
      const n = Math.min(4, Math.max(2, m[1].length));
      out += `<h${n} id="${attr(slug(m[2].replace(/<[^>]*>/g, "")))}">${inline(m[2])}</h${n}>`; i++; continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out += "<hr>"; i++; continue; }
    if (l.startsWith(">")) {
      const q = []; while (i < lines.length && lines[i].startsWith(">")) q.push(lines[i++].replace(/^>\s?/, ""));
      out += `<blockquote>${blocks(q.join("\n"))}</blockquote>`; continue;
    }
    if (l.trim().startsWith("|") && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const row = r => r.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, "|"));
      const head = row(l); i += 2;
      let h = "<table><thead><tr>" + head.map(c => `<th>${inline(c)}</th>`).join("") + "</tr></thead><tbody>";
      while (i < lines.length && lines[i].trim().startsWith("|")) h += "<tr>" + row(lines[i++]).map(c => `<td>${inline(c)}</td>`).join("") + "</tr>";
      out += h + "</tbody></table>"; continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const items = [];
      while (i < lines.length && (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) items.push(lines[i++]);
      out += list(items); continue;
    }
    if (/^<\/?[a-zA-Z]/.test(l)) {
      const h = []; while (i < lines.length && lines[i].trim()) { const x = lines[i++]; h.push(/^\s*</.test(x) ? x : inline(x)); }
      out += h.join("\n"); continue;
    }
    const p = [l]; i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) p.push(lines[i++]);
    out += `<p>${inline(p.join("<br>"))}</p>`;
  }
  return out;
}
function list(lines) {
  const indent = l => l.match(/^\s*/)[0].length;
  const base = indent(lines[0]);
  const ordered = /^\s*\d+\./.test(lines[0]);
  let h = ordered ? "<ol>" : "<ul>", i = 0;
  while (i < lines.length) {
    const text = lines[i].replace(/^\s*([-*]|\d+\.)\s+/, "").trim(); i++;
    const sub = [];
    while (i < lines.length && indent(lines[i]) > base) sub.push(lines[i++]);
    h += `<li>${inline(text)}${sub.length ? (/^\s*([-*]|\d+\.)\s+/.test(sub[0]) ? list(sub) : " " + inline(sub.map(s => s.trim()).join(" "))) : ""}</li>`;
  }
  return h + (ordered ? "</ol>" : "</ul>");
}
function directive(kind, arg, inner) {
  if (kind === "grid") {
    const parts = inner.split(/^###\s+/m);
    const pre = parts.shift();
    return blocks(pre) + `<div class="grid2">` + parts.map(part => {
      const nl = part.indexOf("\n"); const title = nl < 0 ? part : part.slice(0, nl); const rest = nl < 0 ? "" : part.slice(nl + 1);
      return `<div class="box"><div class="box-title">${inline(title.trim())}</div>${blocks(rest)}</div>`;
    }).join("") + `</div>`;
  }
  if (kind === "cards") {
    const items = inner.split("\n").map(l => l.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]\s*(\S+)?/)).filter(Boolean);
    const withImg = items.some(([, t, , img]) => img || (findPage(t) && pages.get(findPage(t)).image));
    return `<div class="cards${withImg ? "" : " text"}">` + items.map(([, t, l, img]) => {
      const id = findPage(t); const p = id && pages.get(id);
      const src = img || (p && p.image);
      return `<a class="card" href="#/${attr(id || slug(t))}"${id ? "" : ' style="color:var(--bad)"'}>${withImg ? `<img src="${attr(imgUrl(src))}" alt="" loading="lazy">` : ""}<span>${inline(l || esc(p ? p.title : t))}</span></a>`;
    }).join("") + `</div>`;
  }
  if (kind === "tabs") {
    const parts = inner.split(/^@@\s*(.+)$/m); parts.shift();
    let btn = "", pane = "";
    for (let k = 0; k < parts.length; k += 2) {
      btn += `<button type="button" class="${k ? "" : "on"}">${inline(parts[k].trim())}</button>`;
      pane += `<div class="tab-pane${k ? "" : " on"}">${blocks(parts[k + 1] || "")}</div>`;
    }
    return `<div class="tabs"><div class="tab-btns">${btn}</div>${pane}</div>`;
  }
  if (kind === "columns") return `<div class="cols">` + inner.split(/^\+\+\+\s*$/m).map(c => `<div>${blocks(c)}</div>`).join("") + `</div>`;
  if (kind === "box") return `<div class="box">${arg ? `<div class="box-title">${inline(arg)}</div>` : ""}${blocks(inner)}</div>`;
  if (["note", "info", "warning", "danger"].includes(kind)) return `<div class="callout ${kind}">${arg ? `<b class="t">${inline(arg)}</b>` : ""}${blocks(inner)}</div>`;
  if (kind === "infobox") {
    let img = "", rows = "";
    inner.split("\n").forEach(l => {
      const m = l.match(/^\s*([^:]+?)\s*:\s*(.*)$/); if (!m) return;
      if (m[1].toLowerCase() === "image") img = `<img src="${attr(imgUrl(m[2]))}" alt="">`;
      else rows += `<tr><th>${inline(m[1])}</th><td>${inline(m[2])}</td></tr>`;
    });
    return `<aside class="infobox">${arg ? `<div class="ib-title">${inline(arg)}</div>` : ""}${img}<table>${rows}</table></aside>`;
  }
  if (kind === "clear") return `<div class="clear"></div>`;
  return blocks(inner);
}

const FRAME_OK = /^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com|player\.vimeo\.com|streamable\.com|medal\.tv|clips\.twitch\.tv)\//i;
function sanitize(html) {
  const t = document.createElement("template");
  t.innerHTML = html;
  for (const el of [...t.content.querySelectorAll("*")]) {
    const tag = el.tagName.toLowerCase();
    if (["script", "object", "embed", "base", "meta", "link", "frame", "frameset", "applet"].includes(tag)) { el.remove(); continue; }
    if (tag === "iframe" && !FRAME_OK.test(el.getAttribute("src") || "")) { el.remove(); continue; }
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase(), v = a.value.replace(/[\s\u0000-\u001f]+/g, "").toLowerCase();
      if (n.startsWith("on") || n === "srcdoc" || n === "action" || n === "formaction" ||
          (/(^|:)(href|src|xlink:href|poster|background)$/.test(n) && /^(javascript|vbscript|data:(?!image\/))/.test(v))) el.removeAttribute(a.name);
    }
  }
  return t.innerHTML;
}
const md = src => sanitize(blocks(src));

// ---------- page rendering ----------
function crumbs(p) {
  const g = gameById(p.game);
  const bits = [`<a href="#/">Home</a>`];
  if (p.id !== g.id && pages.has(g.id)) bits.push(`<a href="#/${g.id}">${esc(g.name)}</a>`);
  if (p.section && p.id !== g.id) bits.push(esc(p.section));
  return p.id === "home" ? "" : `<div class="crumbs">${bits.join(" › ")}</div>`;
}
function entryList(list, title, opts = {}) {
  const items = (list || []).filter(x => x && (x.name || x.desc || x.image));
  if (!items.length && opts.hideEmpty) return "";
  const box = x => `<div class="box">${opts.images && x.image ? `<img class="thumb" src="${attr(imgUrl(x.image))}" alt="" loading="lazy">` : ""}<div class="box-title acc">${inline(esc(x.name) || "___")}</div>${md(x.desc || "")}</div>`;
  const body = !items.length ? `<p><span class="ph">___</span></p>`
    : opts.grid ? `<div class="grid2">${items.map(box).join("")}</div>`
    : `<div class="passives">${items.map(box).join("")}</div>`;
  return `<h2 id="${slug(title)}">${esc(title)}</h2>${body}`;
}
function renderBody(p) {
  if (p.type !== "character") return `<div class="md">${md(p.body)}</div>`;
  const info = (p.info || []).filter(r => r && (r.label || r.value));
  const box = `<aside class="infobox"><div class="ib-title">${esc(p.title)}</div><img src="${attr(imgUrl(p.image))}" alt="${attr(p.title)}">` +
    (info.length ? `<table>${info.map(r => `<tr><th>${inline(esc(r.label))}</th><td>${inline(esc(r.value))}</td></tr>`).join("")}</table>` : "") + `</aside>`;
  return `<div class="md char">${box}` +
    entryList(p.passives, "Passives") +
    `<div class="clear"></div>` +
    entryList(p.moves, "Moves", { grid: true, images: true }) +
    entryList(p.combos, "Combos") +
    entryList(p.ultimates, "Ultimate") +
    entryList(p.variants, "Ultimate Variants", { hideEmpty: true }) +
    (p.body ? md(p.body) : "") + `</div>`;
}
function renderPage(p, opts = {}) {
  const acc = p.accent || gameById(p.game).accent;
  const r = server.get(p.id);
  const edit = admin && !opts.preview ? `<a class="btn" href="#/edit/${attr(p.id)}">Edit</a>` : "";
  return `<div style="--accent:${attr(acc)}">
    <div class="page-head"><div>${crumbs(p)}<h1>${esc(p.title || "Untitled")}</h1></div>${edit}</div>
    ${p.intro ? `<div class="intro md">${md(p.intro)}</div>` : ""}
    ${renderBody(p)}
    <div class="clear"></div>
    ${r && r.updated && !opts.preview ? `<div class="page-foot">Last edited ${esc(fmtDate(r.updated))}${r.by ? " by " + esc(r.by) : ""}</div>` : ""}
  </div>`;
}

// ---------- nav ----------
function renderNav(current) {
  const cur = current && pages.get(current);
  $("#side").innerHTML = GAMES.map(g => {
    const list = [...pages.values()].filter(p => p.game === g.id && !p.hidden && p.id !== g.id);
    const secs = [...g.sections, ...new Set(list.map(p => p.section).filter(s => s && !g.sections.includes(s)))];
    const hub = pages.has(g.id) ? `<a href="#/${g.id}" class="${current === g.id ? "on" : ""}">${esc(g.name)}</a>` : `<a>${esc(g.name)}</a>`;
    const groups = secs.map(s => {
      const ps = list.filter(p => p.section === s).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
      if (!ps.length) return "";
      return `<h4>${esc(s)}</h4><ul>${ps.map(p => `<li><a href="#/${attr(p.id)}" class="${p.id === current ? "on" : ""}">${esc(p.title)}</a></li>`).join("")}</ul>`;
    }).join("");
    const open = !cur || cur.game === g.id || cur.id === "home" || g.id === "wiki";
    return `<div class="game" style="--accent:${g.accent}">${hub}${open ? groups : ""}</div>`;
  }).join("");
}

// ---------- search ----------
function pageText(p) {
  return [p.title, p.intro, p.body, ...LIST_KEYS.flatMap(k => (p[k] || []).map(x => [x.name, x.desc, x.label, x.value].join(" ")))].join(" ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}
function search(q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return [...pages.values()].map(p => {
    const raw = pageText(p), text = raw.toLowerCase(), title = p.title.toLowerCase();
    let score = 0;
    if (title === q.toLowerCase()) score += 50;
    for (const t of terms) {
      if (title.includes(t)) score += 10;
      if (text.includes(t)) score += 1; else if (!title.includes(t)) return null;
    }
    const at = text.indexOf(terms[0]);
    const snip = at < 0 ? (p.intro || "") : (at > 60 ? "…" : "") + raw.slice(Math.max(0, at - 60), at + 120);
    return { p, score, snip };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
}

// ---------- routing ----------
let dirty = false;
const route = () => decodeURIComponent(location.hash.replace(/^#\/?/, "").split("#")[0]) || "home";
function show(html, title) {
  $("#page").innerHTML = html;
  document.title = title ? title + " | Overheavem's Wiki" : "Overheavem's Wiki";
}
function render() {
  document.body.classList.remove("nav-open");
  const r = route();
  $("#notice").hidden = !site.notice;
  $("#notice").innerHTML = site.notice ? md(site.notice) : "";
  renderAdminBar();
  if (r === "admin") { renderNav(); return renderAdmin(); }
  if (r.startsWith("edit/")) { renderNav(r.slice(5)); return renderEditor(r.slice(5), false); }
  if (r === "new" || r.startsWith("new/")) { renderNav(); return renderEditor(r.slice(4), true); }
  if (r.startsWith("search/")) {
    renderNav();
    const q = r.slice(7);
    $("#searchInput").value = q;
    const res = search(q);
    return show(`<div class="page-head"><h1>Search: ${esc(q)}</h1></div><div class="results">` +
      (res.length ? res.map(x => `<a class="res" href="#/${attr(x.p.id)}"><b>${esc(x.p.title)}</b> <small>${esc(gameById(x.p.game).name)}${x.p.section ? " › " + esc(x.p.section) : ""}</small><small>${esc(x.snip.trim().slice(0, 190))}</small></a>`).join("") : `<p>No pages found.</p>`) +
      (admin ? `<p><a class="btn" href="#/new/${attr(slug(q))}">Create page "${esc(q)}"</a></p>` : "") + `</div>`, "Search");
  }
  const id = pages.has(r) ? r : findPage(r);
  renderNav(id);
  if (!id) {
    return show(`<div class="page-head"><h1>Page not found</h1></div><p>There's no page called <b>${esc(r)}</b> yet.</p>` +
      (admin ? `<p><a class="btn main" href="#/new/${attr(r)}">Create it</a></p>` : `<p><a href="#/">Back to the main page</a></p>`), "Not found");
  }
  if (id !== r) history.replaceState(null, "", "#/" + id);
  const p = pages.get(id);
  show(renderPage(p), id === "home" ? "" : p.title);
  const anchor = location.hash.split("#")[2];
  const el = anchor && document.getElementById(anchor);
  if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
}

// ---------- admin ----------
function signOutLocal() { admin = null; store.del("ow_admin"); renderAdminBar(); }
function renderAdminBar() {
  const bar = $("#adminBar");
  bar.hidden = !admin;
  $("#adminLink").textContent = admin ? "Admin panel" : "Admin sign-in";
  if (admin) bar.innerHTML = `<span>${esc(admin.name)}</span><a class="btn" href="#/new">New page</a><a class="btn" href="#/admin">Admin</a>`;
}
function backendMissing() {
  return `<div class="callout warning"><b class="t">Backend not connected</b><p>Set up the Cloudflare Worker in <code>backend/README.md</code> and put its address in <code>config.js</code>. Until then the site shows the built-in pages and nothing can be saved.</p></div>`;
}

async function renderAdmin() {
  if (!admin) {
    show(`<div class="page-head"><h1>Admin sign-in</h1></div>${API ? "" : backendMissing()}
      <form id="loginForm" style="max-width:340px">
        <label class="f"><span>Name</span><input name="name" autocomplete="username" required></label>
        <label class="f"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
        <div class="row"><button class="btn main" ${API ? "" : "disabled"}>Sign in</button><span class="msg" id="loginMsg"></span></div>
      </form>`, "Admin sign-in");
    $("#loginForm").onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target);
      $("#loginMsg").className = "msg"; $("#loginMsg").textContent = "Signing in…";
      try {
        const j = await api("/api/admin/login", { method: "POST", body: { name: f.get("name"), password: f.get("password") } });
        admin = { token: j.token, name: j.name }; store.set("ow_admin", admin);
        render();
      } catch (er) { $("#loginMsg").className = "msg err"; $("#loginMsg").textContent = er.message; }
    };
    return;
  }
  const all = [...pages.values()].sort((a, b) => a.game.localeCompare(b.game) || (a.section || "").localeCompare(b.section || "") || a.order - b.order);
  show(`<div class="page-head"><h1>Admin</h1><div class="row"><a class="btn main" href="#/new">New page</a><button class="btn" id="exportBtn">Export content.js</button><button class="btn" id="outBtn">Sign out</button></div></div>
    ${API ? "" : backendMissing()}
    <div class="admin-sec"><h3>Site notice</h3><p class="msg">Shown at the top of every page. Leave empty for none. Formatting works.</p>
      <label class="f"><textarea id="noticeIn" style="min-height:70px">${esc(site.notice)}</textarea></label>
      <div class="row"><button class="btn main" id="noticeBtn">Save notice</button><span class="msg" id="noticeMsg"></span></div></div>
    <div class="admin-sec"><h3>Recent changes</h3><div id="changes">Loading…</div></div>
    <div class="admin-sec"><h3>All pages (${all.length})</h3><table class="changes">${all.map(p => {
      const s = server.get(p.id);
      return `<tr><td><a href="#/${attr(p.id)}">${esc(p.title)}</a>${p.hidden ? ' <span class="msg">(not in sidebar)</span>' : ""}</td><td class="msg">${esc(p.id)}</td><td class="msg">${s ? "edited" : "built-in"}</td><td><a class="btn" href="#/edit/${attr(p.id)}">Edit</a></td></tr>`;
    }).join("")}</table>
    <p class="msg">Deleted pages can be brought back with Undo in recent changes.</p></div>`, "Admin");
  $("#outBtn").onclick = async () => { try { await api("/api/logout", { method: "POST" }); } catch {} signOutLocal(); location.hash = "#/"; };
  $("#exportBtn").onclick = exportContent;
  $("#noticeBtn").onclick = async () => {
    const m = $("#noticeMsg");
    try { await api("/api/admin/site", { method: "PUT", body: { notice: $("#noticeIn").value } }); site.notice = $("#noticeIn").value; m.className = "msg ok"; m.textContent = "Saved."; $("#notice").hidden = !site.notice; $("#notice").innerHTML = md(site.notice); }
    catch (e) { m.className = "msg err"; m.textContent = e.message; }
  };
  loadChanges($("#changes"));
}
async function loadChanges(el, page) {
  if (!API) { el.textContent = "—"; return; }
  try {
    const j = await api("/api/admin/changes" + (page ? "?page=" + encodeURIComponent(page) : ""));
    if (!el.isConnected) return;
    if (!j.changes.length) { el.innerHTML = `<p class="msg">No changes yet.</p>`; return; }
    el.innerHTML = `<table class="changes">${j.changes.map(c => {
      const p = pages.get(c.page);
      const name = c.page === "_site" ? "Site notice" : p ? `<a href="#/${attr(c.page)}">${esc(p.title)}</a>` : esc(c.page);
      return `<tr><td class="msg">${esc(fmtDate(c.t))}</td><td>${esc(c.by)}</td><td>${esc(c.what)}</td><td>${name}</td><td><button class="btn" data-undo="${c.id}">Undo</button></td></tr>`;
    }).join("")}</table>`;
    el.querySelectorAll("[data-undo]").forEach(b => b.onclick = async () => {
      if (!confirm("Put this page back the way it was before this change?")) return;
      b.disabled = true;
      try { await api(`/api/admin/changes/${b.dataset.undo}/undo`, { method: "POST" }); await loadServer(true); render(); }
      catch (e) { alert(e.message); b.disabled = false; }
    });
  } catch (e) { if (el.isConnected) el.innerHTML = `<p class="msg err">${esc(e.message)}</p>`; }
}
function exportContent() {
  const list = [...pages.values()].map(p => {
    const o = Object.assign({}, p);
    if (o.type !== "character") LIST_KEYS.forEach(k => delete o[k]);
    return o;
  });
  const txt = `// Overheavem's Wiki: built-in pages (exported ${new Date().toISOString().slice(0, 10)}).\n` +
    `// Edits made in the ADMIN panel replace these live. Conventions: ___ = unknown value,\n// "PLACEHOLDER:" = unknown description, FallbackPlaceholder.jpg = missing picture.\n\n` +
    `const WIKI_GAMES = ${JSON.stringify(GAMES, null, 2)};\n\nconst WIKI_PAGES = ${JSON.stringify(list, null, 2)};\n`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([txt], { type: "text/javascript" }));
  a.download = "content.js"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- editor ----------
const LIST_FIELDS = {
  info: { title: "Infobox rows", fields: [["label", "Label"], ["value", "Value"]] },
  passives: { title: "Passives", fields: [["name", "Name"], ["desc", "Description", "ta"]] },
  moves: { title: "Moves (shown in a 2×2 grid)", fields: [["name", "Name"], ["desc", "Description", "ta"], ["image", "Picture link (optional)"]] },
  combos: { title: "Combos", fields: [["name", "Name"], ["desc", "Description", "ta"]] },
  ultimates: { title: "Ultimate", fields: [["name", "Name"], ["desc", "Description", "ta"]] },
  variants: { title: "Ultimate variants", fields: [["name", "Name"], ["desc", "Description", "ta"]] }
};
const HELP = [
  ["## Heading", "Section heading (### for smaller)"],
  ["**bold** *italic* ~~strike~~", "Text styles"],
  ["[[jjvr/gojo]] or [[jjvr/gojo|Gojo]]", "Link to a wiki page (by id or title)"],
  ["[text](https://…)", "Normal link"],
  ["![caption](https://….png 300)", "Picture by link, optional width"],
  ["- item / 1. item", "Lists (indent 2 spaces to nest)"],
  ["| A | B |\n|---|---|\n| 1 | 2 |", "Table"],
  ["> text", "Quote"],
  ["___ / PLACEHOLDER: text", "Unknown value / description (shown greyed)"],
  ["{{rank|Moderator}}", "Staff rank badge"],
  ["{{color|#33a6ff|text}}", "Coloured text"],
  [":::grid\n### Name\ntext\n### Name\ntext\n:::", "2×2 card grid"],
  [":::cards\n[[jjvr/gojo]]\n[[jjvr/yuji]]\n:::", "Side-by-side page cards (uses each page's picture)"],
  [":::tabs\n@@ Tab one\ntext\n@@ Tab two\ntext\n:::", "Tabs"],
  [":::columns\nleft\n+++\nright\n:::", "Flexible side-by-side columns"],
  [":::infobox Title\nimage: https://…\nLabel: value\n:::", "Infobox on the right"],
  [":::note Title\ntext\n:::", "Callout (also warning, danger)"],
  ["<div style=\"…\">…</div>", "Raw HTML and inline styles work too"]
];

function renderEditor(id, isNew) {
  if (!admin) { location.hash = "#/admin"; return; }
  const existing = !isNew && pages.get(id);
  if (!isNew && !existing) { location.hash = "#/new/" + id; return; }
  const guessGame = GAMES.find(x => id.startsWith(x.id + "/"));
  const d = existing ? normalize(existing, id)
    : normalize({ title: id ? id.split("/").pop().replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "", game: guessGame ? guessGame.id : "jjvr" }, id || "");
  let idTouched = !!id;
  dirty = false;
  const g = () => gameById(d.game);

  show(`<div class="page-head"><h1>${isNew ? "New page" : "Editing: " + esc(existing.title)}</h1>
      <div class="row">${!isNew ? `<a class="btn" href="#/${attr(id)}">View</a>` : ""}<button class="btn main" id="saveBtn">Save</button></div></div>
    ${API ? "" : backendMissing()}
    <div class="split">
      <div id="form">
        <div class="row">
          <label class="f"><span>Title</span><input data-k="title" value="${attr(d.title)}"></label>
          <label class="f"><span>Page id (address)</span><input data-k="id" value="${attr(d.id)}" ${isNew ? "" : "disabled"} placeholder="jjvr/gojo"></label>
        </div>
        <div class="row">
          <label class="f"><span>Game</span><select data-k="game">${GAMES.map(x => `<option value="${x.id}" ${x.id === d.game ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
          <label class="f"><span>Sidebar section</span><input data-k="section" list="secList" value="${attr(d.section)}"><datalist id="secList"></datalist></label>
          <label class="f" style="flex:0 1 90px"><span>Order</span><input data-k="order" type="number" value="${attr(d.order)}"></label>
        </div>
        <div class="row">
          <label class="f"><span>Page type</span><select data-k="type"><option value="article">Article</option><option value="character" ${d.type === "character" ? "selected" : ""}>Character</option></select></label>
          <label class="f"><span>Accent colour (empty = game default)</span><div class="row"><input data-k="accent" value="${attr(d.accent)}" placeholder="${g().accent}" style="flex:1"><input type="color" id="accPick" value="${attr(/^#[0-9a-f]{6}$/i.test(d.accent) ? d.accent : g().accent)}" style="width:44px"></div></label>
          <label class="f chk" style="flex:0 1 auto;align-self:flex-end"><input type="checkbox" data-k="hidden" ${d.hidden ? "checked" : ""}> Hide from sidebar</label>
        </div>
        <label class="f"><span>Picture link (page cards, character infobox)</span><input data-k="image" value="${attr(d.image)}" placeholder="https://… or FallbackPlaceholder.jpg"></label>
        <label class="f"><span>Intro</span><textarea data-k="intro" style="min-height:70px">${esc(d.intro)}</textarea></label>
        <div id="charFields"></div>
        <label class="f"><span id="bodyLabel">Page text</span><textarea class="body" data-k="body">${esc(d.body)}</textarea></label>
        <details class="admin-sec help"><summary>Formatting help</summary><table class="changes">${HELP.map(([a, b]) => `<tr><td><code>${esc(a).replace(/\n/g, "<br>")}</code></td><td>${esc(b)}</td></tr>`).join("")}</table></details>
        <div class="row"><button class="btn main" id="saveBtn2">Save</button>${!isNew ? `<button class="btn bad" id="delBtn">Delete page</button>` : ""}<span class="msg" id="saveMsg"></span></div>
        ${!isNew ? `<div class="admin-sec"><h3>History of this page</h3><div id="pageChanges">Loading…</div></div>` : ""}
      </div>
      <div class="preview page" id="preview"></div>
    </div>`, isNew ? "New page" : "Editing " + existing.title);

  const fillSecs = () => { $("#secList").innerHTML = g().sections.map(s => `<option value="${attr(s)}">`).join(""); };
  let timer;
  const preview = () => { clearTimeout(timer); timer = setTimeout(() => { const pv = $("#preview"); if (pv) pv.innerHTML = renderPage(normalize(d, d.id), { preview: true }); }, 150); };
  const charFields = () => {
    const box = $("#charFields");
    $("#bodyLabel").textContent = d.type === "character" ? "Extra text (shown after the ultimates: trivia, notes, etc.)" : "Page text";
    if (d.type !== "character") { box.innerHTML = ""; return; }
    box.innerHTML = LIST_KEYS.map(k => {
      const cfg = LIST_FIELDS[k];
      return `<div class="list-ed"><div class="row"><b>${cfg.title}</b><button class="btn" data-add="${k}" type="button">+ Add</button></div>` +
        d[k].map((it, i) => `<div class="item"><div class="fields">${cfg.fields.map(([f, label, ta]) => ta
          ? `<textarea data-li="${k}" data-i="${i}" data-f="${f}" placeholder="${label}">${esc(it[f])}</textarea>`
          : `<input data-li="${k}" data-i="${i}" data-f="${f}" placeholder="${label}" value="${attr(it[f])}">`).join("")}</div>
          <div class="ctl"><button class="btn" type="button" data-mv="-1" data-l="${k}" data-i="${i}" title="Move up">↑</button><button class="btn" type="button" data-mv="1" data-l="${k}" data-i="${i}" title="Move down">↓</button><button class="btn bad" type="button" data-rm="1" data-l="${k}" data-i="${i}" title="Remove">×</button></div></div>`).join("") + `</div>`;
    }).join("");
  };
  fillSecs(); charFields(); preview();

  const form = $("#form");
  form.addEventListener("input", e => {
    const t = e.target;
    if (t.id === "accPick") { d.accent = t.value; form.querySelector('[data-k="accent"]').value = t.value; }
    else if (t.dataset.li) d[t.dataset.li][+t.dataset.i][t.dataset.f] = t.value;
    else if (t.dataset.k) {
      const k = t.dataset.k;
      d[k] = t.type === "checkbox" ? t.checked : k === "order" ? Number(t.value) || 0 : t.value;
      if (k === "id") idTouched = true;
      if (k === "title" && isNew && !idTouched) { d.id = d.game + "/" + slug(t.value); form.querySelector('[data-k="id"]').value = d.id; }
      if (k === "game") { fillSecs(); if (isNew && !idTouched) { d.id = d.game + "/" + slug(d.title); form.querySelector('[data-k="id"]').value = d.id; } }
      if (k === "type") {
        if (d.type === "character" && !d.moves.length) {
          d.passives = [{ name: "", desc: "" }]; d.moves = [1, 2, 3, 4].map(() => ({ name: "", desc: "", image: "" }));
          d.combos = [{ name: "", desc: "" }]; d.ultimates = [{ name: "", desc: "" }];
        }
        charFields();
      }
    }
    dirty = true; preview();
  });
  form.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.add) { const f = {}; LIST_FIELDS[b.dataset.add].fields.forEach(([k]) => f[k] = ""); d[b.dataset.add].push(f); }
    else if (b.dataset.mv) { const L = d[b.dataset.l], i = +b.dataset.i, j = i + +b.dataset.mv; if (j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; }
    else if (b.dataset.rm) d[b.dataset.l].splice(+b.dataset.i, 1);
    else return;
    dirty = true; charFields(); preview();
  });

  const save = async () => {
    const m = $("#saveMsg");
    const newId = String(d.id || "").trim().toLowerCase();
    if (!d.title.trim()) { m.className = "msg err"; m.textContent = "Give the page a title."; return; }
    if (!/^[a-z0-9][a-z0-9/_-]{0,99}$/.test(newId) || /^(admin|new|edit|search)(\/|$)/.test(newId)) { m.className = "msg err"; m.textContent = "Page id: lowercase letters, numbers, - _ / only (and not admin/new/edit/search)."; return; }
    if (isNew && pages.has(newId)) { m.className = "msg err"; m.textContent = "A page with that id already exists."; return; }
    const data = normalize(d, newId); delete data.id;
    LIST_KEYS.forEach(k => { data[k] = data[k].filter(x => Object.values(x).some(v => String(v).trim())); });
    if (data.type !== "character") LIST_KEYS.forEach(k => delete data[k]);
    m.className = "msg"; m.textContent = "Saving…";
    try {
      await api("/api/admin/pages/" + newId, { method: "PUT", body: { data, created: isNew } });
      dirty = false;
      await loadServer(true);
      location.hash = "#/" + newId;
    } catch (e) { m.className = "msg err"; m.textContent = e.message; }
  };
  $("#saveBtn").onclick = save; $("#saveBtn2").onclick = save;
  if (!isNew) {
    $("#delBtn").onclick = async () => {
      if (!confirm(`Delete "${existing.title}"? You can bring it back with Undo in the admin panel.`)) return;
      try { await api("/api/admin/pages/" + id, { method: "DELETE" }); dirty = false; await loadServer(true); location.hash = "#/admin"; }
      catch (e) { $("#saveMsg").className = "msg err"; $("#saveMsg").textContent = e.message; }
    };
    loadChanges($("#pageChanges"), id);
  }
}

// ---------- events ----------
let lastHash = location.hash;
window.addEventListener("hashchange", () => {
  if (dirty && !confirm("Leave without saving your changes?")) { history.replaceState(null, "", lastHash); return; }
  dirty = false; lastHash = location.hash; render();
});
window.addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
document.addEventListener("error", e => {
  const t = e.target;
  if (t && t.tagName === "IMG" && !t.dataset.fb) { t.dataset.fb = "1"; t.src = FALLBACK; }
}, true);
document.addEventListener("click", e => {
  const b = e.target.closest(".tab-btns button"); if (!b) return;
  const tabs = b.closest(".tabs"), i = [...b.parentNode.children].indexOf(b);
  [...b.parentNode.children].forEach((x, k) => x.classList.toggle("on", k === i));
  [...tabs.querySelectorAll(":scope > .tab-pane")].forEach((x, k) => x.classList.toggle("on", k === i));
});
$("#menuBtn").onclick = () => document.body.classList.toggle("nav-open");
$("#searchForm").onsubmit = e => { e.preventDefault(); const q = $("#searchInput").value.trim(); if (q) location.hash = "#/search/" + encodeURIComponent(q); };

// ---------- start ----------
const cached = API && store.get("ow_cache");
if (cached) applyServer(cached); else rebuild();
render();
(async () => {
  if (!API) return;
  await loadServer(true);
  if (admin) { try { const j = await api("/api/admin/check"); if (!j.admin) signOutLocal(); } catch {} }
  const r = route();
  if (!dirty && !r.startsWith("edit/") && r !== "new" && !r.startsWith("new/") && r !== "admin") render(); else renderAdminBar();
})();

window.WIKI = { md, pages: () => pages };
})();
