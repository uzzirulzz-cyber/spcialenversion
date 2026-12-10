# Pulse — WhatsApp Finder

A standalone web app focused on extracting WhatsApp numbers from public websites and user-provided text/files. Supports business, personal, and unspecified contact labels. No API keys or paid dependencies.

## Run

Install Node.js 22 or newer, then run:

```sh
npm start
```

Open http://localhost:3000. Set `PORT` if needed. Run `npm test` for the extraction and scanner checks. No dependency installation or build is required.

A 6-digit workspace PIN is required. The configured PIN verifier is included as a salted scrypt hash. Production requires a SESSION_SECRET environment variable; generate a random value with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and set it in your hosting dashboard. Keep it out of Git. Sessions expire after 8 hours and use HttpOnly, SameSite=Strict cookies with Secure enabled in production. Unauthenticated clients cannot access the app or scan API. Ten failed PIN attempts trigger a 15-minute limit per IP per server instance.

## Features

- Website scanning: up to 10 supplied URLs, processed one website at a time. Each website checks up to 8 public text pages, including discovered same-site contact/about/team links.
- On-device text, HTML, JSON, Markdown, and CSV file extraction (up to 5 MB). CSV columns named WhatsApp or WhatsApp Number are recognized; phone columns become candidates only when selected.
- Recognizes wa.me, WhatsApp API/web/send links, whatsapp:// links, and explicit WhatsApp labels. Handles escaped links and query parameters.
- Country-aware local-number normalization, deduplication, and retained source evidence.
- Optional unverified phone candidates, separated from explicit public WhatsApp evidence.
- User-assigned business/personal labels, search, filters, copy, CSV export, individual deletion, and clear list.
- Contacts persist in this browser's local storage. Website scan requests are not saved by the application server. Text/file extraction stays on the device.

## Evidence and scope

The app scans URLs supplied by the user; it does not perform keyword-based Internet discovery or query private WhatsApp accounts. Public WhatsApp evidence means a page or supplied document explicitly publishes a WhatsApp link or labeled number. It does not verify whether an account is active or whether the owner has consented to outreach. Regular phone numbers are never automatically marked as WhatsApp contacts. Sample mode uses reserved US fictional phone numbers.

The crawler observes robots.txt and validates public IP addresses before each request, including redirects. It blocks private networks and limits page sizes, timeouts, and concurrency. In-memory request limits apply per running server instance.

## Deployment

The app is deployed to Cloudflare Workers at:

https://pulse-whatsapp-finder.creedbixby.workers.dev

The production custom domain is **https://nextradepro.top**. The user explicitly approved routing the website at this hostname to the PIN-protected app. Cloudflare route `nextradepro.top/*` is active; existing DNS and email records were preserved.

Live domain checks passed: the PIN screen loads over HTTPS, the configured PIN unlocks the app, extraction recognizes the expected example number, and the scanner API returns 401 after locking.

### Cloudflare implementation

`cloudflare/worker.mjs` serves the PIN screen, app, and scanner API. `npm run build:cloudflare` generates the shared scanner and embedded assets from this source. `wrangler.jsonc` contains the non-secret configuration and declares the approved custom hostname route.

The deployed Worker uses a salted PBKDF2 PIN verifier and an HMAC session secret stored as Cloudflare secret bindings (`PIN_VERIFIER` and `SESSION_SECRET`). Neither plaintext PIN nor session secret is committed. Sessions use Secure, HttpOnly, SameSite=Strict cookies and expire after eight hours. Platform rate limit bindings apply to PIN attempts and scans. Rate limiting is per Cloudflare location, with best-effort counters.

The scanner validates public hosts using DNS-over-HTTPS, validates redirects, limits bodies and timeouts, and follows robots.txt. The Node.js implementation additionally pins resolved destination IPs to outgoing requests. Browser text/file extraction remains local.

### Alternative Node.js / Vercel hosting

The original `server.mjs` and `vercel.json` remain available. For production Node.js/Vercel hosting, set SESSION_SECRET to a cryptographically random value of at least 32 bytes. The Node.js PIN verifier is salted scrypt. Keep secrets out of Git. Initial Vercel project creation was denied with 403, so this app uses Cloudflare instead.

## Validation

Eight Node.js checks cover extraction, normalization, deduplication, public IP rules, robots behavior, nested-page discovery, and authentication. Four Worker checks cover locked routes, PIN sessions, tampering, missing secrets, rate limits, and scanner integration.

Live Cloudflare verification confirmed: wrong PIN returns 401, correct PIN returns 200, authenticated app and scripts load, extraction recognizes the expected example number, a real public website scan returns 200 with a checked page, and the scan API returns 401 after locking. Desktop/mobile browser checks also covered file import, search, filtering, persistence, deletion, and CSV download.
