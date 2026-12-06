# Web

One screen at a time, one snapshot behind all of them.

```text
signed out  App → LoginScreen | SignUpScreen
signed in   URL → routes.ts → Shell → screen → ledger snapshot → api/client.ts → JSON
                                     ↓
                       form POST → server returns state → snapshot replaced
```

## Folders

Folders are named after the product, not the technology. A screen is a file
when it owns one thing, and a folder when it owns a screen plus its form.

```text
src/
  main.tsx            React root, imports the four stylesheets in order
  app/
    App.tsx           session gate: loading, then login/sign-up or the shell
    Shell.tsx         signed-in chrome: top bar, five tab panels, tab bar
    TabBar.tsx        navigation and sign out: props in, markup out
    routes.ts         tab ids, paths, History API routing, document title
  api/
    client.ts         fetch wrapper and ApiError
    contract.ts       wire types; mirrors the server's read model
  lib/
    money.ts          rupee parsing and money formatting
    dates.ts          local calendar dates and date formatting
    operations.ts     operation payloads and the sentence preview
  state/
    LedgerProvider.tsx  the one server-state snapshot, load and error flags
    useLedger.ts        the context shape and its hook
  screens/
    LoginScreen.tsx   sign in, or switch to sign-up
    SignUpScreen.tsx  create an account; shows the code field when required
    NetScreen.tsx     one per tab. Read the snapshot, lay out the screen, pass
                      callbacks. No fetch, no formatting rules.
    accounts/         AccountsScreen.tsx + AccountForm.tsx + SetBalanceForm.tsx
    categories/       CategoriesScreen.tsx + CategoryForm.tsx
    record/           RecordScreen.tsx + OperationForm.tsx
    register/         RegisterScreen.tsx + RegisterList.tsx
  styles/
    tokens.css        colors, fonts, shadows; light and dark
    base.css          reset and document typography
    components.css    rows, panels, fields, buttons, entries
    screens.css       the shell and the five screens
```

## Rules

- One transport: every request goes through `api()` in `api/client.ts`. No
  component calls `fetch`.
- Failures reach the user through `messageOf(err, fallback)` in `lib/errors.ts`:
  the server's message when it sent one, ours otherwise.
- `api/contract.ts` mirrors the server's read model. It is a wire contract, not
  a UI model; the UI derives display values from it.
- `state/LedgerProvider.tsx` is the only owner of server state. Screens get one
  mutation entry, `applyWrite`: it replaces the snapshot with what the server
  returned and decides whether the register is now stale. No screen knows how
  to refetch.
- Screens orchestrate: read the snapshot, choose layout, wire callbacks.
- Each form holds one `draft` object and patches it (`patch({ amount: "" })`)
  instead of one `useState` per field. The form validates before the POST; the
  server is still the source of truth, and success is reported through
  `onSaved`.
- Record has four modes — spend, receive, move, refund. Each mode builds one
  operation (`lib/operations.ts`) and posts it to `/api/operations`. The form
  never builds `fromId`/`toId`; the server maps the operation to a transfer.
  The sentence preview is the contract the user reads before saving.
- Display components are pure. `RegisterList` and `TabBar` take props and return
  markup.
- The web never recomputes ledger math. Balances and totals arrive from the
  API; `@ledger/core` owns the money primitives, and `lib/money.ts` only formats.
- Account balances are signed. The account list shows the number; negative means
  owed. **Set balance** sends the number to `/api/accounts/:id/balance`; the
  server computes the delta and posts the adjustment. The form does not do the
  arithmetic.
- Tabs are routes without a router. `app/routes.ts` maps path ⇄ tab, and the
  server's SPA fallback makes refresh, deep links, and Back work.
- No router, no data-fetching library, no CSS framework. Each is a deliberate
  skip at this size, not an oversight.

## Cascade

`main.tsx` imports the four sheets in order: tokens, base, components, screens.
That order is the dependency graph; do not reorder it. New rules go in the sheet
for their role, not at the bottom of the last file.

## Commands

```bash
pnpm --filter @ledger/web dev
pnpm --filter @ledger/web build
pnpm --filter @ledger/web typecheck
pnpm --filter @ledger/web test
```
