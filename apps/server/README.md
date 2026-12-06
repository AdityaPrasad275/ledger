# Server

One request, one direction:

```text
HTTP route  →  application service  →  repository  →  SQLite
                      ↓
                 read model  →  JSON response
```

## Folders

```text
src/
  index.ts                 composition root: config, db, services, app, listen
  app.ts                   middleware + route mounting; no business logic
  config.ts                environment parsing and resolved policy
  errors.ts                typed application errors
  validation.ts            shared date validation

  auth/
    service.ts             login, register, rate limit, token verification
    bootstrap.ts           owner account and pre-multi-user row adoption
    users.ts               user rows; case-insensitive username lookup
    password.ts            scrypt hashing and verification
    session.ts             JWT signing and verification
    rate-limit.ts          in-memory attempt counter for login and sign-up

  ledger/
    service.ts             use cases: create node, create transfer, read state
    repository.ts          all node and transfer SQL
    read-model.ts          state and register response shapes

  http/
    types.ts               Hono request context contract
    cookies.ts             session cookie flags
    client-ip.ts           real client address for rate limits
    error-handler.ts       AppError → status + JSON
    middleware/            same-origin check, auth guard
    routes/                thin controllers

  db/
    connection.ts          SQLite connection, PRAGMAs, open + migrate
    migrations.ts          schema versions
    seed.ts                per-user genesis and unexplained nodes

scripts/
  hash-password.ts         CLI, outside the build
```

## Rules

- Routes parse input, call one service method, and choose a status. No SQL.
- Services own rules, idempotency, and transaction boundaries.
- Every repository method takes a user id; queries are scoped to it.
- Repositories are the only place with ledger SQL. The database module owns the
  connection, migrations, and the health ping.
- The read model turns domain objects into the API contract.
- Config is the only place that reads environment variables.
- Expected failures are typed errors; `http/error-handler.ts` is the only
  place that knows status codes and the JSON error shape.

## Commands

```bash
pnpm --filter @ledger/server dev
pnpm --filter @ledger/server test
pnpm --filter @ledger/server typecheck
pnpm --filter @ledger/server auth:hash 'password'
```
