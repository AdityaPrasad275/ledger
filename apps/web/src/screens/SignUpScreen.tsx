import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import type { User } from "../api/contract";
import { messageOf } from "../lib/errors";

type Draft = {
  username: string;
  password: string;
  confirm: string;
  signupCode: string;
};

const USERNAME = /^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/;
const PASSWORD_MIN = 8;

export function SignUpScreen({
  onSignedIn,
  onSignIn,
}: {
  onSignedIn: (user: User) => void;
  onSignIn: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    username: "",
    password: "",
    confirm: "",
    signupCode: "",
  });
  const [codeRequired, setCodeRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    api<{ signupCodeRequired: boolean }>("/api/auth/config")
      .then((config) => {
        if (!cancelled) setCodeRequired(config.signupCodeRequired);
      })
      .catch(() => {
        // The server decides; if this fails, the POST will say why.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function patch(next: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  function problem(): string | null {
    if (!USERNAME.test(draft.username.trim())) {
      return "Usernames are 3–32 letters, digits, dots, hyphens, or underscores.";
    }
    if (draft.password.length < PASSWORD_MIN) {
      return `Password must be at least ${PASSWORD_MIN} characters.`;
    }
    if (draft.password !== draft.confirm) {
      return "Passwords do not match.";
    }
    if (codeRequired && !draft.signupCode.trim()) {
      return "Enter the sign-up code.";
    }
    return null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const invalid = problem();
    if (invalid) {
      setError(invalid);
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const user = await api<User>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          username: draft.username.trim(),
          password: draft.password,
          signupCode: draft.signupCode.trim() || undefined,
        }),
      });
      onSignedIn(user);
    } catch (err) {
      setError(messageOf(err, "Could not create the account."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <h1>Ledger</h1>
      <p className="sub">create an account</p>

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
            autoComplete="new-password"
          />
        </label>

        <label className="field">
          <span className="label">confirm password</span>
          <input
            type="password"
            value={draft.confirm}
            onChange={(event) => patch({ confirm: event.target.value })}
            autoComplete="new-password"
          />
        </label>

        {codeRequired && (
          <label className="field">
            <span className="label">sign-up code</span>
            <input
              value={draft.signupCode}
              onChange={(event) => patch({ signupCode: event.target.value })}
              autoComplete="off"
            />
          </label>
        )}

        <button type="submit" disabled={busy}>
          {busy ? "creating account…" : "create account"}
        </button>
      </form>

      {error && <p className="error">{error}</p>}

      <p className="auth-switch">
        Already have an account?{" "}
        <button type="button" className="link" onClick={onSignIn}>
          sign in
        </button>
      </p>
    </main>
  );
}
