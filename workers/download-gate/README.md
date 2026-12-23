# TigerAUDIOi download gate Worker

Verifies Cloudflare Turnstile, emails a 6-digit code through Brevo, then approves the website download.

Brevo is used because a verified sender inbox can email visitors without buying a domain. Resend requires a custom domain for that.

## Setup

1. Create a free Cloudflare account and Turnstile widget for `sujanchandray.github.io`.
2. Create a free Brevo account, verify a sender inbox, and create an API key with **Transactional email = All**.
3. From this folder:

```powershell
npx wrangler login
npx wrangler secret put TURNSTILE_SECRET
npx wrangler secret put WORKER_SECRET
npx wrangler secret put BREVO_API_KEY
npx wrangler secret put MAIL_FROM
npx wrangler secret put FORMSPREE_URL
npx wrangler deploy
```

Use a long random `WORKER_SECRET`. Set `MAIL_FROM` to the verified Brevo sender email, for example `sujanray@ymail.com`. Set `FORMSPREE_URL` to `https://formspree.io/f/xqpkryrn`.

4. Put the Turnstile **site** key and deployed Worker URL into [`../../download-config.js`](../../download-config.js).
5. Push the site so GitHub Pages picks up the config.
