# Overheavem's Wiki backend (free Cloudflare Worker)

This runs the wiki's accounts, ranks and permissions, and stores every page edit,
the site notice and the full change history with undo. It fits in Cloudflare's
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

## 3. Owner account and settings
Worker → **Settings → Variables and Secrets → Add**:
- `OWNERS` (Text): your wiki username(s), comma separated, e.g. `Gabewant`. When you
  create an account with that name on the site, it's a **Bureaucrat** automatically and can't be
  demoted or blocked. Create your account soon after setting this, so nobody else takes the name.
- `DISCORD_WEBHOOK` (**Secret**, optional): a Discord webhook URL. Every edit, delete
  and undo posts a short line there.
- `SITE_URL` (Text, optional): the wiki's address, e.g. `https://yourdomain.com`,
  so the Discord messages link to the page.
- `TURNSTILE_SECRET` (**Secret**, optional, recommended): stops bots making accounts.
  Cloudflare → **Turnstile → Add widget** (add your wiki's domain), copy the **Secret key**
  here and the **Site key** into `turnstile` in [`../config.js`](../config.js).

Deploy.

## 4. Hide your account name from the API address (recommended)
The default Worker address is `overheavems-wiki.<your-account>.workers.dev`, which
has your Cloudflare account name in it. Since the wiki's domain is on Cloudflare too:
Worker → **Settings → Domains & Routes → Add → Custom domain** → `api.yourdomain.com`.

## 5. Connect the site
Put the Worker's address in [`../config.js`](../config.js):

    api: "https://api.yourdomain.com"

Commit. Opening `https://api.yourdomain.com/api` in a browser should show `{"ok":true,...}`.
Then create your account on the site (the person icon, bottom left) with the name you put in `OWNERS`.

## How accounts and ranks work
- Anyone can create an account (3 per connection per hour) and starts as **Member**.
- Default ranks: Member → Moderator → Administrator → Bureaucrat. The **Ranks** page on the site
  shows what each can do; Bureaucrats can tick/untick permissions, rename, recolour, add and remove ranks.
- Ranks are given on the **Users** page. People can only change, block or promote users below
  their own rank (owners can change anyone).
- Pages can be locked so only a rank and up can edit them (editor → "Who can edit this page").
- Every change is public in **Recent changes**, with a diff and **Undo** (for ranks that can undo).

## Notes
- Edits show up for everyone within about 20 seconds.
- Undoing the first edit of a built-in page returns it to the `content.js` version.
- **Tools → Export content.js** downloads every page as a fresh `content.js` (a backup).
- Pictures are added by link (any `https://` image address).
- Passwords are stored salted and hashed (PBKDF2). Sign-in is limited to 10 tries per connection
  per 10 minutes. Sessions last 90 days; changing your password signs out other devices.
- To update the backend later, paste the new `worker.js` into the editor again and deploy.
