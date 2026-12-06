import { RegisterList } from "./RegisterList";
import { useLedger } from "../../state/useLedger";

export function RegisterScreen() {
  const { transfers, registerLoading, registerError } = useLedger();

  return (
    <>
      <header className="screen-head">
        <h2 className="screen-title">Register</h2>
        {transfers && <span className="hint">{transfers.length} entries</span>}
      </header>

      <RegisterList transfers={transfers} loading={registerLoading} error={registerError} />
    </>
  );
}
