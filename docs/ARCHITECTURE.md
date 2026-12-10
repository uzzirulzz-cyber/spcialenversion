# Architecture

## Request lifecycle

Every deployable target funnels requests through one worker-style handler so Node and Cloudflare behave identically:

1. **Entry points** — `server.ts` (Node dev/prod), `api/index.ts` (Vercel) and `server/cloudflare.ts` (Workers) each bind an Express app or worker `fetch`. On Node, `server/nodeApi.ts` adapts Express requests into WHATWG `Request` objects.
2. **appHandler** (`server/appHandler.ts`) routes in strict order:
   - `/api/auth/*` and `/api/health` → `pinEntry.ts` (public).
   - every other `/api/*` → `validSession` check → 401 when locked.
   - `/api/crm/*` → native CRM; `/api/v1/crm-comparison/*` → read-only reference API.
   - cross-origin `POST` → 403; wrong content type → 415; `SCAN_LIMIT` rate limit → 429; bounded JSON body parse (64 KB) → 400.
   - WhatsApp operations (`discover`, `enrich`, `scan-site`, `wassenger`, `account-contacts`), sales research, then 404.
3. **Non-API paths** serve hashed assets with `Cache-Control`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`; the source package download requires a session.

## Security model

- **PIN auth** (`server/pinGate.ts`): six-digit PIN verified against `PIN_VERIFIER` (`salt:hex`, PBKDF2-SHA256, 100k iterations, 32 bytes) with `timingSafeEqual`; sessions are HMAC-SHA256 signed tokens in `Secure; HttpOnly; SameSite=Strict` cookies, expiring after 8 hours. Failing config fails closed (503), never opens.
- **Rate limits**: login 10/min, scans 120/min — Cloudflare bindings in production, in-memory windows on Node (`nodeApi.ts`).
- **SSRF guard** (`server/publicWebFetch.ts`): website scans resolve DNS via Cloudflare DoH and refuse private/loopback/link-local targets, odd ports, credentials-in-URL and non-public IP answers; redirects are followed manually with a hard ceiling (4 hops, 28 requests/scan, 6.5 s timeout, bounded bodies).
- **Input validation**: campaign filters pass through `validateCampaign` (string bounds, `leadTarget` clamps to 1,000–10,000); provider keys supplied per request are length-capped; CRM writes validate fields and reject duplicate phones with optimistic versioning.

## Data flow

Discovery batches call registered sources (`server/sources/*` via `SourceRegistry`), normalise candidates, extract explicit WhatsApp evidence (`contactExtractor`), deduplicate (`deduplication.ts`, confidence ≥ 80 merges), score (`leadScoring.ts`), then enrich qualifying websites. Contacts are returned with evidence URLs and source attribution; the client persists them in IndexedDB and the worker writes scan metrics to the `SALES_STORE` KV. CRM records live in D1 (production) or `node:sqlite` (local `.data/crm.sqlite`) with the same migration set (`migrations/*.sql`, tracked in `d1_migrations`).

## Testing strategy

Ten offline suites in `tests/` cover extraction, imports, dedup, scoring, campaign limits, source-catalogue integrity, PIN/session primitives, public-reader SSRF behaviour, worker gating (locked APIs, origins, methods, rate limits, headers) and the full CRM database contract. Network is always mocked (`globalThis.fetch` stubs), so `npm test` never calls external services and CI needs no secrets.

## Logging

Node entrypoints log structured JSON via pino (`LOG_LEVEL`), redacting cookies and authorization headers; the worker adapter records failures with method/path before answering 500. Cloudflare deployments additionally enable Wrangler observability.
