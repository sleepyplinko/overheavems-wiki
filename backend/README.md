# Overheavem's Wiki backend (free Cloudflare Worker)

This stores everything edited in the site's **ADMIN** panel: page edits, new pages,
deletions, the site notice, and the change history with undo. It fits in Cloudflare's
free plan, and everything is done on the Cloudflare website, so there's nothing to install.

Without it, the site still works: it shows the built-in pages from `content.js`.

## 1. Make the database
1. https://dash.cloudflare.com → **Storage & Databases → D1 SQL Database → Create**.
2. Name it `wiki` and create it. That's all: the Worker makes its own tables
   (they're also in [`schema.sql`](schema.sql) if you ever want to run them by hand).

## 2. Make the Worker
1. **Compute (Workers) → Workers & Pages → Create → Create Worker** (Hello World template).
   Name it `overheavems-wiki` and press **Deploy**.
2. **Edit code**: delete what's there, paste all of [`worker.js`](worker.js), and press **Deploy**.
3. Back on the Worker's page: **Bindings → Add binding → D1 database**.
   Set the variable name to `DB` (exactly that) and the database to `wiki`. Save and deploy.

## 3. Admin logins
Worker → **Settings → Variables and Secrets → Add**:
- `ADMIN_KEYS` (type **Secret**): `name=password`, with several separated by commas,
  e.g. `Gabe=some-long-password,wckadoo=another-password`. Passwords need 8+ characters.
  To remove someone, take them out of this list: they're signed out right away.
- `DISCORD_WEBHOOK` (**Secret**, optional): a Discord webhook URL. Every edit, delete
  and undo posts a short line there.
- `SITE_URL` (Text, optional): the wiki's address, e.g. `https://overheavemswiki.gg`,
  so the Discord messages link to the page.

Deploy.

## 4. Hide your account name from the API address (recommended)
The default Worker address is `overheavems-wiki.<your-account>.workers.dev`, which
has your Cloudflare account name in it. Since the wiki's domain is on Cloudflare too:
Worker → **Settings → Domains & Routes → Add → Custom domain** → `api.overheavemswiki.gg`.

## 5. Connect the site
Put the Worker's address in [`../config.js`](../config.js):

    api: "https://api.overheavemswiki.gg"

Commit. Opening `https://api.overheavemswiki.gg/api` in a browser should show `{"ok":true,...}`.
Then sign in on the site: footer → **Admin sign-in**.

## Notes
- Edits show up for everyone within about 20 seconds.
- Every change is logged. **ADMIN → Recent changes → Undo** puts a page back the way it
  was before that change, including bringing deleted pages back.
- Undoing the first edit of a built-in page returns it to the `content.js` version.
- **ADMIN → Export content.js** downloads every page as a fresh `content.js` (a backup
  you can commit to the repo).
- Pictures are added by link (any `https://` image address).
- Sign-in is limited to 10 tries per connection per 10 minutes. Sessions last 60 days.
- To update the backend later, paste the new `worker.js` into the editor again and deploy.
