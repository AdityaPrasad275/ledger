# Technical spec — v0

**Shape.** One deployable. A Node service serves the JSON API and the built React PWA from the same origin. SQLite on a persistent volume. Account login with a JWT cookie. Deployed on Fly.io (Singapore), installable on the phone from Chrome.

Same origin is deliberate: no CORS, first-party cookies, one URL to install, one thing to deploy. The phone is a PWA, not a native app.

---

## 1. Stack

| Layer | Choice |
|---|---|
| Language | TypeScript everywhere |
| Server | Node 24+, Hono, `node:sqlite` (WAL), Zod |
| Web | React 19, Vite, Tailwind, TanStack Query, React Router, `vite-plugin-pwa` |
| Core | Pure TS package, no I/O |
| Auth | `scrypt` (Node `crypto`), JWT HS256 (`jose`), httpOnly cookie |
| Tests | Vitest, Hono test client, temp SQLite per API test |
| Repo | pnpm workspaces |

No ORM. Raw SQL with prepared statements is smaller than the schema and easier to audit.

---

## 2. Repo layout

```
apps/server       Hono app, SQLite, migrations, auth, static serving
apps/web          React PWA
packages/core     types, Zod schemas, pure ledger functions, tests
```

`core` is imported by both server and web. The server is the source of truth; the web only renders what the API returns, plus optimistic pending rows.

Root scripts: `dev`, `build`, `start`, `test`, `migrate`, `seed`, `auth:hash`.

---

## 3. Data model

```sql
nodes(
  id TEXT PRIMARY KEY,          -- ULID
  kind TEXT NOT NULL,           -- asset | liability | equity | expense | income
  name TEXT NOT NULL,
  path TEXT NOT NULL UNIQUE,    -- e.g. food/chai, upi
  parent_id TEXT REFERENCES nodes(id),
  system INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  archived_at TEXT
)

transfers(
  id TEXT PRIMARY KEY,          -- ULID, client-generated
  from_id TEXT NOT NULL REFERENCES nodes(id),
  to_id TEXT NOT NULL REFERENCES nodes(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  date TEXT NOT NULL,           -- YYYY-MM-DD, local
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)

observations(
  id TEXT PRIMARY KEY,          -- ULID, client-generated
  account_id TEXT NOT NULL REFERENCES nodes(id),
  observed_on TEXT NOT NULL,    -- YYYY-MM-DD
  balance_paise INTEGER NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
)
```

Indexes: `transfers(date)`, `transfers(from_id)`, `transfers(to_id)`, `nodes(parent_id)`, `nodes(path)`, `observations(account_id, observed_on)`.

No stored balances. Every balance and delta is derived on read. At this size, that is free.

Seed on first boot: `genesis` (equity, system), `unexplained` (expense, system). Both hidden from normal UI.

Constraints enforced in the core, not only in SQL: `from ≠ to`; at least one endpoint is a real account (asset, liability, equity); amount is a positive safe integer.

---

## 4. Core rules

One signed posting rule: every transfer adds `+amount` to `to` and `−amount` from `from`.

Display balance negates per kind:

- asset: `+to − from`
- liability: `+from − to` (positive = owed)
- expense: `+to − from` (positive = spent)
- income: `+from − to` (positive = earned)
- equity: hidden

Category total: sum over the subtree, `+to − from`, net of reversals.

Observation delta:

```
book = displayBalance(account, asOf = observation.observed_on)
delta = observation.balance_paise - book
```

Deltas are never stored. A backdated transfer changes `book` and therefore the delta. No staleness flag exists.

Validation matrix:

- Allowed: real → real, real → expense, income → real, expense → real, real → income, real → equity, equity → real, liability → equity, equity → liability.
- Rejected: category → category, same node on both sides, zero or negative amount, inactive/archived node, observation on a non-real account.

Money is `Paise`, a branded integer. Dates are `YYYY-MM-DD` strings compared lexicographically. IDs are ULIDs generated on the client so retries are idempotent.

---

## 5. API

All routes under `/api`. JSON. Errors use `{ error: { code, message, details? } }` with codes `VALIDATION`, `UNAUTHORIZED`, `NOT_FOUND`, `CONFLICT`, `INTERNAL`.

Auth:

