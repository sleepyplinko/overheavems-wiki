// Overheavem's Wiki: site code (data, renderer, layout, accounts, ranks, editor).
(() => {
"use strict";

const API = String((typeof WIKI_CLOUD !== "undefined" && WIKI_CLOUD.api) || "").replace(/\/+$/, "");
const TURNSTILE = String((typeof WIKI_CLOUD !== "undefined" && WIKI_CLOUD.turnstile) || "");
const GAMES = WIKI_GAMES;
const FALLBACK_LIGHT = "images/FallbackPlaceholder.jpg", FALLBACK_DARK = "images/FallbackPlaceholder-dark.jpg";
const fallback = () => document.documentElement.dataset.theme === "dark" ? FALLBACK_DARK : FALLBACK_LIGHT;
const PAGE_DEFAULTS = { game: "wiki", type: "article", section: "", order: 50, image: "", accent: "", subtitle: "", intro: "", body: "", guide: "", hidden: false };
const LIST_KEYS = ["info", "passives", "moves", "mvariants", "ultimates", "variants", "combos"];
const SPECIAL = { recent: "Recent changes", users: "Users", ranks: "Ranks", random: "Random page", tools: "Tools", login: "Sign in", account: "Account" };
const DEFAULT_RANKS = [
  { key: "member", name: "Member", color: "#6b7280", ord: 1, perms: ["edit", "create"] },
  { key: "moderator", name: "Moderator", color: "#a855f7", ord: 2, perms: ["edit", "create", "delete", "undo", "lock", "block"] },
  { key: "administrator", name: "Administrator", color: "#f97316", ord: 3, perms: ["edit", "create", "edit_main", "delete", "undo", "lock", "notice", "block", "assign"] },
  { key: "bureaucrat", name: "Bureaucrat", color: "#ef4444", ord: 4, perms: ["edit", "create", "edit_main", "delete", "undo", "lock", "notice", "block", "assign", "ranks"] }
];
const DEFAULT_PERMS = [["edit", "Edit pages"], ["create", "Create pages"], ["edit_main", "Edit the main page"], ["delete", "Delete pages"], ["undo", "Undo changes"],
  ["lock", "Lock pages to a rank"], ["notice", "Change the site notice"], ["block", "Block users"], ["assign", "Change users' ranks"], ["ranks", "Edit ranks and permissions"]];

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
const ago = t => {
  if (!t) return "";
  const s = Math.max(1, Math.floor(Date.now() / 1000 - t));
  const u = [[31536000, "year"], [2592000, "month"], [604800, "week"], [86400, "day"], [3600, "hour"], [60, "minute"], [1, "second"]].find(([n]) => s >= n);
  const n = Math.floor(s / u[0]); return `${n} ${u[1]}${n === 1 ? "" : "s"} ago`;
};
const ICON = {
  share: '<svg viewBox="0 0 24 24"><path d="M14 5l7 7-7 7M21 12H9a6 6 0 0 0-6 6"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  source: '<svg viewBox="0 0 24 24"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg>',
  history: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>'
};

// ---------- data ----------
const seed = new Map(WIKI_PAGES.map(p => [p.id, p]));
let server = new Map();          // id -> { data, deleted, lock, updated, by }
let site = { notice: "", background: "" };
let pages = new Map();
let session = store.get("ow_session"); // { token, name }
let me = null;                        // { name, rank, perms, blocked, blockNote, owner }
let ranks = DEFAULT_RANKS, permDefs = DEFAULT_PERMS;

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
  site = Object.assign({ notice: "", background: "" }, j.site || {});
  rebuild();
}

async function api(path, opts = {}) {
  if (!API) throw new Error("The wiki's server isn't connected yet.");
  const headers = { "Content-Type": "application/json" };
  if (session && session.token) headers.Authorization = "Bearer " + session.token;
  let res;
  try { res = await fetch(API + path, { method: opts.method || "GET", headers, body: opts.body ? JSON.stringify(opts.body) : undefined, cache: "no-store" }); }
  catch { throw new Error("Couldn't reach the server."); }
  let j = {}; try { j = await res.json(); } catch {}
  if (!res.ok) {
    if (res.status === 401 && session && !path.startsWith("/api/login")) signOutLocal();
    throw new Error(j.error || "Server error (" + res.status + ").");
  }
  return j;
}
async function loadServer() {
  if (!API) return;
  try { const j = await api("/api/pages?t=" + Date.now()); applyServer(j); store.set("ow_cache", j); }
  catch (e) { console.warn("[wiki]", e.message); }
}
async function loadRanks() {
  if (!API) return;
  try { const j = await api("/api/ranks"); ranks = j.ranks; permDefs = j.perms; store.set("ow_ranks", j); } catch {}
}
async function loadMe() {
  if (!API || !session) { me = null; return; }
  try { const j = await api("/api/me"); me = j.user; if (!me) signOutLocal(); } catch { }
}
function signOutLocal() { session = null; me = null; store.del("ow_session"); renderTop(); }

// ---------- permissions ----------
const rankOf = key => ranks.find(r => r.key === key) || { key, name: key || "Member", color: "#6b7280", ord: 1, perms: [] };
const rankBadge = key => { const r = rankOf(key); return `<span class="rank" style="background:${esc(r.color)}">${esc(r.name)}</span>`; };
const can = p => !!me && !me.blocked && me.perms.includes(p);
const myOrd = () => me ? rankOf(me.rank).ord : 0;
function lockOf(id) { const r = server.get(id); return r && r.lock ? r.lock : ""; }
function canEdit(id) {
  if (!me || me.blocked) return false;
  const lock = lockOf(id);
  if (lock && rankOf(lock).ord > myOrd()) return false;
  if (id === "home") return can("edit_main");
  return pages.has(id) ? can("edit") : can("create");
}
const userLink = name => `<a href="#/user/${encodeURIComponent(name)}">${esc(name)}</a>`;

// ---------- markdown ----------
const attr = esc;
function imgUrl(u) {
  u = String(u || "").trim();
  if (!u || u === "FallbackPlaceholder.jpg") return fallback();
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
  const sp = String(target).trim().toLowerCase();
  if (SPECIAL[sp]) return `<a href="#/${sp}">${label || SPECIAL[sp]}</a>`;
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
  s = s.replace(/\{\{\s*days\s*\|\s*(\d{4}-\d{2}-\d{2})\s*\}\}/gi, (_, d) => hold(String(Math.max(0, Math.floor((Date.now() - new Date(d + "T00:00:00").getTime()) / 86400000)))));
  s = s.replace(/\{\{\s*stat\s*\|\s*([a-z0-9:,_-]+)\s*\}\}/gi, (_, k) => hold(`<span data-stat="${attr(k)}">…</span>`));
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
    const withImg = items.some(([, t, , img]) => { const id = findPage(t); const p = id && pages.get(id); return img || (p && (p.image || p.type === "character")); });
    return `<div class="cards${withImg ? "" : " text"}">` + items.map(([, t, l, img]) => {
      const id = findPage(t); const p = id && pages.get(id);
      const src = img || (p && p.image);
      return `<a class="card" href="#/${attr(id || slug(t))}"${id ? "" : ' style="color:var(--missing)"'}>${withImg ? `<img src="${attr(imgUrl(src))}" alt="" loading="lazy">` : ""}<span>${inline(l || esc(p ? p.title : t))}</span>${p && p.subtitle ? `<small>${esc(p.subtitle)}</small>` : ""}</a>`;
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
  if (kind === "columns") return `<div class="cols-md">` + inner.split(/^\+\+\+\s*$/m).map(c => `<div>${blocks(c)}</div>`).join("") + `</div>`;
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
  const kv = () => { const o = {}; inner.split("\n").forEach(l => { const m = l.match(/^\s*([a-z]+)\s*:\s*(.*)$/i); if (m) o[m[1].toLowerCase()] = m[2].trim(); }); return o; };
  if (kind === "welcome") {
    const o = kv(), icon = { discord: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7c3-1.5 7-1.5 10 0l2 9c-2 2-4 2.5-5 2.5l-1-2h-2l-1 2c-1 0-3-.5-5-2.5z"/><circle cx="9.5" cy="12.5" r="1"/><circle cx="14.5" cy="12.5" r="1"/></svg>', tiktok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4v10a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 4c.5 2.5 2.5 4 5 4"/></svg>' };
    const social = [["discord", "Official Discord"], ["tiktok", "TikTok"]].filter(([k]) => o[k] && /^https:/i.test(o[k]))
      .map(([k, t]) => `<a class="btn soc" href="${attr(o[k])}" target="_blank" rel="noopener">${icon[k]}${t}</a>`).join("");
    return `<section class="welcome panel"><div class="wl-text">${o.kicker ? `<span class="kicker">${inline(o.kicker)}</span>` : ""}<h1>${inline(o.title || "")}</h1>${o.text ? `<p class="wl-lead">${inline(o.text)}</p>` : ""}` +
      (o.quote ? `<div class="wl-quote box">${o.avatar ? `<img src="${attr(imgUrl(o.avatar))}" alt="">` : ""}<div><i>${inline(o.quote)}</i>${o.by ? `<small>— ${inline(o.by)}</small>` : ""}</div></div>` : "") +
      (social ? `<div class="wl-social">${social}</div>` : "") + `</div>${arg ? `<div class="wl-banner"><img src="${attr(imgUrl(arg))}" alt=""></div>` : ""}</section>`;
  }
  if (kind === "gamecards") return `<div class="gamecards">${blocks(inner)}</div>`;
  if (kind === "game") {
    const g = GAMES.find(x => x.id === arg) || { id: arg, name: arg };
    const o = kv(), notes = inner.split("\n").filter(l => /^\s*-\s+/.test(l)).map(l => l.replace(/^\s*-\s+/, ""));
    const date = /^\d{4}-\d{2}-\d{2}$/.test(o.date || "") ? o.date : "";
    const since = date ? `${inline("{{days|" + date + "}}")} days ago` : "___";
    const play = o.play && /^https:/i.test(o.play) ? `<a class="btn main" href="${attr(o.play)}" target="_blank" rel="noopener">Play</a>` : `<span class="btn main off" title="Link not added yet">Play</span>`;
    return `<section class="gcard panel" data-gcard="${attr(g.id)}"><h2>${esc(g.name)}</h2>
      <div class="gc-row">${o.guide ? wikiLink(o.guide, "Guide →").replace("<a ", '<a class="btn gc-guide" ') : ""}<span class="gc-sp"></span><span class="gc-players box">● ${o.place ? inline("{{stat|players:" + o.place + "}}") : "—"} playing</span>${play}</div>
      ${o.blurb ? `<p class="gc-blurb">${inline(o.blurb)}</p>` : ""}
      <button type="button" class="btn gc-pages" data-pages="${attr(g.id)}">Pages ↑</button>
      <div class="gc-update box"><div class="gc-uhead"><b>Latest update</b><span class="gc-date">${inline(o.datelabel || "___")}</span><span>${since}</span></div>
      <ul>${(notes.length ? notes : ["___"]).map(n => `<li>${inline(n)}</li>`).join("")}</ul>${o.history ? wikiLink(o.history, "Full update history →") : ""}</div></section>`;
  }
  if (kind === "row") return `<div class="row3">` + inner.split(/^\+\+\+\s*$/m).map(c => `<div>${blocks(c)}</div>`).join("") + `</div>`;
  if (kind === "panel") return `<section class="hpanel panel">${arg ? `<span class="kicker">${inline(arg)}</span>` : ""}${blocks(inner)}</section>`;
  if (kind === "pills") return `<div class="pills">` + inner.split("\n").map(l => l.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/)).filter(Boolean).map(([, t, l]) => wikiLink(t, l).replace("<a ", '<a class="btn small" ')).join("") + `</div>`;
  if (kind === "hero") {
    const o = kv();
    return `<section class="hero panel">${arg ? `<img src="${attr(imgUrl(arg))}" alt="">` : ""}<div class="hero-band">${o.kicker ? `<div class="kicker">${inline(o.kicker)}</div>` : ""}<div class="hero-title">${inline(o.title || "")}</div>` +
      (o.quote ? `<div class="hero-quote">${o.avatar ? `<img src="${attr(imgUrl(o.avatar))}" alt="">` : ""}<div><i>${inline(o.quote)}</i>${o.by ? `<small>— ${inline(o.by)}</small>` : ""}</div></div>` : "") + `</div></section>`;
  }
  if (kind === "section") {
    const [t, sub] = arg.split("|").map(x => x.trim());
    return `<section class="sec-panel panel">${t ? `<div class="sec-head"><h2 id="${attr(slug(t))}">${inline(t)}</h2>${sub ? `<p>${inline(sub)}</p>` : ""}</div>` : ""}${blocks(inner)}</section>`;
  }
  if (kind === "tiles") {
    const items = inner.split("\n").map(l => l.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]\s*(\S+)?/)).filter(Boolean);
    return `<div class="tiles${items.length === 2 ? " two" : ""}">` + items.map(([, t, l, img]) => {
      const sp = SPECIAL[t.trim().toLowerCase()] ? t.trim().toLowerCase() : null;
      const id = sp || findPage(t); const p = id && pages.get(id);
      return `<a class="tile" href="#/${attr(id || slug(t))}"${id ? "" : ' style="color:var(--missing)"'}><img src="${attr(imgUrl(img || (p && p.image)))}" alt="" loading="lazy"><span>${inline(l || esc(p ? p.title : t))}</span></a>`;
    }).join("") + `</div>`;
  }
  if (kind === "links") {
    return `<div class="linkrow">` + inner.split("\n").map(l => l.match(/\[([^\]]+)\]\(\s*([^)\s]+)\s*\)\s*(\S+)?\s*(mono)?/)).filter(Boolean).map(([, t, u, ic, mono]) => {
      const ext = /^https?:/i.test(u);
      return `<a href="${attr(u)}"${ext ? ' target="_blank" rel="noopener"' : ""}>${ic ? `<img src="${attr(imgUrl(ic))}" alt=""${mono ? ' class="mono"' : ""}>` : ""}${inline(t)}</a>`;
    }).join("") + `</div>`;
  }
  if (kind === "stats") {
    return `<div class="stats">` + inner.split("\n").map(l => l.split("|").map(x => x.trim())).filter(([k, t]) => k && t).map(([k, t]) => `<div class="stat"><b data-stat="${attr(k)}">…</b><span>${inline(t)}</span></div>`).join("") + `</div>`;
  }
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
  const bits = [];
  if (p.id !== g.id && pages.has(g.id)) bits.push(`<a href="#/${g.id}">${esc(g.name)}</a>`);
  else if (g.id !== "wiki") bits.push(esc(g.name));
  if (p.section) { const sid = findPage(g.id + "/" + slug(p.section)); bits.push(sid && sid !== p.id ? `<a href="#/${sid}">${esc(p.section)}</a>` : esc(p.section)); }
  return bits.length ? `<div class="crumbs">${bits.join(" › ")}</div>` : "";
}
const MOVE_STATS = [["damage", "Damage"], ["windup", "Windup"], ["cooldown", "Cooldown"], ["stun", "Stun"], ["blockable", "Blockable"], ["ragdoll", "Can Ragdoll"]];
const STAT_SETS = { move: MOVE_STATS, combo: MOVE_STATS };
function ytId(u) { const m = String(u).match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/i); return m ? m[1] : ""; }
function mediaKind(u) {
  u = String(u || "").trim();
  if (!u) return null;
  if (ytId(u)) return { k: "yt", src: `https://www.youtube-nocookie.com/embed/${ytId(u)}?autoplay=1`, thumb: `https://i.ytimg.com/vi/${ytId(u)}/hqdefault.jpg` };
  const st = u.match(/streamable\.com\/(?:e\/)?([a-z0-9]+)/i); if (st) return { k: "frame", src: `https://streamable.com/e/${st[1]}?autoplay=1` };
  if (/medal\.tv\//i.test(u)) return { k: "link", src: u };
  if (/\.(mp4|webm|mov)(\?|#|$)/i.test(u)) return { k: "video", src: u };
  return { k: "img", src: imgUrl(u) };
}
function mediaHTML(u) {
  const m = mediaKind(u);
  if (!m) return `<span class="mmedia empty"><img src="${attr(fallback())}" alt=""></span>`;
  if (!/^(https:|images\/|data:image\/)/i.test(m.src)) return `<span class="mmedia empty"><img src="${attr(fallback())}" alt=""></span>`;
  if (m.k === "video") return `<button type="button" class="mmedia" data-full="video" data-src="${attr(m.src)}" title="Click to enlarge"><video src="${attr(m.src)}" muted loop autoplay playsinline></video></button>`;
  if (m.k === "yt") return `<button type="button" class="mmedia play" data-full="frame" data-src="${attr(m.src)}" title="Play clip"><img src="${attr(m.thumb)}" alt="" loading="lazy"></button>`;
  if (m.k === "frame") return `<button type="button" class="mmedia play noimg" data-full="frame" data-src="${attr(m.src)}" title="Play clip"></button>`;
  if (m.k === "link") return `<a class="mmedia play noimg" href="${attr(m.src)}" target="_blank" rel="noopener" title="Open clip"></a>`;
  return `<button type="button" class="mmedia" data-full="img" data-src="${attr(m.src)}" title="Click to enlarge"><img src="${attr(m.src)}" alt="" loading="lazy"></button>`;
}
function extraRows(t) { return String(t || "").split("\n").map(l => l.match(/^\s*([^:]+?)\s*:\s*(.+)$/)).filter(Boolean).map(m => [m[1], m[2]]); }
function entryList(list, title, opts = {}) {
  const items = (list || []).filter(x => x && Object.values(x).some(v => String(v || "").trim()));
  if (!items.length && opts.hideEmpty) return "";
  const stats = STAT_SETS[opts.stats] || [];
  const box = (x, i) => {
    const rows = [...stats.map(([k, l]) => [l, x[k] || "___"]), ...extraRows(x.extra)];
    const head = `<div class="box-title">${inline(esc(x.name) || "___")}</div>` +
      (rows.length ? `<dl class="mstats">${rows.map(([l, v]) => `<div><dt>${esc(l)}</dt><dd>${inline(esc(v))}</dd></div>`).join("")}</dl>` : "");
    return `<div class="box${opts.media ? " move" : ""}"${opts.key ? ` id="${opts.key}-${i}"` : ""}>` +
      (opts.media ? `<div class="move-top">${mediaHTML(x.image)}<div class="move-head">${head}</div></div>` : head) +
      `${x.desc ? `<div class="mdesc">${md(x.desc)}</div>` : ""}</div>`;
  };
  const body = !items.length ? `<p><span class="ph">___</span></p>`
    : opts.grid ? `<div class="grid2">${items.map(box).join("")}</div>`
    : `<div class="passives">${items.map(box).join("")}</div>`;
  return `<h2 id="${slug(title)}">${esc(title)}</h2>${body}`;
}
function openLightbox(kind, src) {
  const ov = document.createElement("div");
  ov.className = "lightbox";
  ov.innerHTML = `<div class="lb-in panel">${kind === "img" ? `<img src="${attr(src)}" alt="">` : kind === "video" ? `<video src="${attr(src)}" controls autoplay loop playsinline></video>` : `<iframe src="${attr(src)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`}<button type="button" class="btn lb-x">Close</button></div>`;
  const close = () => { ov.remove(); document.removeEventListener("keydown", esc2); };
  const esc2 = e => { if (e.key === "Escape") close(); };
  ov.addEventListener("click", e => { if (e.target === ov || e.target.closest(".lb-x")) close(); });
  document.addEventListener("keydown", esc2);
  document.body.appendChild(ov);
}
function pageActions(id) {
  const a = [`<button class="act" data-share title="Copy link">${ICON.share}<span>Share</span></button>`];
  if (pages.has(id)) {
    if (canEdit(id)) a.push(`<a class="act" href="#/edit/${attr(id)}">${ICON.edit}<span>Edit</span></a>`);
    else a.push(`<a class="act" href="#/edit/${attr(id)}">${ICON.source}<span>View source</span></a>`);
    if (API) a.push(`<a class="act" href="#/history/${attr(id)}">${ICON.history}<span>History</span></a>`);
  }
  return a.join("");
}
function renderBody(p) {
  return `<div class="md">${md(p.body)}</div>`;
}
function charTabs(p) {
  const sets = [["Moves", p.moves, { grid: true, media: true, stats: "move", key: "mv" }], ["Variants", p.mvariants, { grid: true, media: true, stats: "move", key: "nv" }],
    ["Ultimate", p.ultimates, { grid: true, media: true, stats: "move", key: "ul" }], ["Ultimate Variants", p.variants, { grid: true, media: true, stats: "move", key: "va" }],
    ["Combos", p.combos, { grid: true, media: true, stats: "combo", key: "cb" }]]
    .map(([t, list, o]) => [t, entryList(list, t, o).replace(/^<h2[^>]*>.*?<\/h2>/, "")]).filter(([, h]) => h);
  sets.push(["Guide", p.guide ? `<div class="guide" id="guide">${md(p.guide)}</div>` : `<p><span class="ph">___</span></p>`]);
  return `<div class="tabs"><div class="tab-btns" role="tablist">${sets.map(([t], i) => `<button type="button" role="tab" class="${i ? "" : "on"}">${esc(t)}</button>`).join("")}</div>` +
    sets.map(([, h], i) => `<div class="tab-pane${i ? "" : " on"}">${h}</div>`).join("") + `</div>`;
}
const charGroup = x => { const r = (x.info || []).find(i => /availab|group|type/i.test(i.label || "")); return r ? String(r.value || "") : ""; };
const gameChars = gid => [...pages.values()].filter(x => x.type === "character" && x.game === gid).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
function roster(p) {
  const list = gameChars(p.game);
  if (list.length < 2) return "";
  const groups = [];
  for (const x of list) { const g = charGroup(x); let grp = groups.find(y => y.name === g); if (!grp) groups.push(grp = { name: g, list: [] }); grp.list.push(x); }
  const card = x => `<a href="#/${attr(x.id)}" class="${x.id === p.id ? "on" : ""}"${x.id === p.id ? ' aria-current="page"' : ""}><span class="ring"><img src="${attr(imgUrl(x.image))}" alt="" loading="lazy"></span><b>${esc(x.title)}</b><small>${esc(x.subtitle || "")}</small></a>`;
  return `<nav class="roster panel" aria-label="Characters">${groups.map(g => `<div class="rgroup">${g.name ? `<span class="rlabel">${esc(g.name)}</span>` : ""}<div class="rlist">${g.list.map(card).join("")}</div></div>`).join("")}</nav>`;
}
function quickLinks(p) {
  const has = x => x && Object.values(x).some(v => String(v || "").trim());
  const groups = [["Passives", p.passives, "pa"], ["Moves", p.moves, "mv"], ["Variants", p.mvariants, "nv"], ["Ultimate", p.ultimates, "ul"], ["Ultimate Variants", p.variants, "va"], ["Combos", p.combos, "cb"]]
    .map(([t, list, k]) => [t, (list || []).filter(has), k]).filter(([, l]) => l.length);
  if (!groups.length && !p.guide) return "";
  return `<nav class="quick" aria-label="On this page">${groups.map(([t, l, k]) => `<h4>${esc(t)}</h4>${l.map((x, i) => `<a href="#" data-jump="${k}-${i}">${inline(esc(x.name) || "___")}</a>`).join("")}`).join("")}${p.guide ? `<h4>Guide</h4><a href="#" data-jump="guide">Guide</a>` : ""}</nav>`;
}
function renderCharacter(p, opts = {}) {
  const info = (p.info || []).filter(r => r && (r.label || r.value));
  const r = server.get(p.id), lock = !opts.preview && lockOf(p.id);
  const accent = p.accent ? ` style="--accent-text:${attr(p.accent)}"` : "";
  return (opts.preview ? "" : roster(p)) + `<div class="char-row"${accent}>
    <aside class="char-side panel"><div class="char-side-in">
      ${opts.preview ? "" : crumbs(p)}
      <div><h1>${esc(p.title || "Untitled")}</h1>${p.subtitle ? `<div class="from">${esc(p.subtitle)}</div>` : ""}</div>
      <img class="portrait" src="${attr(imgUrl(p.image))}" alt="${attr(p.title)}">
      ${info.length ? `<div class="facts box">${info.map(i => `<b>${inline(esc(i.label))}</b><span>${inline(esc(i.value))}</span>`).join("")}</div>` : ""}
      ${!opts.preview && r && r.updated ? `<div class="from">Last edited ${esc(ago(r.updated))}${r.by ? " by " + userLink(r.by) : ""}</div>` : ""}
      ${lock ? `<div class="from">${esc(rankOf(lock).name)} and up can edit</div>` : ""}
      ${opts.preview ? "" : `<div class="actions">${pageActions(p.id)}</div>`}
      ${opts.preview ? "" : quickLinks(p)}
    </div></aside>
    <div class="char-main page md">
      ${p.intro ? `<div class="intro">${md(p.intro)}</div>` : ""}
      ${entryList(p.passives, "Passives", { key: "pa" })}
      ${charTabs(p)}
      ${p.body ? md(p.body) : ""}
    </div>
  </div>`;
}
function renderPage(p, opts = {}) {
  if (p.type === "character") return renderCharacter(p, opts);
  if (p.id === "home") return `<div class="home">${!opts.preview && canEdit("home") ? `<div class="home-edit"><a class="act" href="#/edit/home">${ICON.edit}<span>Edit the main page</span></a></div>` : ""}<div class="md home">${md(p.body)}</div></div>`;
  const accent = p.accent || "";
  const lock = !opts.preview && lockOf(p.id);
  return `<div class="page"${accent ? ` style="--accent-text:${attr(accent)}"` : ""}>
    <div class="page-head"><div>${crumbs(p)}<h1>${esc(p.title || "Untitled")}</h1><div class="from">From Overheavem's Wiki${lock ? ` · ${esc(rankOf(lock).name)} and up can edit` : ""}</div></div>
      ${opts.preview ? "" : `<div class="actions">${pageActions(p.id)}</div>`}</div>
    ${p.intro ? `<div class="intro md">${md(p.intro)}</div>` : ""}
    ${renderBody(p)}
    <div class="clear"></div>
  </div>`;
}

// ---------- layout: top bar, game tabs, page strip, contents ----------
let curGame = "", stripGame = "", stripCur = "";
const startHash = location.hash, startGames = GAMES.filter(g => g.id !== "wiki").map(g => g.id), startGame = startGames[Math.floor(Math.random() * startGames.length)];
function navLinks() {
  const nav = [["#/", "Main Page"], ["#/recent", "Recent changes"], ["#/random", "Random page"], ["#/users", "Users"], ["#/ranks", "Ranks"]];
  if (me) nav.push(["#/new", "Create a page"], ["#/tools", "Tools"]);
  return nav;
}
function renderTop() {
  $("#gameTabs").innerHTML = GAMES.map(g => `<button type="button" data-game="${g.id}" class="${stripGame === g.id ? "on" : ""}" aria-expanded="${stripGame === g.id}">${esc(g.name)}</button>`).join("");
  const b = $("#accountBtn");
  if (me) { b.href = "#/account"; b.innerHTML = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${esc(rankOf(me.rank).color)};border:1px solid var(--line);margin-right:6px"></span>${esc(me.name)}`; }
  else { b.href = "#/login"; b.textContent = "Sign in"; }
  $("#adminLink").textContent = me ? "Account" : "Sign in";
  $("#adminLink").href = me ? "#/account" : "#/login";
  $("#moreMenu").innerHTML = `<h4>Navigation</h4>${navLinks().map(([h, t]) => `<a href="${h}">${t}</a>`).join("")}` +
    GAMES.map(g => `<h4>${esc(g.menu || g.name)}</h4>${menuPages(g.id).map(p => `<a href="#/${attr(p.id)}">${esc(p.title)}</a>`).join("")}`).join("");
}
const menuPages = gid => [...pages.values()].filter(p => p.game === gid && !p.hidden).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
function syncPagesButtons() {
  document.querySelectorAll("[data-pages]").forEach(b => { const on = b.dataset.pages === stripGame; b.classList.toggle("on", on); b.textContent = on ? "Pages ↑ (open)" : "Pages ↑"; });
}
function renderStrip(currentId) {
  setTimeout(syncPagesButtons);
  if (currentId !== undefined) stripCur = currentId; else currentId = stripCur;
  const st = $("#strip");
  const curGame = stripGame;
  if (!curGame) { st.hidden = true; return; }
  const list = menuPages(curGame);
  const cur = pages.get(currentId);
  const parent = cur && cur.type === "character" ? findPage(curGame + "/characters") : null;
  let html = "";
  html += list.map(p => `<a href="#/${attr(p.id)}" class="${p.id === currentId || p.id === parent ? "on" : ""}">${esc(p.title)}</a>`).join("");
  if (curGame === "wiki") html += `<span class="sep"></span>` + [["recent", "Recent changes"], ["users", "Users"], ["ranks", "Ranks"]].map(([id, t]) => `<a href="#/${id}" class="${currentId === id ? "on" : ""}">${t}</a>`).join("");
  st.innerHTML = html; st.hidden = !html;
}
function closePops() {
  $("#moreMenu").hidden = true; $("#moreBtn").setAttribute("aria-expanded", "false");
  $("#searchLive").hidden = true;
}
let liveSel = -1;
function liveSearch() {
  const q = $("#searchInput").value.trim(), box = $("#searchLive");
  liveSel = -1;
  if (!q) { box.hidden = true; return; }
  box.innerHTML = search(q).slice(0, 8).map(x => `<a href="#/${attr(x.p.id)}"><b>${esc(x.p.title)}</b><small>${esc(gameById(x.p.game).name)}${x.p.subtitle ? " · " + esc(x.p.subtitle) : ""}</small></a>`).join("") || `<small style="padding:6px 10px;display:block">No pages found. Press Enter to search everything.</small>`;
  box.hidden = false;
}
let tocObs;
function renderSide(p) {
  const col = $("#tocCol");
  if (tocObs) tocObs.disconnect();
  if (!p || p.type === "character" || p.id === "home") { col.innerHTML = ""; col.hidden = true; return; }
  col.hidden = false;
  const r = server.get(p.id);
  const heads = [...document.querySelectorAll("#page .md h2[id], #page .md h3[id]")];
  col.innerHTML = `<div class="toc-in">` + (r && r.updated ? `<div class="toc"><h4>Last modified</h4><div class="meta">${esc(ago(r.updated))}${r.by ? " by " + userLink(r.by) : ""}</div></div>` : "") +
    (heads.length ? `<nav class="toc"><a href="#" data-top style="margin-bottom:4px">↑ Back to top</a><h4>Contents</h4>${heads.map(h => `<a href="#/${attr(p.id)}#${attr(h.id)}" data-to="${attr(h.id)}" class="${h.tagName === "H3" ? "l3" : ""}">${esc(h.textContent)}</a>`).join("")}</nav>` : "") + `</div>`;
  if (!col.querySelector(".toc")) { col.innerHTML = ""; col.hidden = true; }
  if (heads.length && "IntersectionObserver" in window) {
    tocObs = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      col.querySelectorAll("a[data-to]").forEach(a => a.classList.toggle("on", a.dataset.to === e.target.id));
    }), { rootMargin: "0px 0px -65% 0px" });
    heads.forEach(h => tocObs.observe(h));
  }
}
let statCache = null, statAt = 0;
async function fillStats() {
  const els = [...document.querySelectorAll("[data-stat]")];
  if (!els.length) return;
  const fmt = n => n == null ? "—" : Number(n).toLocaleString();
  const local = { pages: pages.size };
  const want = [...new Set(els.map(e => e.dataset.stat))];
  const places = [...new Set(want.filter(k => /^players:\d+$/.test(k)).map(k => k.slice(8)))];
  let data = {};
  if (API) {
    if (!statCache || Date.now() - statAt > 60000) {
      try { statCache = await api("/api/stats" + (places.length ? "?places=" + places.join(",") : "")); statAt = Date.now(); } catch { statCache = {}; }
    }
    data = statCache || {};
  }
  els.forEach(e => {
    const k = e.dataset.stat;
    const v = k in local ? local[k] : k.startsWith("players:") ? (data.players || {})[k.slice(8)] : data[k];
    e.textContent = fmt(v);
  });
}
function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 1800); }
function setTheme(t) {
  if (t === "dark") document.documentElement.dataset.theme = "dark"; else delete document.documentElement.dataset.theme;
  store.set("ow_theme", t);
  document.querySelectorAll("img").forEach(i => { const a = i.getAttribute("src") || ""; if (a === FALLBACK_LIGHT || a === FALLBACK_DARK) i.src = fallback(); });
  $("#themeBtn").title = $("#themeBtn").ariaLabel = t === "dark" ? "Light mode" : "Dark mode";
  document.querySelector('meta[name="theme-color"]').content = t === "dark" ? "#15171c" : "#c9cdd3";
}

