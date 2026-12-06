# To think about — owing, participants, settlement, and multiplayer

**Status:** deferred. Not v0. The four operations stay. This is the thinking space.

## The roles in every event

- **Payer** — who fronted the money. An account.
- **Payee** — who received it. A counterparty (bus conductor, restaurant). Not a cost-bearer.
- **Participants** — who bears the cost, with shares.

A solo spend: participants = `{you}`. A group dinner: participants = `{you, Rahul}`, shares ₹5,000 each.

The payee is **not** a participant. The bus conductor receives the fare; you bear the cost. The restaurant receives ₹10,000; you and Rahul bear the cost. Keeping those roles separate is what stops the model from becoming Splitwise.

## The simpler model: record the events, not the split

No participant UI. No "who paid / total / split equally / by percentage." Record what happened, one event at a time.

The ₹10,000 dinner with Rahul and Priya, paid on your card:

1. **Spend** ₹10,000 from card on Food. Card owed 10,000; Food 10,000.
2. **Reimburse** ₹3,000 from Food to Rahul (a receivable). Food 7,000; Rahul owes 3,000.
3. **Reimburse** ₹3,000 from Food to Priya. Food 4,000; Priya owes 3,000.
4. **Settle** ₹3,000 from Rahul to UPI. Rahul 0; UPI +3,000.
5. **Settle** ₹3,000 from Priya to UPI. Priya 0; UPI +6,000.
6. **Move** ₹10,000 from UPI to card. Card 0; UPI −4,000.

Food 4,000 — your share. Card bill 10,000, exact. UPI net −4,000. The user never split by percentage; they recorded the actual obligations and payments.

Steps 2–3 are the current **Refund** operation (expense category → account), but the label should be **"Reimburse" / "Someone owes me,"** not "Refund." Steps 4–5 are **Move**. Step 1 is **Spend**. No new operation, no fifth tab.

**The key correction:** the card bill exactness is **not** sacrificed by deferring the split UI. The full card payment is recorded; the reimbursements are separate events. The only deferred thing is the calculator that would create those reimburse rows for you. You enter them yourself.

The tradeoff only appears if you don't record the reimbursements: the card is exact and the food total is overstated, or you record only your share and the card is short. That's a "good citizen" responsibility, not a model limitation.

## The grand theory

One primitive: the **transfer**. Value moves between two accounts; a category is the outside.

The four verbs — spend, receive, move, refund — are **named shapes** of the transfer, chosen by the kinds of the two ends:

```text
account → expense    = spend
income  → account    = receive
account → account    = move
expense → account    = refund / reimburse
```

A **split** is not a fifth primitive. It is a compound command: one expense transfer for your share, plus moves to the participants' tabs. A **settlement** is a move.

> Verbs for the common case, modifiers for the exceptions.

## The UI decision

No fifth tab. Four modes:

- **Spend** — the actual payment.
- **Reimburse** — "someone owes me" (the current Refund mode, relabeled when the destination is a person).
- **Move** — settling a tab, paying a card, moving between accounts.
- **Receive** — income.

A person's tab lives on the Accounts screen, not a new tab. No participant form.

## The account model underneath

A person is a tab, not an asset or a liability forever.

The card already proves it: prepay ₹5,000 → +5,000 credit; spend ₹7,000 → −2,000 owed. The sign flips. Rahul's tab is the same: positive = he owes you, negative = you owe him. One account per person; no two-account workaround, no netting feature.

**Built:** the display is signed; the account list and Net screen use the sign; the account form no longer asks asset/liability; a **Set balance** action posts the adjustment.

**Still internal:** the DB keeps `asset`/`liability` as a label.

**Still deferred:** the person-tab label ("owes you" / "you owe") and netting. One account per person works today with a signed balance; the DB kind is internal.

## Multiplayer

The idea: if Rahul and Priya are on the app, "Rahul owes me ₹3,000" writes my receivable and Rahul's payable. When we settle, both books record it. A multiplayer money tracker.

### Why it's interesting

The IOU is a **shared edge** between two books. In double-entry, my +3,000 receivable is his −3,000 payable. One object, two views. The system can enforce symmetry: the claim cannot exist on one side only. Settlement closes the same edge on both sides.

### Why it's a different product

- **Consent.** Rahul must accept the claim, or anyone can write to anyone's book. The "ask" flow is a social protocol, not a ledger feature.
- **Privacy.** Rahul's other transactions are none of my business. Only the IOU should be shared, not the ledgers.
- **Categories.** My ₹3,000 is against my Food; his ₹3,000 might be his "shared dinner" or his Food. The shared object needs a neutral description; each side maps it to their own category.
- **Settlement.** The money moves outside the app. Both sides must record or confirm it. Sync and disputes become social problems.
- **Network effect.** It only works if your friends use it. Cold start.
- **Trust.** The app becomes a social/identity product, not a personal ledger.

### The middle ground

**Shareable IOUs.** A claim link the other person can accept in their own account, or on a lightweight page, without sharing full ledgers. Only the claim is shared. Less invasive than a full shared book; still a later feature.

**Export/import a claim.** No server sharing: send a file or link, they import it. Manual, but simple.

## Open questions

- **Reimburse vs refund.** Same mapping; different words. The UI should say "Rahul owes ₹3,000 for Food," not "Refunded into Rahul."
- **Split calculator.** Probably never. The user records the actual amounts; the app doesn't decide shares. Equal split could be a tiny helper later, not the core.
- **Person account.** A new `person` kind with a signed balance, or a signed asset? How does the Net screen label a negative person?
- **Multiplayer.** Consent, privacy, category mapping, settlement sync, cold start. A different product; note only.
- **Event grouping.** One register row per event, with the postings in the detail?
- **FIFO settlement.** Tie a payment to a specific dinner, or just reduce the tab?
- **When to build.** After observations, PWA, and backups.

## Decision

- No participant/split UI. Record events one by one.
- Keep the four operations. Refund becomes **Reimburse** when the destination is a person.
- The card bill stays exact; the food total nets via the reimbursement events.
- Person accounts: one account with a signed balance; the DB kind is internal. Netting and multiplayer later.
- Multiplayer: note only. The personal ledger with person tabs already lets you track what Rahul owes without his participation.
