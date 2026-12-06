import { useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type { LedgerState, NodeResponse } from "../../api/contract";
import { localToday } from "../../lib/dates";
import { messageOf } from "../../lib/errors";
import { parseRupeesToPaise } from "../../lib/money";

type Draft = {
  name: string;
  kind: "asset" | "liability";
  opening: string;
  date: string;
};

export function AccountForm({
  onSaved,
  onClose,
}: {
  onSaved: (state: LedgerState, registerChanged: boolean) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    name: "",
    kind: "asset",
    opening: "",
    date: localToday(),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function patch(next: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const name = draft.name.trim();
    if (!name) {
      setError("Give the account a name.");
      return;
    }

    let openingBalancePaise = 0;
    if (draft.opening.trim()) {
      const parsed = parseRupeesToPaise(draft.opening);
      if (parsed === null) {
        setError("Opening balance must be a positive amount, like 5000 or 4990.50.");
        return;
      }
      openingBalancePaise = parsed;
    }

    setBusy(true);
    try {
      const body = await api<NodeResponse>("/api/nodes", {
        method: "POST",
        body: JSON.stringify({
          kind: draft.kind,
          name,
          openingBalancePaise,
          openingBalanceDate: draft.date,
        }),
      });
      onSaved(body.state, openingBalancePaise > 0);
      onClose();
    } catch (err) {
      setError(messageOf(err, "Could not add the account."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <div className="field-row">
        <label className="field">
          <span className="label">name</span>
          <input
            value={draft.name}
            onChange={(event) => patch({ name: event.target.value })}
            placeholder="UPI, cash, card"
            autoFocus
          />
        </label>

        <label className="field">
          <span className="label">type</span>
          <select
            value={draft.kind}
            onChange={(event) => patch({ kind: event.target.value as Draft["kind"] })}
          >
            <option value="asset">Money I have</option>
            <option value="liability">Money I owe</option>
          </select>
        </label>
      </div>

      <div className="field-row">
        <label className="field">
          <span className="label">{draft.kind === "asset" ? "current balance" : "current owed"}</span>
          <div className="input-money">
            <span aria-hidden="true">₹</span>
            <input
              value={draft.opening}
              onChange={(event) => patch({ opening: event.target.value })}
              inputMode="decimal"
              placeholder="0"
            />
          </div>
        </label>

        <label className="field">
          <span className="label">as of</span>
          <input
            type="date"
            value={draft.date}
            onChange={(event) => patch({ date: event.target.value })}
          />
        </label>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="actions">
        <button type="submit" disabled={busy}>
          {busy ? "adding…" : "add account"}
        </button>
        <button type="button" className="ghost" onClick={onClose} disabled={busy}>
          cancel
        </button>
      </div>
    </form>
  );
}
