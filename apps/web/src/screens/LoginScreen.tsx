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
  onCreateAccount,
  notice,
}: {
  onSignedIn: (user: User) => void;
  onCreateAccount: () => void;
  notice?: string | null;
}) {
  const [draft, setDraft] = useState<Draft>({ username: "", password: "" });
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
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
          />
        </label>

        <label className="field">
          <span className="label">password</span>
          <input
            type="password"
            value={draft.password}
            onChange={(event) => patch({ password: event.target.value })}
            autoComplete="current-password"
          />
        </label>

        <button type="submit" disabled={busy}>
          {busy ? "signing in…" : "sign in"}
        </button>
      </form>

      {error && <p className="error">{error}</p>}
      {notice && <p className="error">{notice}</p>}

      <p className="auth-switch">
        No account yet?{" "}
        <button type="button" className="link" onClick={onCreateAccount}>
          create one
        </button>
      </p>
    </main>
  );
}
