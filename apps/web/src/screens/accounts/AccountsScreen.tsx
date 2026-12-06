import { useState } from "react";
import { AccountForm } from "./AccountForm";
import { SetBalanceForm } from "./SetBalanceForm";
import { useLedger } from "../../state/useLedger";
import { formatMoney } from "../../lib/money";

export function AccountsScreen() {
  const { state, applyWrite } = useLedger();
  const [adding, setAdding] = useState(false);
  const [setting, setSetting] = useState<string | null>(null);

  const account = setting
    ? state?.accounts.find((item) => item.id === setting) ?? null
    : null;

  return (
    <>
      <header className="screen-head">
        <h2 className="screen-title">Accounts</h2>
        <button
          className="link"
          type="button"
          onClick={() => {
            setSetting(null);
            setAdding((current) => !current);
          }}
        >
          {adding ? "close" : "+ account"}
        </button>
      </header>

      {adding && (
        <AccountForm onSaved={(next) => applyWrite(next)} onClose={() => setAdding(false)} />
      )}

      {account && (
        <SetBalanceForm
          account={account}
          onSaved={(next, changed) => applyWrite(next, { registerChanged: changed })}
          onClose={() => setSetting(null)}
        />
      )}

      {state === null ? (
        <p className="empty">loading…</p>
      ) : state.accounts.length === 0 ? (
        <p className="empty">
          No accounts yet. Add the places money sits — UPI, cash, a card, a person.
        </p>
      ) : (
        <ul className="list">
          {state.accounts.map((item) => (
            <li className="row" key={item.id}>
              <span className="row-main">
                <span className="row-name">{item.name}</span>
              </span>
              <span className="row-actions">
                <span className={`value ${item.balancePaise < 0 ? "negative" : ""}`}>
                  {formatMoney(item.balancePaise)}
                </span>
                <button
                  className="link"
                  type="button"
                  onClick={() => {
                    setAdding(false);
                    setSetting(item.id);
                  }}
                >
                  set
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
