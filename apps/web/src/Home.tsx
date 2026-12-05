import { formatPaise, paise } from "@ledger/core";
import { api } from "./api";
import type { LedgerState, User } from "./types";

export function Home({
  user,
  state,
  error,
  onSignedOut,
}: {
  user: User;
  state: LedgerState | null;
  error?: string | null;
  onSignedOut: () => void;
}) {
  async function signOut() {
    await api<void>("/api/auth/logout", { method: "POST" });
    onSignedOut();
  }

  return (
    <main>
      <header className="top">
        <div>
          <h1>Ledger</h1>
          <p className="sub">signed in as {user.username}</p>
        </div>
        <button className="ghost" type="button" onClick={signOut}>
          sign out
        </button>
      </header>

      {error && <p className="error">{error}</p>}

      <section className="section">
        <h2 className="section-title">accounts</h2>

        {state === null ? (
          <p className="empty">loading…</p>
        ) : state.accounts.length === 0 ? (
          <p className="empty">No accounts yet.</p>
        ) : (
          <ul className="list">
            {state.accounts.map((account) => (
              <li className="row" key={account.id}>
                <span>{account.name}</span>
                <span className="value">{formatPaise(paise(account.balancePaise))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