// ---------- search ----------
function pageText(p) {
  return [p.title, p.subtitle, p.intro, p.body, ...LIST_KEYS.flatMap(k => (p[k] || []).map(x => [x.name, x.desc, x.label, x.value, x.extra].join(" "))), p.guide].join(" ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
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
function show(html, title, page) {
  $("#page").innerHTML = page ? html : `<div class="page">${html}</div>`;
  fillStats();
  document.title = title ? title + " - Overheavem's Wiki" : "Overheavem's Wiki";
  renderSide(page || null);
}
const head = (t, extra = "") => `<div class="page-head"><div><h1>${esc(t)}</h1><div class="from">Overheavem's Wiki</div></div>${extra}</div>`;
const needServer = () => API ? "" : `<div class="callout warning"><b class="t">Server not connected</b><p>Accounts, editing and history need the wiki's server (see <code>backend/README.md</code>). Until then the site shows the built-in pages.</p></div>`;

function render() {
  closePops();
  const r = route();
  $("#notice").hidden = !site.notice;
  $("#notice").innerHTML = site.notice ? md(site.notice) : "";
  $("#bg").style.backgroundImage = site.background ? `url("${String(site.background).replace(/["\\]/g, "")}")` : "";
  const gp = pages.get(r) || pages.get(findPage(r) || "");
  curGame = gp ? (gp.id === "home" ? "" : gp.game) : /^(recent|users|ranks|user\/|history\/|change\/)/.test(r) ? "wiki" : r.startsWith("edit/") || r.startsWith("new") ? curGame : "";
  if (!curGame && location.hash === startHash) curGame = startGame;
  stripGame = curGame;
  renderTop(); renderStrip(gp ? gp.id : r);
  if (GAMES.some(g => g.id === r) && !pages.has(r)) { location.replace("#/"); return; }
  if (r === "random") { const list = [...pages.keys()].filter(id => id !== "home"); location.replace("#/" + list[Math.floor(Math.random() * list.length)]); return; }
  if (r === "login") return renderLogin();
  if (r === "account") return renderAccount();
  if (r === "recent") return renderChanges();
  if (r === "users") return renderUsers();
  if (r === "ranks") return renderRanks();
  if (r === "tools") return renderTools();
  if (r.startsWith("user/")) return renderUser(r.slice(5));
  if (r.startsWith("history/")) return renderChanges(r.slice(8));
  if (r.startsWith("change/")) return renderChange(+r.slice(7));
  if (r.startsWith("edit/")) return renderEditor(r.slice(5), false);
  if (r === "new" || r.startsWith("new/")) return renderEditor(r.slice(4), true);
  if (r.startsWith("search/")) {
    const q = r.slice(7);
    const res = search(q);
    return show(head("Search: " + q) + `<div class="md">` +
      (res.length ? res.map(x => `<p><a href="#/${attr(x.p.id)}"><b>${esc(x.p.title)}</b></a> <span class="from">${esc(gameById(x.p.game).name)}</span><br><span class="from">${esc(x.snip.trim().slice(0, 190))}</span></p>`).join("") : `<p>No pages found.</p>`) +
      (can("create") ? `<p><a class="btn" href="#/new/${attr(slug(q))}">Create the page "${esc(q)}"</a></p>` : "") + `</div>`, "Search");
  }
  const id = pages.has(r) ? r : findPage(r);
  if (!id) {
    return show(head(r) + `<div class="md"><p>There is currently no text in this page.</p>` +
      (can("create") ? `<p><a class="btn main" href="#/new/${attr(r)}">Create this page</a></p>` : me ? "" : `<p><a href="#/login">Sign in</a> to create it.</p>`) + `</div>`, "Not found");
  }
  if (id !== r) history.replaceState(null, "", "#/" + id);
  const p = pages.get(id);
  if (/\/characters$/.test(id)) {
    const chars = gameChars(p.game);
    if (chars.length) { const last = store.get("ow_char_" + p.game); location.replace("#/" + (chars.some(c => c.id === last) ? last : chars[0].id)); return; }
  }
  if (p.type === "character") store.set("ow_char_" + p.game, p.id);
  show(renderPage(p), id === "home" ? "" : p.title, p);
  const anchor = location.hash.split("#")[2];
  const el = anchor && document.getElementById(anchor);
  if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
}

// ---------- accounts ----------
function renderLogin() {
  if (me) { location.replace("#/account"); return; }
  show(head("Sign in") + needServer() + `<div class="auth">
    <div class="tab-btns"><button type="button" class="on" data-mode="in">Sign in</button><button type="button" data-mode="up">Create account</button></div>
    <form id="authForm" class="tab-pane on">
      <label class="f"><span>Username</span><input name="name" autocomplete="username" required maxlength="20"></label>
      <label class="f"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
      <label class="f" id="pass2" hidden><span>Password again</span><input name="password2" type="password" autocomplete="new-password"></label>
      <div id="tsBox"></div>
      <p class="msg" id="upNote" hidden>Names are 3–20 letters, numbers or _. Anyone with an account can edit pages. Edits are public.</p>
      <div class="row"><button class="btn main" ${API ? "" : "disabled"} id="authBtn">Sign in</button><span class="msg" id="authMsg"></span></div>
    </form></div>`, "Sign in");
  let mode = "in", tsToken = "";
  const setMode = m => {
    mode = m;
    document.querySelectorAll("[data-mode]").forEach(b => b.classList.toggle("on", b.dataset.mode === m));
    $("#pass2").hidden = $("#upNote").hidden = m !== "up";
    $("#authBtn").textContent = m === "up" ? "Create account" : "Sign in";
    $('[name="password"]').autocomplete = m === "up" ? "new-password" : "current-password";
    if (m === "up" && TURNSTILE && !$("#tsBox").childElementCount) {
      window.owTs = t => { tsToken = t; };
      const d = document.createElement("div"); d.className = "cf-turnstile"; d.dataset.sitekey = TURNSTILE; d.dataset.callback = "owTs"; $("#tsBox").appendChild(d);
      if (!window.turnstile) { const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js"; s.async = true; document.head.appendChild(s); }
      else window.turnstile.render(d);
    }
  };
  document.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => setMode(b.dataset.mode));
  $("#authForm").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), m = $("#authMsg");
    if (mode === "up" && f.get("password") !== f.get("password2")) { m.className = "msg err"; m.textContent = "The passwords don't match."; return; }
    m.className = "msg"; m.textContent = mode === "up" ? "Creating…" : "Signing in…";
    try {
      const j = await api(mode === "up" ? "/api/register" : "/api/login", { method: "POST", body: { name: f.get("name"), password: f.get("password"), turnstile: tsToken } });
      session = { token: j.token, name: j.name }; store.set("ow_session", session);
      await loadMe();
      location.hash = "#/";
    } catch (er) { m.className = "msg err"; m.textContent = er.message; if (window.turnstile) try { window.turnstile.reset(); } catch {} }
  };
}
function renderAccount() {
  if (!me) { location.replace("#/login"); return; }
  const r = rankOf(me.rank);
  show(head(me.name, `<div class="actions"><button class="btn" id="outBtn">Sign out</button></div>`) + `
    ${me.blocked ? `<div class="callout danger"><b class="t">Your account is blocked</b>${esc(me.blockNote || "")}</div>` : ""}
    <p>Rank: ${rankBadge(me.rank)}${me.owner ? ' <span class="from">(owner)</span>' : ""}</p>
    <p>Your rank can: ${r.perms.length ? r.perms.map(p => esc((permDefs.find(d => d[0] === p) || [p, p])[1])).join(", ") : "nothing yet"}. <a href="#/ranks">All ranks</a></p>
    <p><a href="#/user/${encodeURIComponent(me.name)}">Your contributions</a></p>
    <div class="sec auth"><h3>Change password</h3><form id="pwForm">
      <label class="f"><span>Current password</span><input name="old" type="password" autocomplete="current-password" required></label>
      <label class="f"><span>New password</span><input name="password" type="password" autocomplete="new-password" required minlength="8"></label>
      <div class="row"><button class="btn main">Change password</button><span class="msg" id="pwMsg"></span></div></form></div>`, "Account");
  $("#outBtn").onclick = async () => { try { await api("/api/logout", { method: "POST" }); } catch {} signOutLocal(); location.hash = "#/"; };
  $("#pwForm").onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), m = $("#pwMsg");
    try { const j = await api("/api/password", { method: "POST", body: { old: f.get("old"), password: f.get("password") } }); session.token = j.token; store.set("ow_session", session); m.className = "msg ok"; m.textContent = "Changed. Other devices were signed out."; e.target.reset(); }
    catch (er) { m.className = "msg err"; m.textContent = er.message; }
  };
}

