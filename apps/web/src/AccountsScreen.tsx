import { useState } from "react";
import { AccountForm } from "./AccountForm";
import { useLedger } from "./LedgerContext";
import { formatMoney } from "./lib/money";

export function AccountsScreen() {
  const { state, applyState, refreshRegister } = useLedger();
  const [adding, setAdding] = useState(false);

  return (
    <>
      <header className="screen-head">
        <h2 className="screen-title">Accounts</h2>
        <button
          className="link"
          type="button"
          onClick={() => setAdding((current) => !current)}
        >
          {adding ? "close" : "+ account"}
        </button>
      </header>

      {adding && (
        <AccountForm
          onSaved={(next, registerChanged) => {
            applyState(next);
            if (registerChanged) void refreshRegister();
          }}
          onClose={() => setAdding(false)}
        />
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
    </>
  );
}
