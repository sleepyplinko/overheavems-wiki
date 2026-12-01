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
  { id: "wiki", name: "Wiki", short: "Wiki", accent: "#33a6ff", menu: "Wiki" }
];

const WIKI_PAGES = (() => {
  const ph = "PLACEHOLDER: to be ported from the Miraheze wiki.";
  const pages = [];
  const add = p => pages.push(Object.assign({ type: "article", section: "", order: 50, image: "", accent: "", subtitle: "", intro: "", body: "", hidden: false }, p));

  add({ id: "home", game: "wiki", title: "Overheavem's Wiki", hidden: true,
    intro: "A community wiki for JuJutsuVR and GladiatorVR.",
    body: [
      ":::cards",
      "[[jjvr|JuJutsuVR]]",
      "[[gvr|GladiatorVR]]",
      ":::",
      "",
      "## Community",
      "",
      ":::cards",
      "[[wiki/guidelines]]",
      "[[wiki/manual-of-style]]",
      "[[wiki/editing-handbook]]",
      "[[wiki/staff]]",
      ":::"
    ].join("\n") });

  // ---------- JuJutsuVR ----------
  const jjvrMenu = [["characters", "Characters"], ["gears", "Gears"], ["mechanics", "Mechanics"], ["accessories", "Accessories"], ["updates", "Update History"], ["gamemodes", "Gamemodes"]];
  add({ id: "jjvr", game: "jjvr", title: "JuJutsuVR", hidden: true, intro: ph,
    body: ["## Pages", "", ":::cards", ...jjvrMenu.map(([id]) => `[[jjvr/${id}]]`), ":::"].join("\n") });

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
    ultimates: [{ name: "___", desc: "PLACEHOLDER: ultimate description." }],
    variants: [],
    body: ""
  }));
  jjvrMenu.slice(1).forEach(([id, title], i) => add({ id: "jjvr/" + id, game: "jjvr", order: i + 1, title, intro: ph }));

  // ---------- GladiatorVR ----------
  const gvrMenu = [["weapons", "Weapons & Items"], ["mechanics", "Mechanics"], ["cosmetics", "Cosmetics"], ["gamemodes", "Gamemodes"], ["maps", "Maps"],
    ["achievements", "Achievements"], ["classes", "Classes"], ["npcs", "NPCs"], ["bosses", "Bosses"]];
  add({ id: "gvr", game: "gvr", title: "GladiatorVR", hidden: true, intro: ph,
    body: ["## Pages", "", ":::cards", ...gvrMenu.map(([id]) => `[[gvr/${id}]]`), ":::"].join("\n") });
  gvrMenu.forEach(([id, title], i) => add({ id: "gvr/" + id, game: "gvr", order: i, title, intro: ph }));

  // ---------- Wiki ----------
  add({ id: "wiki/staff", game: "wiki", order: 0, title: "List of Staff",
    intro: "The people who run the wiki. See [[ranks|Ranks]] for what each rank can do.",
    body: "## Staff\n\n| Name | Rank |\n|---|---|\n| ___ | ___ |" });
  [["todo", "To Do List"], ["editing-handbook", "Editing Handbook"], ["guidelines", "Wiki Guidelines"], ["manual-of-style", "Manual of Style"], ["moderator-handbook", "Moderator Handbook"]]
    .forEach(([id, title], i) => add({ id: "wiki/" + id, game: "wiki", order: i + 1, title, intro: ph }));

  return pages;
})();
