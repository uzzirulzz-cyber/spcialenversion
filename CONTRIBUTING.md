# Contributing to Leadpulse21

## Setup

```bash
npm ci
cp .env.example .env   # fill SESSION_SECRET and PIN_VERIFIER (recipes in README)
npm run dev
```

## Before you push

CI (`.github/workflows/ci.yml`) gates every push on Node 22 and 24. Run the same gate locally:

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint, zero errors
npm test            # all suites, offline
npm run build       # vite + esbuild bundles
npm run build:cloudflare
npm audit --audit-level=high
```

## Conventions

- **Commits**: Conventional Commits (`feat:`, `fix:`, `test:`, `refactor:`, `ci:`, `docs:`, `chore:`), one focused concern per commit. Ship features together with the tests that prove them.
- **Formatting**: Prettier runs with `printWidth 220` (`npm run format`); ESLint errors must stay at zero, compiler-era `react-hooks` warnings are informational.
- **Types**: shared domain types live in `src/types.ts`; server modules stay loosely typed at provider boundaries but guard runtime input explicitly.
- **Secrets**: never commit keys or PINs. Everything the app reads is documented in `.env.example`.
- **Tests**: `tests/*.test.ts` run on `node:test` with the tsx loader and must stay offline — stub `globalThis.fetch` instead of calling real services. Prefer assertion-heavy behaviour tests over snapshot trivia.

## Project layout

See [ARCHITECTURE.md](ARCHITECTURE.md) for the request lifecycle, security model and data flow, and the README for the module map.
