# Checkpoint — 6 Dec 2026

This is the handoff. Read [SPEC.md](./SPEC.md) for the product truth and [TECH.md](./TECH.md) for the plan. This file is where the build actually is.

## Latest slice — accounts (6 Dec)

The app is multi-user. `users` is a real table, `POST /api/auth/register` creates
an account and its own `genesis`/`unexplained` nodes, and every node and transfer
carries a `user_id`. The repository scopes every read and write to the signed-in
user, so another user's id behaves like a missing row. The owner login is still
bootstrapped from `ADMIN_*` and adopts all pre-existing rows on first boot;
optional `SIGNUP_CODE` gates registration. 155 tests pass (35 core, 94 server,
26 web). Migration 3 rebuilds `nodes` for `UNIQUE(user_id, path)`, so two people
can both have a `food` category.

Follow-up hardening: app rate limits now key on `Fly-Client-IP` — the first
`X-Forwarded-For` entry is client-controlled, so a fake value per attempt used
to reset the limit. The API rejects bodies over 32 KB, and `fly.toml` caps
in-flight requests plus runs a `/api/health` check.

## Previous slice — four operations (6 Dec)

The write path is now `POST /api/operations` with four shapes: **spend, receive, move, refund**. A transfer stores `counterparty`; the register derives `operation` from the endpoints. The Record screen has four modes with a sentence preview, and the register is category-first (arrows only for moves). Accounts are signed (negative = owed); they are created by name at zero, and a **Set balance** action posts a visible `genesis ↔ account` adjustment. 127 tests pass (35 core, 66 server, 26 web); commits `3d2c078`, `d1873a8`, `96f9102`.

The counts and commits in the status below predate this slice.

Deferred: owing, participants, settlement, and multiplayer. See [TO_THINK_ABOUT.md](./TO_THINK_ABOUT.md). The event-by-event model keeps solo card bills exact; group expenses can be exact too if the reimburse events are recorded.

## Status

- **Live:** https://ap27-simply-ledger.fly.dev — deployed from `main` at `4dfcf97`; Fly Deploy succeeded on 6 Dec 2026.
- **Repo:** https://github.com/AdityaPrasad275/ledger
- **Fly app:** `ap27-simply-ledger`, region `sin` (Mumbai `bom` is retired), volume `data` mounted at `/data`.
- **Main:** `4dfcf97` — merge of PR #2 (`refactor/backend`). In sync with `origin/main`.
- **Checkpoint branch:** `checkpoint`, cut from `main`. Holds this doc only, so this exact state is easy to return to.
- **Frontend branch:** `refactor/frontend`, ten commits on top of `main` plus the checkpoint doc merge. Reorganises the web into layers and consolidates the forms; behavior unchanged, 89 tests green. Not merged.
- **Tests:** 89 passing (23 core, 52 server, 14 web). `pnpm test` and `pnpm build` pass. CI is green on `4dfcf97`, the last green `main`; this branch is not merged yet.
- **Production smoke check:** `/api/health` returns `{ ok: true, db: true }`.
- **The app records money end to end.** Accounts, categories, transfers, register, balances, and category totals work. The web is a five-tab shell; layering is documented in [apps/web/README.md](./apps/web/README.md).

## Stack, as built

- TypeScript everywhere. pnpm workspaces.
- `packages/core` — pure ledger engine: `Paise`, `Node`, `Transfer`, `Observation`, `netForNode`, `displayBalance`, `formatPaise`, `validateTransfer`, `categoryTotal`.
- `apps/server` — Node 24+, Hono, built-in `node:sqlite` (no native dep), WAL, migrations, seed. Layering is documented in [apps/server/README.md](./apps/server/README.md).
- `apps/web` — React 19 + Vite, plain CSS. No router dependency, no TanStack Query, no Tailwind. Tabs use the History API.
- Auth — `scrypt` password hash, JWT HS256 (`jose`), httpOnly cookie `ledger_session`, 30 days, login rate limit, same-origin check.
- Deploy — one Docker image, Fly, GitHub Actions.

