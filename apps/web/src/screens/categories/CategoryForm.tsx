import { slugify } from "@ledger/core";
import { useMemo, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import type { Category, LedgerState, NodeResponse } from "../../api/contract";
import { messageOf } from "../../lib/errors";

type Draft = {
  name: string;
  kind: "expense" | "income";
  parentId: string;
};

export function CategoryForm({
  categories,
  onSaved,
  onClose,
}: {
  categories: Category[];
  onSaved: (state: LedgerState) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({ name: "", kind: "expense", parentId: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function patch(next: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  const parents = useMemo(
    () => categories.filter((category) => category.kind === draft.kind),
    [categories, draft.kind],
  );

  const parent = parents.find((category) => category.id === draft.parentId) ?? null;
  const preview = parent ? `${parent.path}/${slugify(draft.name) || "…"}` : slugify(draft.name) || "…";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const name = draft.name.trim();
    if (!name) {
      setError("Give the category a name.");
      return;
    }

    setBusy(true);
    try {
      const body = await api<NodeResponse>("/api/nodes", {
        method: "POST",
        body: JSON.stringify({
          kind: draft.kind,
          name,
          ...(draft.parentId ? { parentId: draft.parentId } : {}),
        }),
      });
      onSaved(body.state);
      onClose();
    } catch (err) {
      setError(messageOf(err, "Could not add the category."));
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
            placeholder="food, chai, salary"
            autoFocus
          />
        </label>

        <label className="field">
          <span className="label">type</span>
          <select
            value={draft.kind}
            onChange={(event) =>
              patch({ kind: event.target.value as Draft["kind"], parentId: "" })
            }
          >
            <option value="expense">Spending</option>
            <option value="income">Income</option>
          </select>
        </label>
      </div>

      <label className="field">
        <span className="label">parent category</span>
        <select
          value={draft.parentId}
          onChange={(event) => patch({ parentId: event.target.value })}
        >
          <option value="">none — a root category</option>
          {parents.map((category) => (
            <option value={category.id} key={category.id}>
              {category.path}
            </option>
          ))}
        </select>
      </label>

      <p className="path-preview">
        stored at <span className="mono">{preview}</span>
      </p>

      {error && <p className="form-error">{error}</p>}

      <div className="actions">
        <button type="submit" disabled={busy}>
          {busy ? "adding…" : "add category"}
        </button>
        <button type="button" className="ghost" onClick={onClose} disabled={busy}>
          cancel
        </button>
      </div>
    </form>
  );
}
