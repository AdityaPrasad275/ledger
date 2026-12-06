# Ledger

A personal ledger. Each account has its own private ledger: SQLite, a JWT cookie, and a React frontend.

The product spec is [SPEC.md](./SPEC.md). The technical plan is [TECH.md](./TECH.md). Current status and next steps: [CHECKPOINT.md](./CHECKPOINT.md).

## What works right now

- Create-your-own account with a JWT cookie; each account has a separate ledger.
- The owner login is bootstrapped from `ADMIN_*`; anyone else can sign up, optionally
gated by a `SIGNUP_CODE`.
- Accounts are just accounts with a signed balance: create one by name, it starts
  at zero. Negative means you owe. **Set balance** enters what the bank says and
  records the difference as a visible balance adjustment.
- Create expense and income categories, nested under a parent. The path is
  derived from the name and parent (`food` → `food/chai`).
- Record four operations: spend, receive, move, and refund/reimburse. Spend and
  receive carry an optional counterparty (the payee or payer) and a sentence
  preview. A spend from a card or a person is how "I owe" gets recorded.
- A register, newest first: category-first for spend/receive/refund, `from → to`
  for moves. Filterable by account, category subtree, or date.
- Account balances (signed) and category totals that roll up the subtree.
- A five-tab shell: Net, Accounts, Record, Categories, Register. Tabs are
  URL-backed, share one in-memory snapshot, and never refetch on a switch.
  Bottom bar on the phone, left rail on desktop.
- `GET /api/state` returns accounts and categories with totals; `POST
  /api/operations` and `POST /api/accounts/:id/balance` return the updated state.

Not yet: editing or deleting transfers, observations and deltas, the
participant/owing UI, export/import, and the PWA shell. Owing and multiplayer
are in [TO_THINK_ABOUT.md](./TO_THINK_ABOUT.md).

## Local development

Requires Node 24+ and pnpm 11+.

```bash
pnpm install
pnpm dev
```

- Web: http://localhost:5173
- API: http://localhost:8787/api/health

Default local login: `admin` / `admin`.

The Vite dev server proxies `/api` to the API, so the browser sees one origin.

The local database is created at `data/ledger.db` in the repo root, no matter how the server is started.

### Phone

With the phone connected over USB and USB debugging enabled:

```bash
adb reverse tcp:5173 tcp:5173
```

That makes `localhost:5173` on the phone forward over USB to `localhost:5173` on the computer, so the phone loads the Vite dev server. Because the origin is localhost, it is a secure context: install and service-worker features work. The Vite proxy then sends `/api` to the API on the computer.

Open `http://localhost:5173` in Chrome on the phone.

## Build and run

```bash
pnpm build
pnpm start
```

The server serves the built web app at http://localhost:8787.

## Tests

```bash
pnpm test
```

## Auth

Accounts live in the database. The owner account is created on boot from
`ADMIN_USERNAME` + `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH`); everyone else
signs up in the app. Each account gets its own accounts, categories, register,
and private system nodes, so one person's data is invisible to another.

`SIGNUP_CODE` is optional. When set, creating an account requires that code.
When unset, anyone who can reach the app can sign up, rate limited per IP.

Local dev needs nothing: if `ADMIN_PASSWORD` and `ADMIN_PASSWORD_HASH` are unset, the dev password is `admin`.

Production needs secrets:

```bash
fly secrets set JWT_SECRET="$(openssl rand -hex 32)" ADMIN_PASSWORD="a long passphrase" --app ap27-simply-ledger
```

Or generate a hash and set `ADMIN_PASSWORD_HASH` instead:

```bash
pnpm --filter @ledger/server auth:hash 'a long passphrase'
```

If the production secrets are missing, the server refuses to start. `JWT_SECRET` must be at least 32 characters in production.

## Deploy

The app is `ap27-simply-ledger` on Fly, in Singapore (`sin`; Mumbai `bom` is retired). The 1 GB `data` volume is mounted at `/data`.

Manual deploy:

```bash
fly deploy
```

Push-to-deploy: `.github/workflows/fly-deploy.yml` deploys on pushes to `main`. Add a `FLY_API_TOKEN` repository secret (`fly tokens create deploy -x 999999h`) for it to work.

### What triggers a deploy

- Push or merge to `main` → deploy, unless the only changes are `*.md` or `.github/**`.
- Push to a feature branch → nothing. Safe to iterate.
- Pull request → `.github/workflows/ci.yml` runs tests and a build. No deploy.
- Manual → `fly deploy`, or Actions → Fly Deploy → Run workflow.

Deploys rebuild the Docker image on Fly's remote builder. Layers are cached; the manifest-first Dockerfile means a source-only change skips `pnpm install` and mostly just runs `pnpm build`.

The production database is `/data/ledger.db`, set by `DATABASE_PATH` in `fly.toml`. The local database is `data/ledger.db` in the repo root.

## Layout

- `packages/core` — pure ledger engine. No I/O.
- `apps/server` — Hono API, SQLite, migrations, auth. Layering: [apps/server/README.md](./apps/server/README.md).
- `apps/web` — React + Vite. PWA comes later.