// ---------- history / recent changes ----------
function changeName(c) {
  if (c.page.startsWith("_site")) return "Site settings";
  if (c.page === "_ranks") return `<a href="#/ranks">Ranks</a>`;
  if (c.page.startsWith("_user/")) return userLink(c.page.slice(6));
  const p = pages.get(c.page);
  return `<a href="#/${attr(c.page)}"${p ? "" : ' class="missing"'}>${esc(p ? p.title : c.page)}</a>`;
}
function changeRows(list, opts = {}) {
  if (!list.length) return `<p class="msg">No changes yet.</p>`;
  return `<table class="list"><tr><th>When</th>${opts.noPage ? "" : "<th>Page</th>"}<th>Who</th><th>What</th><th></th></tr>${list.map(c => {
    const pageish = !c.page.startsWith("_") || c.page === "_site";
    return `<tr><td class="msg" title="${attr(fmtDate(c.t))}">${esc(ago(c.t))}</td>${opts.noPage ? "" : `<td>${changeName(c)}</td>`}<td>${userLink(c.by)}</td><td>${esc(c.what)}${c.summary ? ` <span class="from">(${esc(c.summary)})</span>` : ""}</td>
      <td class="row" style="justify-content:flex-end">${pageish && c.page !== "_site" ? `<a class="btn" href="#/change/${c.id}">Diff</a>` : ""}${pageish && can("undo") ? `<button class="btn" data-undo="${c.id}">Undo</button>` : ""}</td></tr>`;
  }).join("")}</table>`;
}
function bindUndo(el, after) {
  el.querySelectorAll("[data-undo]").forEach(b => b.onclick = async () => {
    if (!confirm("Put this page back the way it was before this change?")) return;
    b.disabled = true;
    try { await api(`/api/changes/${b.dataset.undo}/undo`, { method: "POST" }); await loadServer(); toast("Undone"); after(); }
    catch (e) { alert(e.message); b.disabled = false; }
  });
}
async function renderChanges(page) {
  const p = page && pages.get(page);
  const title = page ? "History: " + (p ? p.title : page) : "Recent changes";
  show(head(title, page && p ? `<div class="actions"><a class="act" href="#/${attr(page)}">Back to page</a></div>` : "") + needServer() + `<div id="chg">${API ? "Loading…" : ""}</div>`, title);
  if (!API) return;
  const el = $("#chg");
  try {
    const j = await api("/api/changes" + (page ? "?page=" + encodeURIComponent(page) : "?limit=100"));
    if (!el.isConnected) return;
    el.innerHTML = changeRows(j.changes, { noPage: !!page });
    bindUndo(el, () => renderChanges(page));
  } catch (e) { if (el.isConnected) el.innerHTML = `<p class="msg err">${esc(e.message)}</p>`; }
}
function pageLines(state) {
  if (!state) return ["(built-in version)"];
  if (state.deleted) return ["(deleted)"];
  let d = {}; try { d = JSON.parse(state.data); } catch {}
  const out = [`Title: ${d.title || ""}`];
  if (d.subtitle) out.push(`Subtitle: ${d.subtitle}`);
  out.push(`Game: ${d.game || ""}  Type: ${d.type || "article"}${d.hidden ? "  (not in menu)" : ""}`);
  if (d.image) out.push(`Picture: ${d.image}`);
  if (d.intro) out.push("", ...String(d.intro).split("\n"));
  for (const k of LIST_KEYS) (d[k] || []).forEach(x => out.push(`[${k}] ${[x.name || x.label, x.value, x.damage, x.windup, x.cooldown, x.stun, x.blockable, x.ragdoll, x.desc, x.image, x.extra].filter(Boolean).join(" — ")}`));
  if (d.guide) out.push("", "[guide]", ...String(d.guide).split("\n"));
  if (d.body) out.push("", ...String(d.body).split("\n"));
  return out;
}
function diffLines(a, b) {
  const n = a.length, m = b.length;
  if (n * m > 4e6) return [...a.map(x => ["-", x]), ...b.map(x => ["+", x])];
  const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { out.push([" ", a[i]]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push(["-", a[i++]]); else out.push(["+", b[j++]]); }
  while (i < n) out.push(["-", a[i++]]); while (j < m) out.push(["+", b[j++]]);
  return out;
}
async function renderChange(id) {
  show(head("Change #" + id) + needServer() + `<div id="chg">Loading…</div>`, "Change #" + id);
  try {
    const { change: c } = await api("/api/changes/" + id);
    const el = $("#chg"); if (!el || !el.isConnected) return;
    const parse = s => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
    const d = diffLines(pageLines(parse(c.before)), pageLines(parse(c.after)));
    el.innerHTML = `<p>${changeName(c)} · ${userLink(c.by)} · ${esc(c.what)} · ${esc(fmtDate(c.t))}${c.summary ? ` · <i>${esc(c.summary)}</i>` : ""}</p>
      <div class="row" style="margin-bottom:10px"><a class="btn" href="#/history/${attr(c.page)}">Page history</a>${can("undo") ? `<button class="btn" data-undo="${c.id}">Undo this change</button>` : ""}</div>
      <div class="diff">${d.map(([t, l]) => t === " " ? esc(l) + "\n" : `<span class="${t === "+" ? "add" : "del"}">${t} ${esc(l)}</span>`).join("")}</div>`;
    bindUndo(el, () => location.hash = "#/history/" + c.page);
  } catch (e) { const el = $("#chg"); if (el) el.innerHTML = `<p class="msg err">${esc(e.message)}</p>`; }
}

// ---------- users ----------
async function renderUsers() {
  show(head("Users") + needServer() + `<div id="usr">${API ? "Loading…" : ""}</div>`, "Users");
  if (!API) return;
  const el = $("#usr");
  try {
    const { users } = await api("/api/users");
    if (!el.isConnected) return;
    const mine = myOrd();
    const giveable = ranks.filter(r => me && (me.owner || r.ord < mine || (r.ord === mine && can("ranks"))));
    users.sort((a, b) => rankOf(b.rank).ord - rankOf(a.rank).ord || a.name.localeCompare(b.name));
    el.innerHTML = `<table class="list"><tr><th>Name</th><th>Rank</th><th>Edits</th><th>Joined</th><th></th></tr>${users.map(u => {
      const below = me && !u.owner && u.name.toLowerCase() !== me.name.toLowerCase() && (me.owner || rankOf(u.rank).ord < mine);
      const sel = below && can("assign") ? `<select class="inp" style="width:auto" data-rank="${attr(u.name)}">${giveable.map(r => `<option value="${r.key}" ${r.key === u.rank ? "selected" : ""}>${esc(r.name)}</option>`).join("")}${giveable.some(r => r.key === u.rank) ? "" : `<option selected disabled>${esc(rankOf(u.rank).name)}</option>`}</select>` : rankBadge(u.rank);
      return `<tr><td>${userLink(u.name)}${u.blocked ? ' <span class="msg err">(blocked)</span>' : ""}</td><td>${sel}</td><td>${u.edits}</td><td class="msg">${esc(new Date(u.created * 1000).toLocaleDateString())}</td>
        <td>${below && can("block") ? `<button class="btn ${u.blocked ? "" : "bad"}" data-block="${attr(u.name)}" data-on="${u.blocked ? 0 : 1}">${u.blocked ? "Unblock" : "Block"}</button>` : ""}</td></tr>`;
    }).join("")}</table><p class="msg">See <a href="#/ranks">Ranks</a> for what each rank can do.</p>`;
    el.querySelectorAll("[data-rank]").forEach(s => s.onchange = async () => {
      try { await api("/api/users/" + s.dataset.rank, { method: "PUT", body: { rank: s.value } }); toast("Rank changed"); }
      catch (e) { alert(e.message); renderUsers(); }
    });
    el.querySelectorAll("[data-block]").forEach(b => b.onclick = async () => {
      const on = b.dataset.on === "1";
      const note = on ? prompt(`Block ${b.dataset.block}? Reason (shown to them):`, "") : "";
      if (on && note === null) return;
      try { await api("/api/users/" + b.dataset.block, { method: "PUT", body: { blocked: on, note } }); renderUsers(); }
      catch (e) { alert(e.message); }
    });
  } catch (e) { if (el.isConnected) el.innerHTML = `<p class="msg err">${esc(e.message)}</p>`; }
}
async function renderUser(name) {
  show(head(name) + needServer() + `<div id="usr">${API ? "Loading…" : ""}</div>`, name);
  if (!API) return;
  const el = $("#usr");
  try {
    const [{ users }, { changes }] = await Promise.all([api("/api/users"), api("/api/changes?user=" + encodeURIComponent(name) + "&limit=100")]);
    if (!el.isConnected) return;
    const u = users.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!u) { el.innerHTML = `<p>No user called <b>${esc(name)}</b>.</p>`; return; }
    el.innerHTML = `<p>${rankBadge(u.rank)}${u.blocked ? ' <span class="msg err">(blocked)</span>' : ""} · ${u.edits} edits · joined ${esc(new Date(u.created * 1000).toLocaleDateString())}</p><h2>Contributions</h2>${changeRows(changes)}`;
    bindUndo(el, () => renderUser(name));
  } catch (e) { if (el.isConnected) el.innerHTML = `<p class="msg err">${esc(e.message)}</p>`; }
}

