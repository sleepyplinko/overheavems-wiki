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

  // Main page. Pictures are linked from the old Miraheze wiki for now.
  const W = "https://static.wikitide.net/jujutsuvrwiki/";
  add({ id: "home", game: "wiki", title: "Overheavem's Wiki", hidden: true,
    body: [
      `:::hero ${W}c/c8/Thumb-1920-829611.jpg`,
      "kicker: JuJutsuVR & GladiatorVR",
      "title: Overheavem's Wiki",
      "quote: \"If you're new, I recommend going to the Guides of each game!\"",
      "by: OverHeavem",
      `avatar: ${W}2/25/OverHeavemPortrait.png`,
      ":::",
      "",
      ":::section Game Guides | New here? Start with a guide for each game",
      ":::tiles",
      `[[jjvr/guide|JuJutsuVR Guide]] ${W}d/d3/JujutsuVRGuide.png`,
      `[[gvr/guide|GladiatorVR Guide]] ${W}6/67/GladiatorVRGuide.png`,
      ":::",
      ":::",
      "",
      ":::section",
      ":::links",
      `[JuJutsuVR (Roblox)](https://www.roblox.com/games/136860113969475/Jujutsu-VR) ${W}d/d2/RobloxLogo.png mono`,
      `[GladiatorVR (Roblox)](https://www.roblox.com/games/85524229158571/GLADIATOR-VR) ${W}d/d2/RobloxLogo.png mono`,
      `[Official Discord](https://discord.gg/e5B82Rd6wJ) ${W}5/53/DiscordIcon.png`,
      `[TikTok](https://www.tiktok.com/@overheavem) ${W}c/cf/Tiktok.png mono`,
      ":::",
      ":::",
      "",
      ":::section JuJutsuVR Index | Jump to a section of the JuJutsuVR wiki",
      ":::tiles",
      `[[jjvr/characters|Characters]] ${W}3/36/Characters.png`,
      `[[jjvr/gears|Gears]] ${W}5/51/GearsText.png`,
      `[[jjvr/mechanics|Mechanics]] ${W}a/a1/Mechanics.png`,
      `[[jjvr/accessories|Cosmetics]] ${W}f/fc/Hat.png`,
      `[[jjvr/gamemodes|Gamemodes]] ${W}8/80/Gamemodes.png`,
      ":::",
      ":::",
      "",
      ":::section GladiatorVR Index | Jump to a section of the GladiatorVR wiki",
      ":::tiles",
      `[[gvr/weapons|Items]] ${W}f/fe/Items.png`,
      `[[gvr/mechanics|Mechanics]] ${W}a/a1/Mechanics.png`,
      `[[gvr/cosmetics|Cosmetics]] ${W}f/fc/Hat.png`,
      `[[gvr/gamemodes|Gamemodes]] ${W}8/80/Gamemodes.png`,
      `[[gvr/maps|Maps]] ${W}6/6c/Maps.png`,
      `[[gvr/achievements|Badges]] ${W}d/df/Badges.png`,
      `[[gvr/classes|Classes]] ${W}e/ee/Classes.png`,
      `[[gvr/bosses|Bosses]] ${W}6/6f/Bosses.png`,
      `[[gvr/npcs|NPCs]] ${W}5/5a/NPCs.png`,
      ":::",
      ":::",
      "",
      ":::section",
      ":::stats",
      "players:136860113969475 | Active sorcerers",
      "players:85524229158571 | Active gladiators",
      "pages | Pages",
      "edits | Edits",
      "users | Users",
      "active | Active users",
      ":::",
      ":::",
      "",
      ":::section What's New",
      ":::columns",
      ":::box JuJutsuVR — Wednesday, September 16th",
      "{{days|2026-09-16}} days since last update",
      "",
      "- Blood Manipulator out of Early Access",
      "- Ratio Technique Added",
      "- Burst Overhaul",
      "",
      "[[jjvr/updates|See the full update history →]]",
      ":::",
      "+++",
      ":::box GladiatorVR — Thursday, September 26",
      "{{days|2026-09-26}} days since last update",
      "",
      "- Added Dodging.",
      "- New cosmetic system including hair.",
      "- Made it so birds can damage players.",
      "",
      "[[gvr/updates|See the full update history →]]",
      ":::",
      ":::",
      ":::",
      "",
      ":::section Spotlight",
      `<div class="spot"><img src="${W}2/25/GojoPortrait.png" alt="Gojo"><div>`,
      "**The Honored One**<br>",
      "*\"I hate this guy in JJS so we're giving him 9,000 more nerfs.\"*<br>",
      "[[jjvr/gojo|Read more →]]",
      "</div></div>",
      ":::",
      "",
      ":::columns",
      ":::section What is JJVR?",
      "[JujutsuVR](https://www.roblox.com/games/136860113969475/Jujutsu-VR) (also known as JJVR) is a Roblox game developed by [OverHeavem](https://www.roblox.com/users/2413252593/profile) and was published on the 9th of March in 2026.",
      "",
      "[JujutsuVR](https://www.roblox.com/games/136860113969475/Jujutsu-VR) is inspired by the series Jujutsu Kaizen but most prominently inspired by the game [Jujutsu Shenanigans](https://www.roblox.com/games/9391468976/Jujutsu-Shenanigans).",
      "",
      "[JujutsuVR](https://www.roblox.com/games/136860113969475/Jujutsu-VR) is a fast-paced game that falls under the \"Battleground game\" genre of games. In [JujutsuVR](https://www.roblox.com/games/136860113969475/Jujutsu-VR) you fight other players with different [[jjvr/characters|Characters]], all with their own abilities and gimmicks behind them.",
      "",
      "There are also alternative game modes that put a unique spin on the normal formula of a Battleground game.",
      ":::",
      "+++",
      ":::section What is GladiatorVR?",
      "[GladiatorVR](https://www.roblox.com/games/85524229158571/GLADIATOR-VR) is a Roblox game developed by [OverHeavem](https://www.roblox.com/users/2413252593/profile). and was released on the 11th on August 2026",
      "",
      "[GladiatorVR](https://www.roblox.com/games/85524229158571/GLADIATOR-VR) is inspired by many games but most prominently of them being [OPPOSER VR](https://www.roblox.com/games/7406004869/OPPOSER-VR), [Mortem Metallum](https://www.roblox.com/games/4169490976/Mortem-Metallum), [Blade and Sorcery](https://store.steampowered.com/app/629730/Blade_and_Sorcery/) and [The Walking Dead: Saints & Sinners](https://store.steampowered.com/app/916840/The_Walking_Dead_Saints__Sinners/).",
      "",
      "[GladiatorVR](https://www.roblox.com/games/85524229158571/GLADIATOR-VR) falls under the category of Fighting game setting place in several maps letting you fight other people with several different weapons though, there is other Gamemodes to spice up the gameplay.",
      ":::",
      ":::",
      "",
      ":::section Wiki Index | Want to contribute? Make an account! Anyone can help expand the wiki.",
      "[[login|➔ Create an account]]",
      "",
      ":::tiles",
      `[[wiki/manual-of-style|Manual of Style]] ${W}4/4b/BadgePlaceholder.png`,
      `[[wiki/guidelines|Rules]] ${W}4/4b/BadgePlaceholder.png`,
      `[[wiki/staff|List of Staff]] ${W}4/4b/BadgePlaceholder.png`,
      `[[wiki/editing-handbook|Editing Handbook]] ${W}4/4b/BadgePlaceholder.png`,
      `[[wiki/todo|To-Do List]] ${W}4/4b/BadgePlaceholder.png`,
      ":::",
      ":::"
    ].join("\n") });

  add({ id: "jjvr/guide", game: "jjvr", title: "JuJutsuVR Guide", hidden: true, intro: "PLACEHOLDER: to be ported from the Miraheze wiki." });
  add({ id: "gvr/guide", game: "gvr", title: "GladiatorVR Guide", hidden: true, intro: "PLACEHOLDER: to be ported from the Miraheze wiki." });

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
  add({ id: "gvr/updates", game: "gvr", order: 99, title: "Update History", hidden: true, intro: ph,
    body: "Sources: patch notes and logs from the Discord server.\n\n## ___\n- PLACEHOLDER: update notes." });

  // ---------- Wiki ----------
  add({ id: "wiki/staff", game: "wiki", order: 0, title: "List of Staff",
    intro: "The people who run the wiki. See [[ranks|Ranks]] for what each rank can do.",
    body: "## Staff\n\n| Name | Rank |\n|---|---|\n| ___ | ___ |" });
  [["todo", "To Do List"], ["editing-handbook", "Editing Handbook"], ["guidelines", "Wiki Guidelines"], ["manual-of-style", "Manual of Style"], ["moderator-handbook", "Moderator Handbook"]]
    .forEach(([id, title], i) => add({ id: "wiki/" + id, game: "wiki", order: i + 1, title, intro: ph }));

  return pages;
})();
