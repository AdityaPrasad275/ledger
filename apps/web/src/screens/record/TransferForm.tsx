import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type { Account, Category, LedgerState, TransferResponse } from "../../api/contract";
import { localToday } from "../../lib/dates";
import { messageOf } from "../../lib/errors";
import { formatMoney, parseRupeesToPaise } from "../../lib/money";

type Option = { id: string; name: string; path: string; kind: string };

type Draft = {
  fromId: string;
  toId: string;
  amount: string;
  date: string;
  note: string;
};

export function TransferForm({
  accounts,
  categories,
  onSaved,
}: {
  accounts: Account[];
  categories: Category[];
  onSaved: (state: LedgerState) => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    fromId: "",
    toId: "",
    amount: "",
    date: localToday(),
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recorded, setRecorded] = useState<string | null>(null);

  const sources: Option[] = [...accounts, ...categories];
  const destinations: Option[] = [...accounts, ...categories];

  function patch(next: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  useEffect(() => {
    setDraft((current) =>
      current.fromId ? current : { ...current, fromId: accounts[0]?.id ?? "" },
    );
  }, [accounts]);

  useEffect(() => {
    setDraft((current) => {
      if (current.toId) return current;
      const toId =
        categories.find((category) => category.kind === "expense")?.id ?? accounts[1]?.id ?? "";
      return { ...current, toId };
    });
  }, [accounts, categories]);

  useEffect(() => {
    if (!recorded) return;
    const timer = window.setTimeout(() => setRecorded(null), 3000);
    return () => window.clearTimeout(timer);
  }, [recorded]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setRecorded(null);

    if (!draft.fromId || !draft.toId) {
      setError("Choose both sides of the transfer.");
      return;
    }
    if (draft.fromId === draft.toId) {
      setError("The two sides must be different.");
      return;
    }

    const from = sources.find((node) => node.id === draft.fromId);
    const to = destinations.find((node) => node.id === draft.toId);
    const fromIsReal = from ? ["asset", "liability", "equity"].includes(from.kind) : false;
    const toIsReal = to ? ["asset", "liability", "equity"].includes(to.kind) : false;
    if (!fromIsReal && !toIsReal) {
      setError("One side must be a real account, not two categories.");
      return;
    }

    const amountPaise = parseRupeesToPaise(draft.amount);
    if (amountPaise === null) {
      setError("Amount must be a positive rupee value, like 10 or 250.50.");
      return;
    }

    const note = draft.note.trim();
    setBusy(true);
    try {
      const body = await api<TransferResponse>("/api/transfers", {
        method: "POST",
        body: JSON.stringify({
          fromId: draft.fromId,
          toId: draft.toId,
          amountPaise,
          date: draft.date,
          ...(note ? { note } : {}),
        }),
      });
      onSaved(body.state);
      patch({ amount: "", note: "" });
      setRecorded(`Recorded ${formatMoney(amountPaise)} · ${from?.name ?? "?"} → ${to?.path ?? "?"}`);
    } catch (err) {
      setError(messageOf(err, "Could not record the transfer."));
    } finally {
      setBusy(false);
    }
  }

  function options(nodes: Option[], placeholder: string) {
    if (nodes.length === 0) {
      return <option value="">{placeholder}</option>;
    }
    return (
      <>
        <option value="">choose…</option>
        {nodes.some((node) => node.kind === "asset" || node.kind === "liability") && (
          <optgroup label="accounts">
            {nodes
              .filter((node) => node.kind === "asset" || node.kind === "liability")
              .map((node) => (
                <option value={node.id} key={node.id}>
                  {node.name}
                </option>
              ))}
          </optgroup>
        )}
        {nodes.some((node) => node.kind === "expense" || node.kind === "income") && (
          <optgroup label="categories">
            {nodes
              .filter((node) => node.kind === "expense" || node.kind === "income")
              .map((node) => (
                <option value={node.id} key={node.id}>
                  {node.path}
                </option>
              ))}
          </optgroup>
        )}
      </>
    );
  }

  return (
    <form className="panel transfer" onSubmit={submit}>
      <div className="transfer-route">
        <label className="field">
          <span className="label">from</span>
          <select
            value={draft.fromId}
            onChange={(event) => patch({ fromId: event.target.value })}
          >
            {options(sources, "add an account first")}
          </select>
        </label>

        <span className="route-arrow" aria-hidden="true">
          →
        </span>

        <label className="field">
          <span className="label">to</span>
          <select value={draft.toId} onChange={(event) => patch({ toId: event.target.value })}>
            {options(destinations, "add a category first")}
          </select>
        </label>
      </div>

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
          placeholder="chai at the corner"
          maxLength={200}
        />
      </label>

      {error && <p className="form-error">{error}</p>}
      {recorded && <p className="form-ok">{recorded}</p>}

      <button type="submit" disabled={busy}>
        {busy ? "recording…" : "record transfer"}
      </button>
    </form>
  );
}
