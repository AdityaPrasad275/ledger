import { TransferForm } from "./TransferForm";
import { useLedger } from "../../state/useLedger";

export function RecordScreen() {
  const { state, applyWrite } = useLedger();

  return (
    <>
      <header className="screen-head">
        <h2 className="screen-title">Record</h2>
        <span className="hint">money in · money out</span>
      </header>

      <TransferForm
        accounts={state?.accounts ?? []}
        categories={state?.categories ?? []}
        onSaved={(next) => applyWrite(next, { registerChanged: true })}
      />

      <p className="screen-note">
        One transfer moves money between two places. Every row balances by construction.
      </p>
    </>
  );
}