// ---------- ranks ----------
function renderRanks() {
  const edit = can("ranks");
  let list = JSON.parse(JSON.stringify(ranks)).sort((a, b) => b.ord - a.ord);
  const draw = () => {
    const fixed = k => k === "bureaucrat";
    show(head("Ranks", edit ? `<div class="actions"><button class="btn" id="addRank">+ Add rank</button><button class="btn main" id="saveRanks">Save</button></div>` : "") + needServer() +
      `<p>What each rank can do. Higher ranks are on the left${edit ? ". Tick boxes to change permissions, then press Save" : ""}.</p>
      <div style="overflow:auto"><table class="perm-table"><tr><th>Permission</th>${list.map((r, i) => `<th>${edit
        ? `<input class="inp" style="width:110px;text-align:center" data-rn="${i}" value="${attr(r.name)}"><br><input type="color" data-rc="${i}" value="${attr(r.color)}" style="width:36px;height:22px;border:0;background:none;padding:0">${fixed(r.key) || r.key === "member" ? "" : `<br><button class="btn" data-mv="${i}" data-d="-1" title="Higher">◀</button> <button class="btn" data-mv="${i}" data-d="1" title="Lower">▶</button> <button class="btn bad" data-del="${i}" title="Remove">×</button>`}`
        : rankBadge(r.key)}</th>`).join("")}</tr>
      ${permDefs.map(([p, label]) => `<tr><td>${esc(label)}</td>${list.map((r, i) => edit
        ? `<td><input type="checkbox" data-p="${p}" data-i="${i}" ${r.perms.includes(p) ? "checked" : ""} ${fixed(r.key) ? "disabled" : ""}></td>`
        : `<td>${r.perms.includes(p) ? '<span class="yes">✓</span>' : '<span class="no">–</span>'}</td>`).join("")}</tr>`).join("")}
      </table></div>
      <p class="msg">Bureaucrat always has every permission. New accounts start as ${rankBadge("member")}. Ranks are given on the <a href="#/users">Users</a> page. You can only change people below your own rank.</p>
      <span class="msg" id="rankMsg"></span>`, "Ranks");
    if (!edit) return;
    document.querySelectorAll("[data-p]").forEach(c => c.onchange = () => { const r = list[+c.dataset.i]; r.perms = c.checked ? [...new Set([...r.perms, c.dataset.p])] : r.perms.filter(x => x !== c.dataset.p); });
    document.querySelectorAll("[data-rn]").forEach(c => c.oninput = () => { list[+c.dataset.rn].name = c.value; });
    document.querySelectorAll("[data-rc]").forEach(c => c.oninput = () => { list[+c.dataset.rc].color = c.value; });
    document.querySelectorAll("[data-mv]").forEach(b => b.onclick = () => {
      const i = +b.dataset.mv, j = i + +b.dataset.d;
      if (j < 1 || j >= list.length - 1) return;
      [list[i], list[j]] = [list[j], list[i]]; draw();
    });
    document.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { if (confirm(`Remove ${list[+b.dataset.del].name}? People with it become Member.`)) { list.splice(+b.dataset.del, 1); draw(); } });
    $("#addRank").onclick = () => {
      const name = prompt("Name of the new rank:"); if (!name) return;
      let key = slug(name).replace(/-/g, "_").slice(0, 20) || "rank"; while (list.some(r => r.key === key)) key += "_";
      list.splice(list.length - 1, 0, { key, name: name.slice(0, 30), color: "#3b82f6", ord: 0, perms: ["edit", "create"] }); draw();
    };
    $("#saveRanks").onclick = async () => {
      const out = list.map((r, i) => Object.assign({}, r, { ord: list.length - i }));
      try { await api("/api/ranks", { method: "PUT", body: { ranks: out } }); await loadRanks(); await loadMe(); list = JSON.parse(JSON.stringify(ranks)).sort((a, b) => b.ord - a.ord); draw(); toast("Ranks saved"); }
      catch (e) { $("#rankMsg").className = "msg err"; $("#rankMsg").textContent = e.message; }
    };
  };
  draw();
}

