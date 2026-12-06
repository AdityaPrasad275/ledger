import { useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type { LedgerState, NodeResponse } from "../../api/contract";
import { messageOf } from "../../lib/errors";

type Draft = {
  name: string;
};

export function AccountForm({
  onSaved,
  onClose,
}: {
  onSaved: (state: LedgerState) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({ name: "" });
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

    setBusy(true);
    try {
      const body = await api<NodeResponse>("/api/nodes", {
        method: "POST",
        body: JSON.stringify({ kind: "asset", name }),
      });
      onSaved(body.state);
      onClose();
    } catch (err) {
      setError(messageOf(err, "Could not add the account."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel" onSubmit={submit}>
      <label className="field">
        <span className="label">name</span>
        <input
          value={draft.name}
          onChange={(event) => patch({ name: event.target.value })}
          placeholder="UPI, cash, card, Rahul"
          autoFocus
        />
      </label>

      <p className="path-preview">
        Starts at zero. Record what happens, or set the balance when you know it.
      </p>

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
