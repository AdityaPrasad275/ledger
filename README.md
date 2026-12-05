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

Create a Fly app and a volume, change `app` in `fly.toml`, then:

```bash
fly volumes create data --size 1 --region bom
fly deploy
```

The database lives at `/data/ledger.db` on the volume.

## Layout

- `packages/core` — pure ledger engine. No I/O.
- `apps/server` — Hono API, SQLite, migrations.
- `apps/web` — React + Vite. PWA comes later.
