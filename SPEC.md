# Product spec — v0

**One line.** A personal ledger that records money movements as transfers, keeps exact book balances, and shows the gap against the outside world without ever hiding it.

---

## 1. Primitives

**Account** — a place money can sit, or a claim on money.

- *Real account*: an asset (UPI, cash, investments, receivables), a liability (credit card, payables), or equity (the hidden genesis account).
- *Category*: an expense or income bucket. The outside of the books. Has a total, not a balance. Forms a tree.
- One currency: INR. Amounts are integer paise.
- `genesis`: a hidden equity account. Every opening balance is a transfer from or to it. Never shown in reports.

**Transfer** — the only write that moves money.

`from`, `to`, `amount` (positive integer paise), `date` (local calendar date), `note` (free text, optional).

Every transfer balances by construction. No other write moves money.

**Observation** — a dated statement of what the outside world says an account's balance is.

`account`, `observed_on`, `balance`. This is the world truth. It never changes the book.

**Event** — a real-world happening, recorded as one or more transfers. v0 does not group them.

The note is free text for humans. It is not a query dimension.

---

## 2. Semantics

- Real → real: a movement between your own pockets. Not income, not expense.
- Real → expense category: expense.
- Income category → real: income.
- Expense category → real: reversal (refund). Reduces that category's total.
- Real → income category: reversal of income.
- Category → category: invalid.
- `from` = `to`: invalid.
- Paying from a liability (a card) increases what you owe.
- A transfer between `genesis` and a real account sets an opening balance.
- A transfer between a real account and `unexplained` is an explicit adjustment. It is allowed, but never automatic.

A ₹3,000 card dinner split three ways is three transfers from the card: ₹1,000 to the dinner category, ₹1,000 to each receivable.

---

## 3. Invariants

1. Amounts are integer paise. No floating point in storage or arithmetic.
2. Every transfer has one `from`, one `to`, one positive `amount`; `from ≠ to`.
3. An unbalanced transfer cannot exist. Every transfer balances by construction.
4. A category's total equals transfers into it, minus transfers out of it, plus the same for all descendants. It is net of reversals.
5. Display balance by kind:
   - asset: inflows − outflows
   - liability: outflows − inflows (positive = owed)
   - expense: inflows − outflows (positive = spent)
   - income: outflows − inflows (positive = earned)
   - equity: signed, hidden
6. Only a transfer changes the book. An observation never changes it.
7. One ledger, one user, one currency.

---

## 4. Responsibility

The app owns the truth of the arithmetic and the visibility of the gap. The user owns the truth of the events and the observations.

**The app is responsible for:**

- Enforcing every invariant and refusing writes that break them.
- Computing book balances, category totals, and deltas exactly.
- Always showing the latest observation and the delta for every observed account.
- Never adjusting the book silently.
- Exporting and importing the ledger losslessly.

**The user is responsible for:**

- Recording every movement they want counted.
- Assigning the category.
- Recording observations from the real world.
- Deciding how to resolve a gap.

---

## 5. Guarantees

1. **Exactness.** Every book balance and total equals the exact sum of recorded transfers. No estimates, no interpolation, no rounding in storage.
2. **Balance.** The ledger is always balanced. An unbalanced state cannot be represented.
3. **Rollup.** A category total equals its subtree exactly. Each transfer belongs to exactly one category; no double counting.
4. **Two truths.** For every observed account, the app shows the book balance and the observed balance as of the observation date, and the delta between them. The delta is never hidden.
5. **No silent correction.** Only a transfer changes the book. Re-observing re-measures the gap; it does not erase it. The app never adjusts the book on its own.
6. **Honesty.** The app never asserts completeness. It shows the last observed date and the current delta per account.
7. **Portability.** Export is complete and lossless. Re-importing it reproduces the ledger exactly.
8. **Backdated correction.** Adding, editing, or deleting a transfer recomputes every affected delta. There is no separate "stale" state.
9. **Determinism.** The same ledger and the same query produce the same result.

---

## 6. Observation and delta

For each real account:

- `observed_balance` = the true outside balance at `observed_on`.
- `book_balance(D)` = the display balance derived from transfers dated on or before D.
- `delta = observed_balance − book_balance(observed_on)`.

**Rules:**

- The delta is derived, never stored as truth.
- Re-observing re-measures; it does not zero the delta.
- The delta goes to zero only when the book changes: by recording the missing transfer(s), or by an explicit adjustment to `unexplained`.
- For a credit card, `observed_balance` is the statement's total due on the statement date, not the current balance.
- `unexplained` is a system expense category. It is used only for deliberate adjustments. Its running total measures accepted leakage.
- Date ranges are inclusive of both endpoints.

---

## 7. Not promised

- That every real movement is recorded. Only the user can do that.
- That categories are correct.
- Market value of investments. Investments are tracked at contributed cost.
- Bank connectivity or automatic import.
- Multi-user, sharing, multi-currency.
- Budgets, forecasts, advice.
- Natural-language input.

---

## 8. v0 scope

- Create accounts and categories.
- Record, edit, delete transfers.
- Record observations.
- Book balances.
- Category total for a date range.
- Delta per observed account.
- Genesis opening balances.
- Lossless export and import.

No grouping, tags, budgets, automatic import, or investment valuation in v0.

---

## 9. Acceptance

v0 is done when:

- A month of transfers produces book balances equal to the exact sums.
- A split card dinner leaves the card owed the full amount and the food total at the user's share.
- A category total equals the sum of its leaves.
- An observation's delta is visible; a backdated correction recomputes it to zero without re-observing.
- Re-observing with the same book leaves the gap unchanged.
- Genesis opening balances preserve "only transfers move the book."
- Export → import is identical.
- No operation can produce a fractional paise or an unbalanced row.