## Backend layout

The `refactor/backend` work is merged. The API contract, database schema, and web app did not change.

```text
apps/server/src/
  index.ts          composition root: config, db, services, app, listen
  app.ts            middleware + route mounting only
  config.ts         environment parsing and resolved cookie policy
  errors.ts         typed application errors
  validation.ts     shared date validation
  auth/             login service, password, session, rate limiter
  ledger/           service, repository, read model
  http/             types, cookies, error handler, middleware, routes
  db/               connection, migrations, seed
  test/             test helpers, excluded from the build
```

Request story:

```text
HTTP route → ledger/auth service → repository → SQLite
                        ↓
                   read model → JSON
```

Rules worth keeping:

- Routes parse input, call one service, choose a status, and send a response. No SQL.
- Services own rules, idempotency, and transaction boundaries.
- Repositories own SQL.
- Read models own the `/api/state` and register response shapes.
- Config is the only place that reads environment variables.
- Expected failures are typed errors; `http/error-handler.ts` is the only place that knows status codes and JSON error shape.

## Frontend layout

The web is a five-tab shell over one server snapshot. No router dependency, no data-fetching library, no state library, no CSS framework. The whole data layer is about 100 lines in `state/LedgerProvider.tsx`. Details: [apps/web/README.md](./apps/web/README.md).

```text
apps/web/src/
  main.tsx            React root and the global stylesheet
  app/
    App.tsx           session gate: loading | LoginScreen | shell
    Shell.tsx         signed-in chrome: top bar, tab panels, tab bar
    TabBar.tsx        navigation and sign out (pure)
    routes.ts         tab ids, paths, History API routing
  api/
    client.ts         fetch wrapper and ApiError
    contract.ts       wire types; mirrors the server read model
  lib/
    money.ts          rupee parsing and money formatting
    dates.ts          local calendar dates and date formatting
  state/
    LedgerProvider.tsx  the one server-state snapshot, loading and error flags
    useLedger.ts        the context shape and its hook
  screens/
    LoginScreen.tsx   the signed-out screen
    NetScreen.tsx     one per tab: reads the snapshot, lays out, passes callbacks
    accounts/         screen + form
    categories/       screen + form
    record/           screen + form
    register/         screen + list
  styles/
    tokens.css        colors, fonts, shadows; light and dark
    base.css          reset and document typography
    components.css    rows, panels, fields, buttons, entries
    screens.css       the shell and the five screens
```

Render story:

```text
URL → routes.ts → Shell → matching screen → ledger snapshot → api/client.ts → JSON
                                      ↓
                            form POST → server returns state → snapshot replaced
```

Rules worth keeping:

- One transport: every request goes through `api()` in `api/client.ts`. No component calls `fetch`.
- `api/contract.ts` is a wire contract that mirrors the server's read model. It is not a UI model.
- `state/LedgerProvider.tsx` is the only owner of server state. Screens get one mutation entry, `applyWrite`: it replaces the snapshot with what the server returned and decides whether the register is now stale. No screen knows how to refetch.
- Screens orchestrate: read the snapshot, choose layout, wire callbacks. No `fetch`, no formatting rules.
- Each form holds one `draft` object and patches it instead of one `useState` per field. The form validates before the POST; the server is still the source of truth.
- Display components are pure. `RegisterList` and `TabBar` take props and return markup.
- The web never recomputes ledger math. Balances and totals arrive from the API; `@ledger/core` owns the money primitives.
- Tabs are routes without a router. The server's SPA fallback makes refresh, deep links, and Back work.

Adding a screen means one folder here and one line in `app/routes.ts`. That is the whole cost.

## What works

