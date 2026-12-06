import { useState, type FormEvent } from "react";
import { api } from "../api/client";
import type { User } from "../api/contract";
import { messageOf } from "../lib/errors";

type Draft = {
  username: string;
  password: string;
};

export function LoginScreen({
  onSignedIn,
  notice,
}: {
  onSignedIn: (user: User) => void;
  notice?: string | null;
}) {
  const [draft, setDraft] = useState<Draft>({ username: "admin", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function patch(next: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      const user = await api<User>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(draft),
      });
      onSignedIn(user);
    } catch (err) {
      setError(messageOf(err, "Could not sign in."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <h1>Ledger</h1>
      <p className="sub">sign in</p>

      <form className="stack" onSubmit={submit}>
        <label className="field">
          <span className="label">username</span>
          <input
            value={draft.username}
            onChange={(event) => patch({ username: event.target.value })}
            autoComplete="username"
          />
        </label>

        <label className="field">
          <span className="label">password</span>
          <input
            type="password"
            value={draft.password}
            onChange={(event) => patch({ password: event.target.value })}
            autoComplete="current-password"
            autoFocus
          />
        </label>

        <button type="submit" disabled={busy}>
          {busy ? "signing in…" : "sign in"}
        </button>
      </form>

      {error && <p className="error">{error}</p>}
      {notice && <p className="error">{notice}</p>}
    </main>
  );
}
