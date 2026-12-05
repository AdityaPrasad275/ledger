# Checkpoint — 5 Dec 2026

This is the handoff. Read [SPEC.md](./SPEC.md) for the product truth and [TECH.md](./TECH.md) for the plan. This file is where the build actually is.

## Status

- **Live:** https://ap27-simply-ledger.fly.dev
- **Repo:** https://github.com/AdityaPrasad275/ledger
- **Fly app:** `ap27-simply-ledger`, region `sin` (Mumbai `bom` is retired), volume `data` mounted at `/data`.
- **Auth is live and verified on the phone.** Login works.
- **Last commit:** `20f9d11` — `main` is in sync with `origin/main`.
- **Tests:** 10 passing (5 core, 5 server). `pnpm build` passes. Docker auth flow verified.
- **The app does not record money yet.** It logs in and shows an empty ledger.

## Stack, as built

- TypeScript everywhere. pnpm workspaces.
- `packages/core` — pure ledger engine: `Paise`, `Node`, `Transfer`, `Observation`, `netForNode`, `displayBalance`, `formatPaise`.
- `apps/server` — Node 24+, Hono, built-in `node:sqlite` (no native dep), WAL, migrations, seed.
- `apps/web` — React 19 + Vite, plain CSS. No router, no TanStack Query, no Tailwind yet.
- Auth — `scrypt` password hash, JWT HS256 (`jose`), httpOnly cookie `ledger_session`, 30 days, rate limit, origin check.
- Deploy — one Docker image, Fly, GitHub Actions.

## What works

- `GET /api/health` — public.
- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
- `GET /api/state` — protected. Returns `{ accounts, categories }` with balances. Currently empty.
- Login screen and signed-in home.
- Deploy on push/merge to `main`. CI on PRs and `main`.
- Docs-only pushes do not deploy. Manual deploy via Actions or `fly deploy`.

## Data model

```sql
nodes(id, kind, name, path, parent_id, system, created_at, updated_at, archived_at)
transfers(id, from_id, to_id, amount_paise, date, note, created_at, updated_at)
observations(id, account_id, observed_on, balance_paise, note, created_at)
schema_migrations(version, applied_at)
```

- `kind`: `asset | liability | equity | expense | income`.
- `genesis` (equity, system) and `unexplained` (expense, system) are seeded and hidden from `/api/state`.
- Display balance: asset/expense = in − out; liability/income = out − in; equity hidden.
- Money is integer paise. Dates are `YYYY-MM-DD` local strings.
- Category totals will roll up by `path` prefix. Not implemented yet.

## API

Error shape: `{ "error": { "code": "...", "message": "..." } }`.

| Method | Path | Auth |
|---|---|---|
| GET | `/api/health` | public |
| POST | `/api/auth/login` | public |
| POST | `/api/auth/logout` | public (clears cookie) |
| GET | `/api/auth/me` | protected |
| GET | `/api/state` | protected |

## Commands

```bash
pnpm install
pnpm dev                 # web :5173, api :8787, login admin/admin locally
pnpm test
pnpm build && pnpm start

# phone
adb reverse tcp:5173 tcp:5173
# open http://localhost:5173 in Chrome
```

- Local DB: `data/ledger.db` in the repo root, regardless of how the server starts.
- Production DB: `/data/ledger.db` on the Fly volume.
- `.env` is loaded from the repo root if present. See `.env.example`.
- `pnpm --filter @ledger/server auth:hash 'password'` generates an `ADMIN_PASSWORD_HASH`.

## Deploy

- Push/merge to `main` → GitHub Actions `Fly Deploy` → `flyctl deploy --remote-only`.
- PR → `.github/workflows/ci.yml` → install, test, build. No deploy.
- Docs-only changes (`*.md`, `.github/**`) do not trigger a deploy.
- Manual: `fly deploy`, or Actions → Fly Deploy → Run workflow.
- Git push to a feature branch does nothing. That is intentional.
- Production requires Fly secrets `JWT_SECRET` (32+ chars) and `ADMIN_PASSWORD` or `ADMIN_PASSWORD_HASH`. They are set. Without them the server refuses to start.
- GitHub repo secret `FLY_API_TOKEN` is set.
- Docker layer order caches `pnpm install`; a source-only deploy mostly reruns `pnpm build`.

