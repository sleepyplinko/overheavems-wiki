// Overheavem's Wiki: built-in pages.
// These are the starting pages. Edits made in the ADMIN panel are saved on the
// server and replace these live, so you never have to touch this file.
// ADMIN -> EXPORT downloads a fresh copy of this file with every edit included
// (a backup you can commit here if you want).
//
// Conventions: ___ = unknown value, "PLACEHOLDER:" = unknown description,
// FallbackPlaceholder.jpg = missing picture. Never invent stats or lore.

const WIKI_GAMES = [
  { id: "jjvr", name: "JuJutsuVR", short: "JJVR", accent: "#33a6ff",
    sections: ["Characters", "Gameplay", "Updates"] },
  { id: "gvr", name: "GladiatorVR", short: "GVR", accent: "#38bdf8",
    sections: ["Equipment", "Gameplay", "World", "Updates"] },
  { id: "wiki", name: "Community", short: "Wiki", accent: "#33a6ff",
    sections: ["Guides", "Staff"] }
];

const WIKI_PAGES = (() => {
  const ph = "PLACEHOLDER: to be ported from the Miraheze wiki.";
  const pages = [];
  const add = p => pages.push(Object.assign({ type: "article", section: "", order: 50, image: "", accent: "", intro: "", body: "", hidden: false }, p));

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
  add({ id: "jjvr", game: "jjvr", title: "JuJutsuVR", hidden: true,
    intro: ph,
    body: [
      "## Pages",
      "",
      ":::cards",
      "[[jjvr/characters]]",
      "[[jjvr/items]]",
      "[[jjvr/mechanics]]",
      "[[jjvr/maps]]",
      "[[jjvr/npcs]]",
      "[[jjvr/updates]]",
      ":::"
    ].join("\n") });

  const chars = [
    ["gojo", "Gojo"], ["yuji", "Yuji"], ["megumi", "Megumi"], ["mahito", "Mahito"],
    ["naoya", "Naoya"], ["todo", "Todo"], ["hakari", "Hakari"], ["choso", "Choso"],
    ["heian-sukuna", "Heian Sukuna"]
  ];
  add({ id: "jjvr/characters", game: "jjvr", section: "Characters", order: 0, title: "Characters",
    intro: "Every playable character in JuJutsuVR.",
    body: [
      "## Free Characters",
      "PLACEHOLDER: sort characters into their groups when porting.",
      "",
      "## Early Access",
      "___",
      "",
      "## Special",
      "___",
      "",
      "## Not sorted yet",
      "",
      ":::cards",
      ...chars.map(([id]) => `[[jjvr/${id}]]`),
      ":::"
    ].join("\n") });

  chars.forEach(([id, name], i) => add({
    id: "jjvr/" + id, game: "jjvr", section: "Characters", order: 10 + i, type: "character", title: name,
    intro: "PLACEHOLDER: short character summary.",
    info: [{ label: "Availability", value: "___" }, { label: "Added", value: "___" }],
    passives: [{ name: "___", desc: "PLACEHOLDER: passive description." }],
    moves: [1, 2, 3, 4].map(() => ({ name: "___", desc: "PLACEHOLDER: move description.", image: "" })),
    combos: [{ name: "___", desc: "PLACEHOLDER: combo description." }],
    ultimates: [{ name: "___", desc: "PLACEHOLDER: ultimate description." }],
    variants: [],
    body: ""
  }));

  [["items", "Items, Weapons & Armor"], ["mechanics", "Mechanics"], ["maps", "Maps"], ["npcs", "NPCs"]]
    .forEach(([id, title], i) => add({ id: "jjvr/" + id, game: "jjvr", section: "Gameplay", order: i, title, intro: ph }));
  add({ id: "jjvr/updates", game: "jjvr", section: "Updates", order: 0, title: "Update History", intro: ph,
    body: "Sources: patch notes and logs from the Discord server.\n\n## ___\n- PLACEHOLDER: update notes." });

  // ---------- GladiatorVR ----------
  add({ id: "gvr", game: "gvr", title: "GladiatorVR", hidden: true,
    intro: ph,
    body: [
      "## Pages",
      "",
      ":::cards",
      "[[gvr/weapons]]", "[[gvr/classes]]", "[[gvr/cosmetics]]", "[[gvr/mechanics]]",
      "[[gvr/gamemodes]]", "[[gvr/achievements]]", "[[gvr/maps]]", "[[gvr/npcs]]", "[[gvr/updates]]",
      ":::"
    ].join("\n") });
  [
    ["weapons", "Weapons & Items", "Equipment"], ["classes", "Classes", "Equipment"], ["cosmetics", "Cosmetics", "Equipment"],
    ["mechanics", "Mechanics", "Gameplay"], ["gamemodes", "Gamemodes", "Gameplay"], ["achievements", "Achievements", "Gameplay"],
    ["maps", "Maps", "World"], ["npcs", "NPCs", "World"], ["updates", "Update History", "Updates"]
  ].forEach(([id, title, section], i) => add({ id: "gvr/" + id, game: "gvr", section, order: i, title, intro: ph }));

  // ---------- Community ----------
  [
    ["guidelines", "Wiki Guidelines"], ["manual-of-style", "Manual of Style"],
    ["editing-handbook", "Editing Handbook"], ["moderator-handbook", "Moderator Handbook"],
    ["todo", "To Do"]
  ].forEach(([id, title], i) => add({ id: "wiki/" + id, game: "wiki", section: "Guides", order: i, title, intro: ph }));
  add({ id: "wiki/staff", game: "wiki", section: "Staff", order: 0, title: "List of Staff",
    intro: "The people who run the wiki.",
    body: [
      "## Ranks",
      "",
      "| Rank | Role |",
      "|---|---|",
      "| {{rank|Bureaucrat}} | PLACEHOLDER: what bureaucrats do. |",
      "| {{rank|Administrator}} | PLACEHOLDER: what administrators do. |",
      "| {{rank|Moderator}} | PLACEHOLDER: what moderators do. |",
      "",
      "## Staff",
      "",
      "| Name | Rank |",
      "|---|---|",
      "| ___ | ___ |"
    ].join("\n") });

  return pages;
})();
