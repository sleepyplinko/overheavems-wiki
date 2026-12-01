# Overheavem's Wiki

A community wiki for the Roblox VR games **JuJutsuVR** and **GladiatorVR**.

Everything is edited from the site itself (footer → **Admin sign-in**), so there's no need to touch these files.

## How it works
- `index.html`, `style.css`, `app.js`: the site (static, hosted on GitHub Pages).
- `content.js`: the built-in pages and the game/section list for the sidebar. Admin edits
  are stored on the server and replace these live.
- `config.js`: the backend address.
- `backend/`: the free Cloudflare Worker that stores edits. Setup steps are in [`backend/README.md`](backend/README.md).
- `images/`: site pictures (`FallbackPlaceholder.jpg` for missing pictures).

## Writing pages
Pages use simple formatting (headings, **bold**, lists, tables, `[[page links]]`) plus wiki
blocks: 2×2 grids, side-by-side cards, tabs, columns, infoboxes and callouts. Raw HTML works too.
The full list is under **Formatting help** in the page editor.

Character pages have their own editor fields: infobox, passives, moves (2×2 grid), combos,
ultimate and ultimate variants, each kept in a separate section.

## Conventions
- `___` for unknown values, `PLACEHOLDER:` for unknown descriptions, `FallbackPlaceholder.jpg` for missing pictures.
- Only document confirmed content. Never invent stats, mechanics or lore.
- Accent colours: `#33a6ff` for JuJutsuVR and `#38bdf8` for GladiatorVR. Each page can set its own.