// ---------- tools ----------
function renderTools() {
  if (!me) { location.replace("#/login"); return; }
  show(head("Tools") + needServer() + `
    ${can("notice") ? `<div class="sec"><h3>Site notice</h3><p class="msg">Shown at the top of every page. Leave empty for none. Formatting works.</p>
      <label class="f"><textarea id="noticeIn" style="min-height:70px">${esc(site.notice)}</textarea></label>
      <h3>Background picture</h3><p class="msg">A picture link shown behind the whole site. Leave empty for plain grey.</p>
      <label class="f"><input id="bgIn" value="${attr(site.background)}" placeholder="https://…"></label>
      <div class="row"><button class="btn main" id="siteBtn">Save</button><span class="msg" id="siteMsg"></span></div></div>` : ""}
    <div class="sec"><h3>Backup</h3><p class="msg">Downloads every page as a fresh <code>content.js</code>.</p><button class="btn" id="exportBtn">Export content.js</button></div>
    <div class="sec"><h3>Pages</h3><table class="list">${[...pages.values()].sort((a, b) => a.id.localeCompare(b.id)).map(p => `<tr><td><a href="#/${attr(p.id)}">${esc(p.title)}</a></td><td class="msg">${esc(p.id)}</td><td class="msg">${server.get(p.id) ? "edited" : "built-in"}${p.hidden ? " · not in menu" : ""}${lockOf(p.id) ? " · locked" : ""}</td></tr>`).join("")}</table></div>`, "Tools");
  $("#exportBtn").onclick = exportContent;
  if (can("notice")) $("#siteBtn").onclick = async () => {
    const m = $("#siteMsg");
    try { await api("/api/site", { method: "PUT", body: { notice: $("#noticeIn").value, background: $("#bgIn").value.trim() } }); site.notice = $("#noticeIn").value; site.background = $("#bgIn").value.trim(); m.className = "msg ok"; m.textContent = "Saved."; render(); }
    catch (e) { m.className = "msg err"; m.textContent = e.message; }
  };
}
function exportContent() {
  const list = [...pages.values()].map(p => { const o = Object.assign({}, p); if (o.type !== "character") LIST_KEYS.forEach(k => delete o[k]); return o; });
  const txt = `// Overheavem's Wiki: built-in pages (exported ${new Date().toISOString().slice(0, 10)}).\n// Conventions: ___ = unknown value, "PLACEHOLDER:" = unknown description, FallbackPlaceholder.jpg = missing picture.\n\n` +
    `const WIKI_GAMES = ${JSON.stringify(GAMES, null, 2)};\n\nconst WIKI_PAGES = ${JSON.stringify(list, null, 2)};\n`;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([txt], { type: "text/javascript" }));
  a.download = "content.js"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- editor ----------
