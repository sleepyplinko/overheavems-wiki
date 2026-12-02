// Overheavem's Wiki: built-in pages.
// These are the starting pages. Edits made on the site are saved on the server and
// replace these live, so you never have to touch this file.
// Tools -> Export downloads a fresh copy with every edit included (a backup).
//
// Conventions: ___ = unknown value, "PLACEHOLDER:" = unknown description,
// FallbackPlaceholder.jpg = missing picture. Never invent stats or lore.

const WIKI_GAMES = [
  { id: "jjvr", name: "JuJutsuVR", short: "JJVR", accent: "#33a6ff", menu: "JuJutsuVR Index" },
  { id: "gvr", name: "GladiatorVR", short: "GVR", accent: "#38bdf8", menu: "GladiatorVR Index" },
  { id: "skhvr", name: "Survive Killer Hands VR", short: "SKHVR", accent: "#33a6ff", menu: "Survive Killer Hands VR Index" },
  { id: "wiki", name: "Wiki", short: "Wiki", accent: "#33a6ff", menu: "Wiki" }
];

const WIKI_PAGES = (() => {
  const ph = "PLACEHOLDER: to be ported from the Miraheze wiki.";
  const pages = [];
  const add = p => pages.push(Object.assign({ type: "article", section: "", order: 50, image: "", accent: "", subtitle: "", intro: "", body: "", hidden: false }, p));

  // Main page. Pictures are linked from the old Miraheze wiki for now.
  const W = "https://static.wikitide.net/jujutsuvrwiki/";
  add({ id: "home", game: "wiki", title: "Overheavem's Wiki", hidden: true,
    body: [
      `:::welcome ${W}c/c8/Thumb-1920-829611.jpg`,
      "kicker: JuJutsuVR · GladiatorVR · Survive Killer Hands VR",
      "title: Overheavem's Wiki",
      "text: A community wiki for JuJutsuVR, GladiatorVR and Survive Killer Hands VR. Anyone with an account can edit.",
      "quote: \"If you're new, I recommend going to the Guides of each game!\"",
      "by: OverHeavem",
      `avatar: ${W}2/25/OverHeavemPortrait.png`,
      "discord: https://discord.gg/e5B82Rd6wJ",
      "tiktok: https://www.tiktok.com/@overheavem",
      ":::",
      "",
      ":::gamecards",
      ":::game jjvr",
      "blurb: A fast-paced VR battleground game inspired by Jujutsu Kaizen and Jujutsu Shenanigans.",
      "guide: jjvr/guide",
      "place: 136860113969475",
      "play: https://www.roblox.com/games/136860113969475/Jujutsu-VR",
      "date: 2026-09-16",
      "datelabel: Wednesday, September 16th",
      "history: jjvr/updates",
      "- Blood Manipulator out of Early Access",
      "- Ratio Technique Added",
      "- Burst Overhaul",
      ":::",
      ":::game gvr",
      "blurb: A VR fighting game across several maps with lots of different weapons and gamemodes.",
      "guide: gvr/guide",
      "place: 85524229158571",
      "play: https://www.roblox.com/games/85524229158571/GLADIATOR-VR",
      "date: 2026-09-26",
      "datelabel: Thursday, September 26",
      "history: gvr/updates",
      "- Added Dodging.",
      "- New cosmetic system including hair.",
      "- Made it so birds can damage players.",
      ":::",
      ":::game skhvr",
      "blurb: PLACEHOLDER: one line about the game.",
      "guide: skhvr/guide",
      "history: skhvr/updates",
      "- PLACEHOLDER: update note.",
      "- PLACEHOLDER: update note.",
      "- PLACEHOLDER: update note.",
      ":::",
      ":::",
      "",
      ":::row",
      ":::panel Spotlight",
      `<div class="spot"><img src="${W}2/25/GojoPortrait.png" alt="Gojo"><div>`,
      "**The Honored One**<br>",
      "*\"I hate this guy in JJS so we're giving him 9,000 more nerfs.\"*<br>",
      "[[jjvr/gojo|Read more →]]",
      "</div></div>",
      ":::",
      "+++",
      ":::panel The wiki",
      ":::stats",
      "pages | Pages",
      "edits | Edits",
      "users | Users",
      "active | Active",
      ":::",
      ":::",
      "+++",
      ":::panel Get involved",
      '<a class="btn main wide-btn" href="#/login">Create an account</a>',
      "",
      ":::pills",
      "[[wiki/guidelines|Rules]]",
      "[[wiki/manual-of-style|Manual of Style]]",
      "[[wiki/editing-handbook|Editing Handbook]]",
      "[[wiki/staff|Staff]]",
      "[[wiki/todo|To-Do]]",
      ":::",
      ":::",
      ":::"
    ].join("\n") });

  add({ id: "jjvr/guide", game: "jjvr", title: "JuJutsuVR Guide", hidden: true, intro: "PLACEHOLDER: to be ported from the Miraheze wiki." });
  add({ id: "gvr/guide", game: "gvr", title: "GladiatorVR Guide", hidden: true, intro: "PLACEHOLDER: to be ported from the Miraheze wiki." });

  // ---------- JuJutsuVR ----------
  const jjvrMenu = [["characters", "Characters"], ["gears", "Gears"], ["mechanics", "Mechanics"], ["accessories", "Accessories"], ["updates", "Update History"], ["gamemodes", "Gamemodes"]];

  const chars = {
    free: [["gojo", "Gojo", "The Honored One"], ["yuji", "Yuji", "Cursed Vessel"], ["megumi", "Megumi", "Ten Shadows"], ["mahito", "Mahito", "Patch Face"],
      ["naoya", "Naoya", "Projection"], ["todo", "Todo", "Switcher"], ["hakari", "Hakari", "Restless Gambler"], ["choso", "Choso", "Blood Manipulation"]],
    early: [["nanami", "Nanami", "Ratio Technique"]],
    special: [["heian-sukuna", "Heian Sukuna", "King of Curses"]]
  };
  const cards = list => [":::cards", ...list.map(([id]) => `[[jjvr/${id}]]`), ":::"].join("\n");
  add({ id: "jjvr/characters", game: "jjvr", order: 0, title: "Characters",
    intro: "Every playable character in JuJutsuVR.",
    body: [
      "## Free Characters", "", cards(chars.free), "",
      ":::columns",
      "## Early Access", "", cards(chars.early),
      "+++",
      "## Special Characters", "", cards(chars.special),
      ":::"
    ].join("\n") });

  [...chars.free, ...chars.early, ...chars.special].forEach(([id, name, subtitle], i) => add({
    id: "jjvr/" + id, game: "jjvr", section: "Characters", order: 10 + i, type: "character", title: name, subtitle, hidden: true,
    intro: "PLACEHOLDER: short character summary.",
    info: [{ label: "Availability", value: chars.free.some(c => c[0] === id) ? "Free" : chars.early.some(c => c[0] === id) ? "Early Access" : "Special" }],
    passives: [{ name: "___", desc: "PLACEHOLDER: passive description." }],
    moves: [1, 2, 3, 4].map(() => ({ name: "___", desc: "PLACEHOLDER: move description.", image: "" })),
    combos: [{ name: "___", desc: "PLACEHOLDER: combo description." }],
    mvariants: [{ name: "___", desc: "PLACEHOLDER: variant description." }],
    ultimates: [{ name: "___", desc: "PLACEHOLDER: ultimate description." }],
    variants: [{ name: "___", desc: "PLACEHOLDER: ultimate variant description." }],
    guide: "PLACEHOLDER: how to play this character.",
    body: ""
  }));
  jjvrMenu.slice(1).forEach(([id, title], i) => add({ id: "jjvr/" + id, game: "jjvr", order: i + 1, title, intro: ph }));

  // ---------- GladiatorVR ----------
  const gvrMenu = [["weapons", "Weapons & Items"], ["mechanics", "Mechanics"], ["cosmetics", "Cosmetics"], ["gamemodes", "Gamemodes"], ["maps", "Maps"],
    ["achievements", "Achievements"], ["classes", "Classes"], ["npcs", "NPCs"], ["bosses", "Bosses"]];
  gvrMenu.forEach(([id, title], i) => add({ id: "gvr/" + id, game: "gvr", order: i, title, intro: ph }));
  add({ id: "gvr/updates", game: "gvr", order: 99, title: "Update History", hidden: true, intro: ph,
    body: "Sources: patch notes and logs from the Discord server.\n\n## ___\n- PLACEHOLDER: update notes." });

  // ---------- Survive Killer Hands VR ----------
  add({ id: "skhvr/updates", game: "skhvr", order: 0, title: "Update History", intro: ph,
    body: "Sources: patch notes and logs from the Discord server.\n\n## ___\n- PLACEHOLDER: update notes." });
  add({ id: "skhvr/guide", game: "skhvr", title: "Survive Killer Hands VR Guide", hidden: true, intro: ph });

  // ---------- Wiki ----------
  add({ id: "wiki/staff", game: "wiki", order: 0, title: "List of Staff",
    intro: "The people who run the wiki. See [[ranks|Ranks]] for what each rank can do.",
    body: "## Staff\n\n| Name | Rank |\n|---|---|\n| ___ | ___ |" });
  [["todo", "To Do List"], ["editing-handbook", "Editing Handbook"], ["guidelines", "Wiki Guidelines"], ["manual-of-style", "Manual of Style"], ["moderator-handbook", "Moderator Handbook"]]
    .forEach(([id, title], i) => add({ id: "wiki/" + id, game: "wiki", order: i + 1, title, intro: ph }));

  return pages;
})();
