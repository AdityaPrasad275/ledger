import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { AccountForm } from "./AccountForm";
import { CategoryForm } from "./CategoryForm";
import { formatMoney } from "./money";
import { Register } from "./Register";
import { TransferForm } from "./TransferForm";
import type { LedgerState, RegisterTransfer, User } from "./types";

export function Home({
  user,
  state,
  error,
  onSignedOut,
  onStateChange,
}: {
  user: User;
  state: LedgerState | null;
  error?: string | null;
  onSignedOut: () => void;
  onStateChange: (state: LedgerState) => void;
}) {
  const [transfers, setTransfers] = useState<RegisterTransfer[] | null>(null);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registerLoading, setRegisterLoading] = useState(true);
  const [adding, setAdding] = useState<"account" | "category" | null>(null);

  const loadRegister = useCallback(async () => {
    setRegisterLoading(true);
    try {
      const body = await api<{ transfers: RegisterTransfer[] }>("/api/transfers?limit=50");
      setTransfers(body.transfers);
      setRegisterError(null);
    } catch (err) {
      setRegisterError(err instanceof Error ? err.message : "Could not read the register.");
    } finally {
      setRegisterLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRegister();
  }, [loadRegister]);

  const totals = useMemo(() => {
    const accounts = state?.accounts ?? [];
    const assets = accounts
      .filter((account) => account.kind === "asset")
      .reduce((sum, account) => sum + account.balancePaise, 0);
    const owed = accounts
      .filter((account) => account.kind === "liability")
      .reduce((sum, account) => sum + account.balancePaise, 0);
    return { assets, owed, net: assets - owed };
  }, [state]);

  async function signOut() {
    await api<void>("/api/auth/logout", { method: "POST" });
    onSignedOut();
  }

  return (
    <main className="ledger">
      <header className="top">
        <div>
          <p className="eyebrow">personal ledger</p>
          <h1>Ledger</h1>
        </div>
        <button className="ghost small" type="button" onClick={signOut}>
          sign out
        </button>
      </header>

      <p className="signed-in">signed in as {user.username}</p>

      {error && <p className="form-error">{error}</p>}

      <section className="summary" aria-label="Net position">
        <p className="eyebrow">net position</p>
        <p className={`net ${totals.net < 0 ? "negative" : ""}`}>{formatMoney(totals.net)}</p>
        <p className="summary-line">
          <span>
            held <span className="mono">{formatMoney(totals.assets)}</span>
          </span>
          <span>
            owed <span className="mono">{formatMoney(totals.owed)}</span>
          </span>
        </p>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Accounts</h2>
          <button
            className="link"
            type="button"
            onClick={() => setAdding(adding === "account" ? null : "account")}
          >
            {adding === "account" ? "close" : "+ account"}
          </button>
        </div>

        {adding === "account" && (
          <AccountForm onSaved={onStateChange} onClose={() => setAdding(null)} />
        )}

        {state === null ? (
          <p className="empty">loading…</p>
        ) : state.accounts.length === 0 ? (
          <p className="empty">No accounts yet. Add where money sits — UPI, cash, a card.</p>
        ) : (
          <ul className="list">
            {state.accounts.map((account) => (
              <li className="row" key={account.id}>
                <span className="row-main">
                  <span className="row-name">{account.name}</span>
                  <span className={`kind kind-${account.kind}`}>{account.kind}</span>
                </span>
                <span className={`value ${account.balancePaise < 0 ? "negative" : ""}`}>
                  {formatMoney(account.balancePaise)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Categories</h2>
          <button
            className="link"
            type="button"
            onClick={() => setAdding(adding === "category" ? null : "category")}
          >
            {adding === "category" ? "close" : "+ category"}
          </button>
        </div>

        {adding === "category" && (
          <CategoryForm
            categories={state?.categories ?? []}
            onSaved={onStateChange}
            onClose={() => setAdding(null)}
          />
        )}

        {state === null ? (
          <p className="empty">loading…</p>
        ) : state.categories.length === 0 ? (
          <p className="empty">No categories yet. Add food, rent, salary — the outside of the book.</p>
        ) : (
          <ul className="list">
            {state.categories.map((category) => {
              const depth = category.path.split("/").length - 1;
              return (
                <li
                  className="row category-row"
                  key={category.id}
                  style={{ paddingLeft: `${depth * 1.1}rem` }}
                >
                  <span className="row-main">
                    {depth > 0 && <span className="branch">└</span>}
                    <span className="row-name">{category.name}</span>
                    <span className={`kind kind-${category.kind}`}>{category.kind}</span>
                  </span>
                  <span className="value">{formatMoney(category.totalPaise)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Record a transfer</h2>
          <span className="hint">money in · money out</span>
        </div>
        <TransferForm
          accounts={state?.accounts ?? []}
          categories={state?.categories ?? []}
          onSaved={(next) => {
            onStateChange(next);
            void loadRegister();
          }}
        />
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Register</h2>
          {transfers && <span className="hint">{transfers.length} entries</span>}
        </div>
        <Register transfers={transfers} loading={registerLoading} error={registerError} />
      </section>

      <footer className="colophon">
        <span>every row balances</span>
        <span className="mono">INR · paise</span>
      </footer>
    </main>
  );
}