const MOVE_FIELDS = [["name", "Name"], ...MOVE_STATS.map(([k, l]) => [k, l]), ["desc", "Description", "ta"], ["image", "Picture or clip link (square, 400×400; YouTube, Streamable, Medal, GIF, MP4)"], ["extra", "Extra rows, one per line: Label: value", "ta"]];
const LIST_FIELDS = {
  info: { title: "Infobox rows", fields: [["label", "Label"], ["value", "Value"]] },
  passives: { title: "Passives", fields: [["name", "Name"], ["desc", "Description", "ta"], ["extra", "Extra rows, one per line: Label: value", "ta"]] },
  moves: { title: "Moves (shown in a 2×2 grid)", fields: MOVE_FIELDS },
  combos: { title: "Combos", fields: MOVE_FIELDS },
  ultimates: { title: "Ultimate", fields: MOVE_FIELDS },
  mvariants: { title: "Variants (of normal moves)", fields: MOVE_FIELDS },
  variants: { title: "Ultimate variants (kept separate from combos)", fields: MOVE_FIELDS }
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
  ["{{rank|Moderator}}", "Rank badge"],
  ["{{color|#1d4ed8|text}}", "Coloured text"],
  [":::grid\n### Name\ntext\n### Name\ntext\n:::", "2×2 card grid"],
  [":::cards\n[[jjvr/gojo]]\n[[jjvr/yuji]]\n:::", "Picture cards (uses each page's picture and subtitle)"],
  [":::tabs\n@@ Tab one\ntext\n@@ Tab two\ntext\n:::", "Tabs"],
  [":::columns\nleft\n+++\nright\n:::", "Side-by-side columns"],
  [":::infobox Title\nimage: https://…\nLabel: value\n:::", "Infobox on the right"],
  [":::note Title\ntext\n:::", "Callout (also warning, danger)"],
  ["<div style=\"…\">…</div>", "Raw HTML and inline styles work too"]
];

