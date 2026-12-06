import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type {
  Account,
  Category,
  LedgerState,
  OperationKind,
  OperationResponse,
} from "../../api/contract";
import { localToday } from "../../lib/dates";
import { messageOf } from "../../lib/errors";
import { parseRupeesToPaise } from "../../lib/money";
import { buildOperation, operationSentence } from "../../lib/operations";

type Draft = {
  accountId: string;
  categoryId: string;
  fromAccountId: string;
  toAccountId: string;
  counterparty: string;
  amount: string;
  date: string;
  note: string;
};

const CATEGORY_KIND: Record<OperationKind, "expense" | "income" | null> = {
  spend: "expense",
  receive: "income",
  move: null,
  refund: "expense",
};

function firstAccount(accounts: Account[]): string {
  return accounts[0]?.id ?? "";
}

function firstCategory(
  categories: Category[],
  kind: "expense" | "income" | null,
): string {
  if (!kind) return "";
  return categories.find((category) => category.kind === kind)?.id ?? "";
}

function makeDraft(mode: OperationKind, accounts: Account[], categories: Category[]): Draft {
  const fromAccountId = firstAccount(accounts);
  return {
    accountId: fromAccountId,
    categoryId: firstCategory(categories, CATEGORY_KIND[mode]),
    fromAccountId,
    toAccountId: accounts.find((account) => account.id !== fromAccountId)?.id ?? "",
    counterparty: "",
    amount: "",
    date: localToday(),
    note: "",
  };
}

