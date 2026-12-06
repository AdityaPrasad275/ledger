import { slugify } from "@ledger/core";
import { useMemo, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import { messageOf } from "../../lib/errors";
import type { Category, LedgerState, NodeResponse } from "../../api/contract";

export function CategoryForm({
  categories,
  onSaved,
  onClose,
}: {
  categories: Category[];
  onSaved: (state: LedgerState) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [parentId, setParentId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parents = useMemo(
    () => categories.filter((category) => category.kind === kind),
    [categories, kind],
  );

  const parent = parents.find((category) => category.id === parentId) ?? null;
  const preview = parent
    ? `${parent.path}/${slugify(name) || "…"}`
    : slugify(name) || "…";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Give the category a name.");
      return;
    }

    setBusy(true);
    try {
      const body = await api<NodeResponse>("/api/nodes", {
        method: "POST",
        body: JSON.stringify({
          kind,
          name: name.trim(),
          ...(parentId ? { parentId } : {}),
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
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="food, chai, salary"
            autoFocus
          />
        </label>

        <label className="field">
          <span className="label">kind</span>
          <select
            value={kind}
            onChange={(event) => {
              setKind(event.target.value as "expense" | "income");
              setParentId("");
            }}
          >
            <option value="expense">expense</option>
            <option value="income">income</option>
          </select>
        </label>
      </div>

      <label className="field">
        <span className="label">parent category</span>
        <select value={parentId} onChange={(event) => setParentId(event.target.value)}>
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
