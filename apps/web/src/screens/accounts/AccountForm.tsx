import { useState, type FormEvent } from "react";
import { api } from "../../api/client";
import { localToday } from "../../lib/dates";
import { messageOf } from "../../lib/errors";
import { parseRupeesToPaise } from "../../lib/money";
import type { LedgerState, NodeResponse } from "../../api/contract";

export function AccountForm({
  onSaved,
  onClose,
}: {
  onSaved: (state: LedgerState, registerChanged: boolean) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"asset" | "liability">("asset");
  const [opening, setOpening] = useState("");
  const [date, setDate] = useState(localToday());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give the account a name.");
      return;
    }

    let openingBalancePaise = 0;
    if (opening.trim()) {
      const parsed = parseRupeesToPaise(opening);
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
          kind,
          name: trimmed,
          openingBalancePaise,
          openingBalanceDate: date,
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
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="UPI, cash, card"
            autoFocus
          />
        </label>

        <label className="field">
          <span className="label">kind</span>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as "asset" | "liability")}
          >
            <option value="asset">asset</option>
            <option value="liability">liability</option>
          </select>
        </label>
      </div>

      <div className="field-row">
        <label className="field">
          <span className="label">{kind === "asset" ? "opening balance" : "opening owed"}</span>
          <div className="input-money">
            <span aria-hidden="true">₹</span>
            <input
              value={opening}
              onChange={(event) => setOpening(event.target.value)}
              inputMode="decimal"
              placeholder="0"
            />
          </div>
        </label>

        <label className="field">
          <span className="label">as of</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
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