export function OperationForm({
  mode,
  accounts,
  categories,
  onSaved,
}: {
  mode: OperationKind;
  accounts: Account[];
  categories: Category[];
  onSaved: (state: LedgerState) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => makeDraft(mode, accounts, categories));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recorded, setRecorded] = useState<string | null>(null);

  function patch(next: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  useEffect(() => {
    setDraft((current) => {
      const accountId = accounts.some((account) => account.id === current.accountId)
        ? current.accountId
        : firstAccount(accounts);
      const fromAccountId = accounts.some((account) => account.id === current.fromAccountId)
        ? current.fromAccountId
        : firstAccount(accounts);
      const toAccountId = accounts.some(
        (account) => account.id === current.toAccountId && account.id !== fromAccountId,
      )
        ? current.toAccountId
        : accounts.find((account) => account.id !== fromAccountId)?.id ?? "";

      if (
        accountId === current.accountId &&
        fromAccountId === current.fromAccountId &&
        toAccountId === current.toAccountId
      ) {
        return current;
      }

      return { ...current, accountId, fromAccountId, toAccountId };
    });
  }, [accounts]);

  useEffect(() => {
    const kind = CATEGORY_KIND[mode];
    if (!kind) return;

    setDraft((current) => {
      const valid = categories.some(
        (category) => category.id === current.categoryId && category.kind === kind,
      );
      if (valid) return current;

      const categoryId = firstCategory(categories, kind);
      return categoryId === current.categoryId ? current : { ...current, categoryId };
    });
  }, [categories, mode]);

  useEffect(() => {
    if (!recorded) return;
    const timer = window.setTimeout(() => setRecorded(null), 3500);
    return () => window.clearTimeout(timer);
  }, [recorded]);

  function changeFrom(id: string) {
    setDraft((current) => ({
      ...current,
      fromAccountId: id,
      toAccountId:
        current.toAccountId === id
          ? accounts.find((account) => account.id !== id)?.id ?? ""
          : current.toAccountId,
    }));
  }

  const categoryKind = CATEGORY_KIND[mode];
  const categoryOptions = categoryKind
    ? categories.filter((category) => category.kind === categoryKind)
    : [];
  const toOptions = accounts.filter((account) => account.id !== draft.fromAccountId);

  const account = accounts.find((item) => item.id === draft.accountId);
  const category = categories.find((item) => item.id === draft.categoryId);
  const fromAccount = accounts.find((item) => item.id === draft.fromAccountId);
  const toAccount = accounts.find((item) => item.id === draft.toAccountId);
  const amountPaise = parseRupeesToPaise(draft.amount) ?? 0;

  const parts = {
    accountName: account?.name,
    categoryName: category?.name,
    counterparty: draft.counterparty,
    fromAccountName: fromAccount?.name,
    toAccountName: toAccount?.name,
  };
  const sentence = operationSentence(mode, parts, amountPaise);

  const accountLabel =
    mode === "spend" ? "paid from" : mode === "receive" ? "received into" : "refunded into";
  const categoryLabel = mode === "spend" ? "spent on" : "for";
  const partyLabel = mode === "spend" ? "paid to — optional" : "from — optional";
  const partyPlaceholder =
    mode === "spend" ? "Blinkit, the chaiwale" : "employer, Blinkit";
  const notePlaceholder =
    mode === "refund" ? "returned lip gloss" : mode === "receive" ? "bonus, freelance" : "lip gloss";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setRecorded(null);

    if (mode === "move") {
      if (!draft.fromAccountId || !draft.toAccountId) {
        setError("Choose both accounts.");
        return;
      }
      if (draft.fromAccountId === draft.toAccountId) {
        setError("The two accounts must be different.");
        return;
      }
    } else if (!draft.accountId || !draft.categoryId) {
      setError(mode === "receive" ? "Choose an account and an income category." : "Choose an account and a category.");
      return;
    }

    const parsed = parseRupeesToPaise(draft.amount);
    if (parsed === null) {
      setError("Amount must be a positive rupee value, like 10 or 250.50.");
      return;
    }

    const body = buildOperation(mode, {
      accountId: draft.accountId,
      categoryId: draft.categoryId,
      fromAccountId: draft.fromAccountId,
      toAccountId: draft.toAccountId,
      counterparty: draft.counterparty,
      amountPaise: parsed,
      date: draft.date,
      note: draft.note,
    });

    setBusy(true);
    try {
      const response = await api<OperationResponse>("/api/operations", {
        method: "POST",
        body: JSON.stringify(body),
      });

      onSaved(response.state);
      setRecorded(`Recorded · ${operationSentence(mode, parts, parsed)}`);
      patch({ amount: "", note: "" });
    } catch (err) {
      setError(messageOf(err, "Could not record the operation."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      {mode === "move" ? (
        <div className="field-row">
          <label className="field">
            <span className="label">from</span>
            <select
              value={draft.fromAccountId}
              onChange={(event) => changeFrom(event.target.value)}
            >
              {accounts.length === 0 ? (
                <option value="">add an account first</option>
              ) : (
                accounts.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.name}
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="field">
            <span className="label">to</span>
            <select
              value={draft.toAccountId}
              onChange={(event) => patch({ toAccountId: event.target.value })}
            >
              {toOptions.length === 0 ? (
                <option value="">add another account</option>
              ) : (
                toOptions.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.name}
                  </option>
                ))
              )}
            </select>
          </label>
        </div>
      ) : (
        <div className="field-row">
          <label className="field">
            <span className="label">{accountLabel}</span>
            <select
              value={draft.accountId}
              onChange={(event) => patch({ accountId: event.target.value })}
            >
              {accounts.length === 0 ? (
                <option value="">add an account first</option>
              ) : (
                accounts.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.name}
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="field">
            <span className="label">{categoryLabel}</span>
            <select
              value={draft.categoryId}
              onChange={(event) => patch({ categoryId: event.target.value })}
            >
              {categoryOptions.length === 0 ? (
                <option value="">add a {categoryKind} category first</option>
              ) : (
                categoryOptions.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.path}
                  </option>
                ))
              )}
            </select>
          </label>
        </div>
      )}

      {mode !== "move" && (
        <label className="field">
          <span className="label">{partyLabel}</span>
          <input
            value={draft.counterparty}
            onChange={(event) => patch({ counterparty: event.target.value })}
            placeholder={partyPlaceholder}
            maxLength={120}
          />
        </label>
      )}

      <div className="field-row">
        <label className="field">
          <span className="label">amount</span>
          <div className="input-money">
            <span aria-hidden="true">₹</span>
            <input
              value={draft.amount}
              onChange={(event) => patch({ amount: event.target.value })}
              inputMode="decimal"
              placeholder="0"
              autoComplete="off"
            />
          </div>
        </label>

        <label className="field">
          <span className="label">date</span>
          <input
            type="date"
            value={draft.date}
            onChange={(event) => patch({ date: event.target.value })}
          />
        </label>
      </div>

      <label className="field">
        <span className="label">note — optional</span>
        <input
          value={draft.note}
          onChange={(event) => patch({ note: event.target.value })}
          placeholder={notePlaceholder}
          maxLength={200}
        />
      </label>

      <p className="sentence">{sentence}</p>

      {error && <p className="form-error">{error}</p>}
      {recorded && <p className="form-ok">{recorded}</p>}

      <button type="submit" disabled={busy}>
        {busy ? "recording…" : `record ${mode}`}
      </button>
    </form>
  );
}
