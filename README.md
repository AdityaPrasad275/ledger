# Ledger

A personal ledger. This is the v0 walking skeleton: one API, one SQLite file, one React page.

The product spec is [SPEC.md](./SPEC.md). The technical plan is [TECH.md](./TECH.md).

## What works right now

- `GET /api/health` checks the API and SQLite.
- A React page that calls it.
- Schema migrations and the seed (`genesis`, `unexplained`).

Nothing else yet.

## Local development

Requires Node 24+ and pnpm 11+.

```bash
pnpm install
pnpm dev
```

- Web: http://localhost:5173
- API: http://localhost:8787/api/health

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

## Deploy

Change `app` in `fly.toml` to a unique name, then:

```bash
fly volumes create data --size 1 --region bom
fly deploy
```

- `fly volumes create` makes a 1 GB persistent disk named `data` in Mumbai. `fly.toml` mounts it at `/data`, so the SQLite file survives deploys and restarts.
- `fly deploy` builds the Dockerfile, pushes the image, starts the machine with the volume attached, and routes HTTPS to port 8787.

The production database is `/data/ledger.db`, set by `DATABASE_PATH` in `fly.toml`. The local database is `data/ledger.db` in the repo root.

## Layout

- `packages/core` — pure ledger engine. No I/O.
- `apps/server` — Hono API, SQLite, migrations.
- `apps/web` — React + Vite. PWA comes later.
