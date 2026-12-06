import { formatMoney } from "../lib/money";
import { useLedger } from "../state/useLedger";

export function NetScreen({ onAddAccount }: { onAddAccount: () => void }) {
  const { state, stateLoading } = useLedger();

  if (!state) {
    return (
      <section className="net-screen" aria-label="Net position">
        <p className="empty">{stateLoading ? "loading…" : "no ledger yet"}</p>
      </section>
    );
  }

  const net = state.accounts.reduce(
    (sum, account) => sum + (account.kind === "asset" ? account.balancePaise : -account.balancePaise),
    0,
  );

  return (
    <section className="net-screen" aria-label="Net position">
      <p className="eyebrow">net position</p>
      <p className={`net-hero ${net < 0 ? "negative" : ""}`}>{formatMoney(net)}</p>

      {state.accounts.length === 0 && (
        <button type="button" className="net-empty" onClick={onAddAccount}>
          add an account to begin
        </button>
      )}
    </section>
  );
}