function renderEditor(id, isNew) {
  const existing = !isNew && pages.get(id);
  if (!isNew && !existing) { location.replace("#/new/" + id); return; }
  if (isNew && id && pages.has(id)) { location.replace("#/edit/" + id); return; }
  const editable = isNew ? can("create") : canEdit(id);
  if (!editable && !existing) { show(head("Create a page") + needServer() + `<p>${me ? (me.blocked ? "Your account is blocked." : "Your rank can't create pages.") : `<a href="#/login">Sign in or create an account</a> to create pages.`}</p>`, "Create a page"); return; }
  if (!editable) {
    const why = !me ? `<a href="#/login">Sign in or create an account</a> to edit this page.` : me.blocked ? "Your account is blocked." : lockOf(id) && rankOf(lockOf(id)).ord > myOrd() ? `This page is locked: only ${esc(rankOf(lockOf(id)).name)} and up can edit it.` : "Your rank can't edit this page.";
    show(head("Source: " + existing.title, `<div class="actions"><a class="act" href="#/${attr(id)}">Back to page</a></div>`) + `<p>${why}</p><label class="f"><textarea class="body" readonly>${esc(existing.type === "character" ? pageLines({ data: JSON.stringify(existing) }).join("\n") : existing.body)}</textarea></label>`, "Source");
    return;
  }
  const guessGame = GAMES.find(x => id.startsWith(x.id + "/"));
  const d = existing ? normalize(existing, id)
    : normalize({ title: id ? id.split("/").pop().replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : "", game: guessGame ? guessGame.id : "jjvr" }, id || "");
  let idTouched = !!id;
  const startLock = isNew ? "" : lockOf(id);
  dirty = false;

  show(`<div class="page-head"><div><h1>${isNew ? "Create a page" : "Editing " + esc(existing.title)}</h1><div class="from">Editing as ${userLink(me.name)} ${rankBadge(me.rank)}</div></div>
      <div class="actions">${!isNew ? `<a class="act" href="#/${attr(id)}">Cancel</a>` : ""}<button class="btn main" id="saveBtn">Save</button></div></div>
    ${needServer()}
    <div class="split">
      <div id="form">
        <div class="row">
          <label class="f"><span>Title</span><input data-k="title" value="${attr(d.title)}"></label>
          <label class="f"><span>Subtitle (optional)</span><input data-k="subtitle" value="${attr(d.subtitle)}" placeholder="e.g. The Honored One"></label>
        </div>
        <div class="row">
          <label class="f"><span>Page address</span><input data-k="id" value="${attr(d.id)}" ${isNew ? "" : "disabled"} placeholder="jjvr/gojo"></label>
          <label class="f"><span>Game</span><select data-k="game">${GAMES.map(x => `<option value="${x.id}" ${x.id === d.game ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
          <label class="f"><span>Page type</span><select data-k="type"><option value="article">Article</option><option value="character" ${d.type === "character" ? "selected" : ""}>Character</option></select></label>
        </div>
        <div class="row">
          <label class="f"><span>Group (for the breadcrumb)</span><input data-k="section" value="${attr(d.section)}" placeholder="e.g. Characters"></label>
          <label class="f" style="flex:0 1 90px"><span>Menu order</span><input data-k="order" type="number" value="${attr(d.order)}"></label>
          <label class="f"><span>Heading colour (optional)</span><div class="row"><input data-k="accent" value="${attr(d.accent)}" placeholder="none" style="flex:1"><input type="color" id="accPick" value="${attr(/^#[0-9a-f]{6}$/i.test(d.accent) ? d.accent : "#000000")}" style="width:44px"></div></label>
          <label class="f chk" style="flex:0 1 auto;align-self:flex-end"><input type="checkbox" data-k="hidden" ${d.hidden ? "checked" : ""}> Hide from menu</label>
        </div>
        <label class="f"><span>Picture link (cards, character infobox)</span><input data-k="image" value="${attr(d.image)}" placeholder="https://… or FallbackPlaceholder.jpg"></label>
        <label class="f"><span>Intro</span><textarea data-k="intro" style="min-height:70px">${esc(d.intro)}</textarea></label>
        <div id="charFields"></div>
        <label class="f"><span id="bodyLabel">Page text</span><textarea class="body" data-k="body">${esc(d.body)}</textarea></label>
        <details class="sec help"><summary>Formatting help</summary><table class="list">${HELP.map(([a, b]) => `<tr><td><code>${esc(a).replace(/\n/g, "<br>")}</code></td><td>${esc(b)}</td></tr>`).join("")}</table></details>
        <div class="row">
          <label class="f" style="flex:2 1 260px"><span>Summary of your change (optional)</span><input id="summary" maxlength="300" placeholder="e.g. Added Gojo's moves"></label>
          ${can("lock") ? `<label class="f"><span>Who can edit this page</span><select id="lockSel"><option value="">Anyone who can edit</option>${ranks.filter(r => r.ord > 1 && r.ord <= myOrd()).map(r => `<option value="${r.key}" ${r.key === startLock ? "selected" : ""}>${esc(r.name)} and up</option>`).join("")}</select></label>` : ""}
        </div>
        <div class="row"><button class="btn main" id="saveBtn2">Save</button>${!isNew && can("delete") && id !== "home" ? `<button class="btn bad" id="delBtn">Delete page</button>` : ""}<span class="msg" id="saveMsg"></span></div>
      </div>
      <div class="preview page" id="preview"></div>
    </div>`, isNew ? "Create a page" : "Editing " + existing.title);

  let timer;
  const preview = () => { clearTimeout(timer); timer = setTimeout(() => { const pv = $("#preview"); if (pv) { pv.innerHTML = renderPage(normalize(d, d.id), { preview: true }); fillStats(); } }, 150); };
  const charFields = () => {
    const box = $("#charFields");
    $("#bodyLabel").textContent = d.type === "character" ? "Extra text (shown after the ultimates: trivia, notes, etc.)" : "Page text";
    if (d.type !== "character") { box.innerHTML = ""; return; }
    box.innerHTML = LIST_KEYS.map(k => {
      const cfg = LIST_FIELDS[k];
      return `<div class="list-ed"><div class="row"><b>${cfg.title}</b><button class="btn" data-add="${k}" type="button">+ Add</button></div>` +
        d[k].map((it, i) => `<div class="item"><div class="fields">${cfg.fields.map(([f, label, ta]) => {
          const wide = ta || ["name", "image", "label", "value"].includes(f) ? " wide" : "";
          const small = MOVE_STATS.some(([m]) => m === f) ? `<small>${esc(label)}</small>` : "";
          return ta
            ? `<textarea class="${wide}" data-li="${k}" data-i="${i}" data-f="${f}" placeholder="${label}">${esc(it[f])}</textarea>`
            : `<label class="fl${wide}">${small}<input data-li="${k}" data-i="${i}" data-f="${f}" placeholder="${small ? "___" : label}" value="${attr(it[f])}"></label>`;
        }).join("")}</div>
          <div class="ctl"><button class="btn" type="button" data-mv="-1" data-l="${k}" data-i="${i}" title="Move up">↑</button><button class="btn" type="button" data-mv="1" data-l="${k}" data-i="${i}" title="Move down">↓</button><button class="btn bad" type="button" data-rm="1" data-l="${k}" data-i="${i}" title="Remove">×</button></div></div>`).join("") + `</div>`;
    }).join("") + `<label class="f"><span>Guide (tab 6; tips, how to play, combos explained; full formatting works)</span><textarea data-k="guide" style="min-height:140px">${esc(d.guide || "")}</textarea></label>`;
  };
  charFields(); preview();

  const form = $("#form");
  form.addEventListener("input", e => {
    const t = e.target;
    if (t.id === "summary" || t.id === "lockSel") return;
    if (t.id === "accPick") { d.accent = t.value; form.querySelector('[data-k="accent"]').value = t.value; }
    else if (t.dataset.li) d[t.dataset.li][+t.dataset.i][t.dataset.f] = t.value;
    else if (t.dataset.k) {
      const k = t.dataset.k;
      d[k] = t.type === "checkbox" ? t.checked : k === "order" ? Number(t.value) || 0 : t.value;
      if (k === "id") idTouched = true;
      if ((k === "title" || k === "game") && isNew && !idTouched) { d.id = d.game + "/" + slug(d.title); form.querySelector('[data-k="id"]').value = d.id; }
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
    if (!/^[a-z0-9][a-z0-9/_-]{0,99}$/.test(newId) || /^(new|edit|search|history|change|user|recent|users|ranks|random|tools|login|account)(\/|$)/.test(newId)) { m.className = "msg err"; m.textContent = "Page address: lowercase letters, numbers, - _ / only (and not a reserved word)."; return; }
    if (isNew && pages.has(newId)) { m.className = "msg err"; m.textContent = "A page with that address already exists."; return; }
    const data = normalize(d, newId); delete data.id;
    LIST_KEYS.forEach(k => { data[k] = data[k].filter(x => Object.values(x).some(v => String(v).trim())); });
    if (data.type !== "character") { LIST_KEYS.forEach(k => delete data[k]); delete data.guide; }
    m.className = "msg"; m.textContent = "Saving…";
    try {
      await api("/api/pages/" + newId, { method: "PUT", body: { data, created: isNew, summary: $("#summary").value.trim() } });
      const ls = $("#lockSel");
      if (ls && ls.value !== startLock) await api("/api/pages/" + newId + "/lock", { method: "PUT", body: { lock: ls.value } });
      dirty = false;
      await loadServer();
      location.hash = "#/" + newId;
    } catch (e) { m.className = "msg err"; m.textContent = e.message; }
  };
  $("#saveBtn").onclick = save; $("#saveBtn2").onclick = save;
  if ($("#delBtn")) $("#delBtn").onclick = async () => {
    if (!confirm(`Delete "${existing.title}"? It can be brought back with Undo in its history.`)) return;
    try { await api("/api/pages/" + id, { method: "DELETE", body: { summary: $("#summary").value.trim() } }); dirty = false; await loadServer(); location.hash = "#/recent"; }
    catch (e) { $("#saveMsg").className = "msg err"; $("#saveMsg").textContent = e.message; }
  };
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
  if (t && t.tagName === "IMG" && !t.dataset.fb) { t.dataset.fb = "1"; t.src = fallback(); }
}, true);
document.addEventListener("click", e => {
  const tb = e.target.closest(".md .tab-btns button");
  if (tb) {
    const tabs = tb.closest(".tabs"), i = [...tb.parentNode.children].indexOf(tb);
    [...tb.parentNode.children].forEach((x, k) => x.classList.toggle("on", k === i));
    [...tabs.querySelectorAll(":scope > .tab-pane")].forEach((x, k) => x.classList.toggle("on", k === i));
    return;
  }
  const jl = e.target.closest("[data-jump]");
  if (jl) {
    e.preventDefault();
    const el = document.getElementById(jl.dataset.jump); if (!el) return;
    const pane = el.closest(".tab-pane");
    if (pane && !pane.classList.contains("on")) {
      const tabs = pane.parentNode, i = [...tabs.querySelectorAll(":scope > .tab-pane")].indexOf(pane);
      tabs.querySelectorAll(":scope > .tab-btns button").forEach((b, k) => b.classList.toggle("on", k === i));
      tabs.querySelectorAll(":scope > .tab-pane").forEach((x, k) => x.classList.toggle("on", k === i));
    }
    el.scrollIntoView({ block: "center" });
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
    return;
  }
  const pb = e.target.closest("[data-pages]");
  if (pb) { stripGame = stripGame === pb.dataset.pages ? "" : pb.dataset.pages; renderTop(); renderStrip(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  const mm = e.target.closest("[data-full]");
  if (mm) { openLightbox(mm.dataset.full, mm.dataset.src); return; }
  if (e.target.closest("[data-share]")) {
    const url = location.href.split("#")[0] + "#/" + route();
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast("Link copied"), () => prompt("Copy this link:", url));
    return;
  }
  const to = e.target.closest("[data-to]");
  if (to) { e.preventDefault(); const h = document.getElementById(to.dataset.to); if (h) h.scrollIntoView(); return; }
  if (e.target.closest("[data-top]")) { e.preventDefault(); window.scrollTo(0, 0); return; }
  if (!e.target.closest("#moreMenu, #moreBtn, #searchForm") || e.target.closest("#moreMenu a, #searchLive a")) closePops();
});
$("#gameTabs").addEventListener("click", e => {
  const b = e.target.closest("[data-game]"); if (!b) return;
  stripGame = stripGame === b.dataset.game ? "" : b.dataset.game;
  renderTop(); renderStrip();
});
$("#moreBtn").onclick = () => { const open = $("#moreMenu").hidden; closePops(); $("#moreMenu").hidden = !open; $("#moreBtn").setAttribute("aria-expanded", String(open)); };
$("#themeBtn").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
$("#searchInput").addEventListener("input", liveSearch);
$("#searchInput").addEventListener("focus", liveSearch);
$("#searchInput").addEventListener("keydown", e => {
  const items = [...document.querySelectorAll("#searchLive a")];
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault(); if (!items.length) return;
    liveSel = (liveSel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items.forEach((a, i) => a.classList.toggle("sel", i === liveSel));
  }
  if (e.key === "Escape") closePops();
});
$("#searchForm").onsubmit = e => {
  e.preventDefault();
  const sel = document.querySelectorAll("#searchLive a")[liveSel];
  if (sel) { location.hash = sel.getAttribute("href"); $("#searchInput").blur(); return; }
  const q = $("#searchInput").value.trim(); if (q) { location.hash = "#/search/" + encodeURIComponent(q); $("#searchInput").blur(); }
};
document.addEventListener("keydown", e => {
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $("#searchInput").focus(); }
  if (e.key === "Escape") closePops();
});

// ---------- start ----------
const cached = API && store.get("ow_cache");
if (cached) applyServer(cached); else rebuild();
const cr = API && store.get("ow_ranks"); if (cr) { ranks = cr.ranks; permDefs = cr.perms; }
render();
(async () => {
  if (!API) return;
  await Promise.all([loadServer(), loadRanks(), loadMe()]);
  const r = route();
  if (!dirty) render(); else renderTop();
  void r;
})();

window.WIKI = { md, pages: () => pages, me: () => me };
})();