- `GET /api/health` — public.
- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
- `GET /api/state` — protected. Returns `{ accounts, categories }` with balances and all-time totals.
- `POST /api/nodes` — accounts and categories, with optional `genesis` opening balance.
- `POST /api/transfers` — validated, idempotent on a client id.
- `GET /api/transfers` — register with `limit`, `accountId`, `categoryPath`, `from`, `to`.
- Login screen and a five-tab signed-in app: **Net, Accounts, Record, Categories, Register**.
- Tabs share one in-memory snapshot. Switching tabs does not refetch; writes replace the snapshot from the server response.
- Tabs are URL-backed (`/accounts`, `/record`, etc.), so refresh, deep links, and Back work.
- Bottom tab bar on the phone; left rail on desktop.
- Add account, add category, record transfer, register, net position, balances, and rolling category totals.
- Deploy on push/merge to `main`. CI on PRs and `main`.
- Docs-only pushes do not deploy. Manual deploy via Actions or `fly deploy`.

Not yet: observations and deltas, editing/deleting transfers, date-ranged category totals, PWA install, backups, export/import.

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
- Category totals roll up by `path` prefix and are all-time in this slice. Date-ranged totals will come with observations.
- Category paths are derived from name + parent; `food/chai` is created by adding `chai` under `food`.
- The `observations` table exists but is unused.

## API

Error shape: `{ "error": { "code": "...", "message": "...", "details"?: ... } }`.

| Method | Path | Auth |
|---|---|---|
| GET | `/api/health` | public |
| GET | `/api/auth/config` | public (is a sign-up code required) |
| POST | `/api/auth/login` | public |
| POST | `/api/auth/register` | public (optional `SIGNUP_CODE`) |
| POST | `/api/auth/logout` | public (clears cookie) |
| GET | `/api/auth/me` | protected |
| GET | `/api/state` | protected |
| POST | `/api/nodes` | protected |
| POST | `/api/transfers` | protected |
| GET | `/api/transfers` | protected |

## Commands

```bash
pnpm install
pnpm dev                 # web :5173, api :8787, login admin/admin locally
pnpm test                # builds core, then runs all specs
pnpm build && pnpm start

# phone
adb reverse tcp:5173 tcp:5173
# open http://localhost:5173 in Chrome
```

- Local DB: `data/ledger.db` in the repo root, regardless of how the server starts.
- Production DB: `/data/ledger.db` on the Fly volume.
- `.env` is loaded from the repo root if present. See `.env.example`.
- `pnpm --filter @ledger/server auth:hash 'password'` generates an `ADMIN_PASSWORD_HASH`.
- `NODE_ENV` must be `development`, `test`, or `production`. Unknown values fail at boot.

## Deploy

- Push/merge to `main` → GitHub Actions `Fly Deploy` → `flyctl deploy --remote-only`.
- PR → `.github/workflows/ci.yml` → install, test, build. No deploy.
- Docs-only changes (`*.md`, `.github/**`) do not trigger a deploy.
- Manual: `fly deploy`, or Actions → Fly Deploy → Run workflow.
- Git push to a feature branch does nothing. That is intentional.
- Production requires Fly secrets `JWT_SECRET` (32+ chars) and `ADMIN_PASSWORD` or `ADMIN_PASSWORD_HASH`. They are set. Without them the server refuses to start.
- GitHub repo secret `FLY_API_TOKEN` is set.
- Docker layer order caches `pnpm install`; a source-only deploy mostly reruns `pnpm build`.
- Latest known runs: CI `47613205926` success; Fly Deploy `47613205908` success, both on `4dfcf97`.

## Decisions locked

- The ledger primitive is a **transfer**: `from`, `to`, `amount`. Every row is balanced by construction.
- `to` is the **what** (account or category), not a merchant or a tag. The payee is a note.
- One category tree, no tags or "why" dimension in v0.
- Category tree rolls up; `food` = `food/chai` + `food/chips`.
- Opening balances go through `genesis`: asset `genesis → account`, liability `account → genesis`.
- Observations are world truth. Delta = observed − book(as of date), derived, never stored. Re-observing does not erase a gap.
- Multi-user with **separate ledgers**: one env-bootstrapped owner plus self-serve accounts. INR only, online-only. No offline queue.
- Same-origin: the server serves the API and the built frontend. One deployable.
- SQLite on a Fly volume, not Postgres.
- No LLM/NLP. Explicit input.
- Security: httpOnly `SameSite=Strict` session cookie, `Secure` in production; `Origin` check on mutations; login and sign-up rate limits keyed on `Fly-Client-IP`; 32 KB API body cap; prepared SQL; typed errors that do not leak internals; Fly concurrency cap and `/api/health` health checks.

