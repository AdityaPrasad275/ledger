import { useState } from "react";
import { OperationForm } from "./OperationForm";
import { useLedger } from "../../state/useLedger";
import type { OperationKind } from "../../api/contract";

const MODES: Array<{ id: OperationKind; label: string }> = [
  { id: "spend", label: "Spend" },
  { id: "receive", label: "Receive" },
  { id: "move", label: "Move" },
  { id: "refund", label: "Refund" },
];

export function RecordScreen() {
  const { state, applyWrite } = useLedger();
  const [mode, setMode] = useState<OperationKind>("spend");

  return (
    <>
      <header className="screen-head">
        <h2 className="screen-title">Record</h2>
        <span className="hint">{mode}</span>
      </header>

      <div className="mode-switch" role="group" aria-label="What happened?">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            className="mode-option"
            aria-pressed={mode === item.id}
            onClick={() => setMode(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <OperationForm
        key={mode}
        mode={mode}
        accounts={state?.accounts ?? []}
        categories={state?.categories ?? []}
        onSaved={(next) => applyWrite(next, { registerChanged: true })}
      />

      <p className="screen-note">
        Spend, receive, move, refund. Every row still balances.
      </p>
    </>
  );
}
