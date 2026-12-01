// The wiki's server (Cloudflare Worker) address, see backend/README.md.
// Leave api empty until it's set up: the site still works, it just shows the built-in pages.
// turnstile: optional Cloudflare Turnstile site key, adds a "not a bot" check to account sign-up.
const WIKI_CLOUD = {
  api: "",
  turnstile: ""
};