## Decisions locked

- The ledger primitive is a **transfer**: `from`, `to`, `amount`. Every row is balanced by construction.
- `to` is the **what** (account or category), not a merchant or a tag. The payee is a note.
- One category tree, no tags or "why" dimension in v0.
- Category tree rolls up; `food` = `food/chai` + `food/chips`.
- Opening balances go through `genesis`: asset `genesis → account`, liability `account → genesis`.
- Observations are world truth. Delta = observed − book(as of date), derived, never stored. Re-observing does not erase a gap.
- Single user, INR only, online-only. No offline queue.
- Same-origin: the server serves the API and the built frontend. One deployable.
- SQLite on a Fly volume, not Postgres.
- No LLM/NLP. Explicit input.

## Next: first real ledger slice

This is the next thing to build. Goal: create an account, create a category, record a transfer, see balances move.

### Core (`packages/core`)

- `validateTransfer(fromNode, toNode, amountPaise)`: `from ≠ to`, amount > 0, at least one endpoint is a real account (asset/liability/equity); reject category → category.
- `categoryTotal(nodes, transfers, path, fromDate, toDate)`: subtree sum, net of reversals.
- Unit tests for a simple expense, a split dinner, a refund, and a rollup.

### Server

- `POST /api/nodes` — `{ id?, kind, name, parentId?, openingBalancePaise? }`.
  - Validate kind, parent, unique `path`.
  - If opening balance: create the genesis transfer in the same transaction.
  - Use `crypto.randomUUID()` for now; ULIDs later.
- `POST /api/transfers` — `{ id?, fromId, toId, amountPaise, date, note? }`.
- `GET /api/transfers?limit=&accountId=&categoryPath=&from=&to=` — register.
- Extend `GET /api/state` with category totals.
- Tests: create account with opening balance, spend, verify account balance and category total.

### Web

- Add account (name, kind, opening balance).
- Add category (name, path, parent).
- Transfer form: source, destination, amount, date, note.
- Register list.
- Show balances and category totals.

### Acceptance

- Create `upi` (asset) with opening balance ₹5,000.
- Create `food/chai` (expense).
- Record `upi → food/chai 10` for today.
- `/api/state` shows UPI ₹4,990 and food/chai ₹10.
- Works from the phone.
- Deploy.

## After that

1. **Observations + delta** — `POST /api/observations`, delta derived, UI shows book vs world.
2. **Split dinner / receivables** — `owed/rahul` accounts, three transfers from the card.
3. **PWA** — manifest, icons, service worker for the shell, install on the phone. No offline data.
4. **Backups** — Litestream to Cloudflare R2; export endpoint; test a restore.
5. **Polish** — loading/error states, empty states, category rename/reparent, remove stale nodes.

## Gotchas

- The web is **not a PWA yet**. No manifest or service worker. "Add to Home Screen" may create only a shortcut.
- `node:sqlite` needs Node 24+. The Docker image is Node 26.
- `node:sqlite` `all()` returns null-prototype objects; the existing code casts them.
- pnpm uses a local store (`.npmrc` → `.pnpm-store`) and `allowBuilds: esbuild: true` in `pnpm-workspace.yaml`.
- Docker on this machine needs `DOCKER_CONFIG=$PWD/.docker-config` because `docker-credential-desktop` is missing. That directory is gitignored.
- The local `pnpm dev` server can be stale after pulls. Restart it.
- CI and deploy run in parallel on a main push. The deploy builds the image, so build errors fail the deploy, but a failing test does not block it. PR CI is the gate. If wanted, combine into one workflow with `needs: test`.
- Fly regions: `bom` is retired, so the app is in `sin`.
- Do not commit secrets. Fly secrets hold `JWT_SECRET` and the password source.

## Suggested first message next session

> Read CHECKPOINT.md, SPEC.md, and TECH.md. Continue with the first ledger slice: `POST /api/nodes` with opening balances, `POST /api/transfers`, the register, and the matching UI. Run tests, then commit and deploy.