- `POST /api/auth/login` `{ username, password }` → sets `session` cookie, returns `{ username }`.
- `POST /api/auth/logout` → clears cookie.
- `GET /api/auth/me` → `{ username }`.

Read:

- `GET /api/state` → nodes, accounts with display balance, latest observation and delta per account, category tree. One call for the home screen.
- `GET /api/transfers?limit=50&cursor=&accountId=&categoryPath=&from=&to=` → register, cursor-paginated by `(date, id)`.
- `GET /api/observations?accountId=` → history with computed deltas.
- `GET /api/categories/:id/total?from=&to=` → `{ totalPaise }`.
- `GET /api/export` → lossless JSON download.
- `GET /api/health` → `{ ok: true }`, DB ping.

Write:

- `POST /api/transfers` `{ id, fromId, toId, amountPaise, date, note? }` → 201.
- `PATCH /api/transfers/:id` `{ fromId?, toId?, amountPaise?, date?, note? }` → 200.
- `DELETE /api/transfers/:id` → 204.
- `POST /api/nodes` `{ id, kind, name, parentId?, openingBalancePaise? }` → 201. If opening balance is present, creates the genesis transfer in the same transaction.
- `PATCH /api/nodes/:id` `{ name?, archived? }` → 200. Rename cascades `path` to descendants.
- `POST /api/observations` `{ id, accountId, observedOn, balancePaise, note? }` → 201 with the computed delta.
- `DELETE /api/observations/:id` → 204.

Creates are idempotent on the client-supplied `id`: `INSERT ... ON CONFLICT(id) DO NOTHING`, then return the existing row. This is what makes the offline retry safe.

Every write returns the new row plus the affected state slice so the client can update without refetching everything.

---

## 6. Auth

Multi-user with separate ledgers. Self-serve registration; `users` and per-user ownership are in the schema.

- `ADMIN_USERNAME` (default `admin`). The password comes from `ADMIN_PASSWORD_HASH` or, failing that, `ADMIN_PASSWORD`, which is hashed at boot. Local dev defaults to `admin` / `admin`.
- `pnpm --filter @ledger/server auth:hash <password>` generates a hash.
- Passwords are scrypt-hashed with a random salt; verification uses `timingSafeEqual`.
- Login signs a JWT: `sub`, `iat`, `exp` (30 days), HS256.
- Cookie `ledger_session`: `httpOnly`, `secure` in production, `sameSite=strict`, `path=/`, 30-day max age.
- Middleware validates the cookie on every `/api` route except login, logout, and health.
- Login rate limit: 5 attempts per IP per 15 minutes, in-memory. Single machine, so a Map is enough.
- CSRF: same-origin plus `SameSite=Strict`; mutating requests also check `Origin` against the host.
- Logout clears the cookie. Re-login when the JWT expires. No refresh token in v0.
- In production, missing `JWT_SECRET` (32+ characters) or a password source makes the server refuse to start.

A hosted app with no auth is not acceptable, even for one person. This is the minimum.

---

## 7. Phone and PWA

PWA via `vite-plugin-pwa`:

- Manifest with name, icons, `display: standalone`, theme, `start_url: /`.
- Service worker precaches the app shell; `registerType: 'prompt'` so updates are explicit.
- Install from Chrome on Android ("Install app"); on iOS, from Safari ("Add to Home Screen").
- **Online-only.** Reads and writes require the network. No IndexedDB queue, no cached ledger state.
- If offline, the shell opens and shows a clear "you're offline" state. It never shows stale balances.
- TanStack Query keeps server state in memory for the session; a reload refetches.
- Client ULIDs are still used on creates, so a double-submit or retry is idempotent. That is not an offline queue; it is just safe retries.

---

## 8. Hosting

Fly.io, region `sin` (Singapore; `bom` is retired), one machine, one volume.

```toml
app = "ap27-simply-ledger"
primary_region = "sin"

[mounts]
  source = "data"
  destination = "/data"

[http_service]
  internal_port = 8787
  force_https = true
  auto_stop_machines = 'off'
  min_machines_running = 1

[[vm]]
  cpu_kind = "shared"
  cpus = 1
  memory_mb = 256
```