## Input mechanics — built

- Account creation: name only; starts at 0. No bank check at creation.
- Balances are signed: negative means owed. The account list and Net screen use the sign; no asset/liability labels in the UI.
- **Set balance** on an account row: enter what the bank says (negative if you owe). The app computes the delta and posts a visible `genesis ↔ account` transfer labeled "Balance adjustment."
- Re-setting to the same number is a no-op; a later set posts another adjustment.
- The DB still stores `asset`/`liability` as an internal label; the API and UI no longer expose it.

## Next

1. **Observations + delta** — `POST /api/observations`, `GET /api/observations`, delta derived, UI shows book vs world. This is the next product slice.
2. **Transfer edit/delete** — `PATCH`/`DELETE`, recompute deltas.
3. **Date-ranged category totals** — `from`/`to` on category totals.
4. **Split dinner / receivables** — `owed/rahul` accounts, three transfers from the card.
5. **PWA** — manifest, icons, service worker for the shell, install on the phone. No offline data.
6. **Backups** — Litestream to Cloudflare R2; export endpoint; test a restore.
7. **Polish** — loading/error states, empty states, category rename/reparent, remove stale nodes. Also: `formatMoney` renders `1,250.50` as `1,250.5`; a `minimumFractionDigits: 2` in `apps/web/src/lib/money.ts` fixes it, and the spec pins the current behavior.

## Gotchas

- **Back up the Fly volume before deploying migration 3.** It rebuilds `nodes`.
  The upgrade was tested against a copy of the local DB: rows are adopted by the
  owner, system nodes are reused, and a second boot is a no-op.
- **Changing `ADMIN_USERNAME` creates a new owner** rather than renaming the old
  one. Existing data stays with the old login.
- **Backups are not implemented.** The Fly volume is the only copy. This is the biggest real risk.
- The web is **not a PWA yet**. No manifest or service worker. "Add to Home Screen" may create only a shortcut.
- **`TECH.md` is stale on the web.** It lists Tailwind, TanStack Query, React Router, and `vite-plugin-pwa`. The build uses plain CSS, a context, the History API, and no service worker. `TECH.md` is the original plan; this file is what exists.
- All five tab panels stay mounted and are hidden with `hidden`, so every screen's effects run on load. Deliberate: a half-typed form survives a tab switch.
- `node:sqlite` needs Node 24+. The Docker image is Node 26.
- `node:sqlite` `all()` returns null-prototype objects; the repository casts them.
- Register ordering is `date DESC, created_at DESC, id DESC`. When two rows share a date and `created_at` millisecond, the id decides. Specs should not assume where opening rows land among same-date transfers.
- pnpm uses a local store (`.npmrc` → `.pnpm-store`) and `allowBuilds: esbuild: true` in `pnpm-workspace.yaml`.
- Docker on this machine needs `DOCKER_CONFIG=$PWD/.docker-config` because `docker-credential-desktop` is missing. That directory is gitignored.
- The local `pnpm dev` server can be stale after pulls. Restart it.
- CI and deploy run in parallel on a main push. The deploy builds the image, so build errors fail the deploy, but a failing test does not block it. PR CI is the gate.
- Fly regions: `bom` is retired, so the app is in `sin`.
- Do not commit secrets. Fly secrets hold `JWT_SECRET` and the password source.
- Test helper folder `apps/server/src/test` and `*.test.ts` files are excluded from the server build.

## Suggested first message next session

> Read CHECKPOINT.md, SPEC.md, and TECH.md. Continue with observations and delta: `POST /api/observations`, the derived delta, and the book-vs-world UI. Start from `main` after merging `refactor/frontend`, which reorganises the web without changing behavior.
