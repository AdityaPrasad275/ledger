import { useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type { Account, LedgerState, SetBalanceResponse } from "../../api/contract";
import { localToday } from "../../lib/dates";
import { messageOf } from "../../lib/errors";
import { formatMoney, parseSignedRupeesToPaise } from "../../lib/money";

export function SetBalanceForm({
  account,
  onSaved,
  onClose,
}: {
  account: Account;
  onSaved: (state: LedgerState, changed: boolean) => void;
  onClose: () => void;
}) {
  const [balance, setBalance] = useState(() => String(account.balancePaise / 100));
  const [date, setDate] = useState(localToday());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = parseSignedRupeesToPaise(balance);
    if (parsed === null) {
      setError("Enter a balance like 3000, -3000, or 250.50.");
      return;
    }

    setBusy(true);
    try {
      const body = await api<SetBalanceResponse>(`/api/accounts/${account.id}/balance`, {
        method: "POST",
        body: JSON.stringify({ balancePaise: parsed, date }),
      });
      onSaved(body.state, body.transfer !== null);
      onClose();
    } catch (err) {
      setError(messageOf(err, "Could not set the balance."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <div className="field-row">
        <label className="field">
          <span className="label">{account.name} — what it says now</span>
          <div className="input-money">
            <span aria-hidden="true">₹</span>
            <input
              value={balance}
              onChange={(event) => setBalance(event.target.value)}
              inputMode="decimal"
              autoComplete="off"
              autoFocus
            />
          </div>
        </label>

        <label className="field">
          <span className="label">as of</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
      </div>

      <p className="path-preview">
        Book says <span className="mono">{formatMoney(account.balancePaise)}</span>. A negative
        number means you owe. We record the difference as a balance adjustment.
      </p>

      {error && <p className="form-error">{error}</p>}

      <div className="actions">
        <button type="submit" disabled={busy}>
          {busy ? "setting…" : "set balance"}
        </button>
        <button type="button" className="ghost" onClick={onClose} disabled={busy}>
          cancel
        </button>
      </div>
    </form>
  );
}