- Volume: created by `fly launch`; for a fresh app, `fly volumes create data --size 1 --region sin`.
- Secrets: `JWT_SECRET`, a password source (`ADMIN_PASSWORD` or `ADMIN_PASSWORD_HASH`), plus R2 credentials for backups.
- One Docker image: build web and server, copy `dist`, run Node.
- The server serves `apps/web/dist` with SPA fallback; `/api/*` goes to Hono.
- SQLite at `/data/ledger.db`, WAL, `synchronous=NORMAL`, `busy_timeout=5000`, `foreign_keys=ON`.
- Migrations run at boot inside a transaction, tracked in `schema_migrations`. Single machine, no race.
- Cost: roughly $2–4/month plus pennies for R2.

**Backups.** Litestream replicates SQLite continuously to Cloudflare R2 (S3-compatible). The container entrypoint restores if the DB is missing, then runs `litestream replicate -exec "node ..."`. Also expose `GET /api/export` as a user-level backup. Test a restore into a fresh volume before calling v0 done.

---

## 9. Local dev

```
pnpm install
pnpm dev          # server on 8787, web on 5173 with /api proxy
pnpm test
pnpm build && pnpm start   # prod-like, server serves the built web app
```

- `apps/web/vite.config.ts` proxies `/api` to `http://localhost:8787`.
- `.env.local` for `JWT_SECRET`, `ADMIN_PASSWORD_HASH`, `DATA_DIR=./data`.
- `.env.example` committed; real secrets never are.
- Local DB at `./data/ledger.db`, gitignored.
- `pnpm seed` creates `genesis` and `unexplained` if missing. Accounts and categories are created through the app.

**Phone dev without deploying:**

1. Enable USB debugging, connect the phone.
2. `adb reverse tcp:5173 tcp:5173`.
3. Open `http://localhost:5173` in Chrome on the phone.

Localhost is a secure context, so service workers and install work. The Vite proxy forwards `/api` to the PC. No LAN, no HTTPS setup.

Prod-like test: `pnpm build && pnpm start`, then `adb reverse tcp:8787 tcp:8787`, open `http://localhost:8787`.

---

## 10. Testing

- **Core (Vitest):** display balance per kind, category rollup, refund reversal, split dinner, observation delta, backdated correction, validation matrix, export/import identity. Optional property tests for sums and round-trips.
- **API (Vitest + temp SQLite):** login, auth guard, transfer CRUD, balance in `/api/state`, observation delta, idempotent retry, validation errors, export.
- **PWA (manual checklist):** install, online load, offline shows the offline message (not stale data), update prompt.
- **Ops:** restore from Litestream into a fresh volume; deploy from a clean checkout.

The product spec's acceptance list is the test list. If it isn't tested, it isn't guaranteed.

---

## 11. Milestones

**M0 — skeleton.** Monorepo, core types and invariants, migrations, seed, core tests. No UI.

**M1 — deploy early.** Auth, `/api/state`, login screen, empty shell. Deploy to Fly, install on the phone. This proves the whole deployment/phone path before any ledger UI exists.

**M2 — the ledger.** Nodes and transfers API, accounts and categories UI, the transfer input, register, account balances.

**M3 — the gap.** Category totals, observations API and UI, delta display, genesis opening balances.

**M4 — phone app.** PWA install, shell cache, export/import.

**M5 — hardening.** Litestream backups, restore test, rate limits, error handling, docs.

Deploying in M1 is deliberate. The phone path is the riskiest unknown; find out early.

---

## 12. Decisions and risks

- **Online-only.** No queue, no sync engine. The phone needs network to read or write. Deliberate simplification; add offline later if it actually hurts.
- **SQLite, one machine.** Correct for a personal app with a handful of users. Litestream covers the volume-loss case. If multi-user ever happens, move to Postgres then, not now.
- **JWT expiry.** 30 days, no refresh. Re-login is acceptable for a personal app. The token lives in an httpOnly cookie, never localStorage.
- **Timezones.** The client sends the local date. The server never infers "today". Store dates as strings.
- **PWA staleness.** Prompt on update; never silently swap the app under the user.
- **No multi-user.** Admin comes from env. Adding users later means a users table and a migration, not a rewrite.
- **Money.** Integer paise with a branded type. A lint rule or a small money module prevents rupees/paise mixups.
