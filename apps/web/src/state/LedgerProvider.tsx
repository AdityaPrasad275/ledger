import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api/client";
import type { LedgerState, RegisterTransfer } from "../api/contract";
import { messageOf } from "../lib/errors";
import { LedgerContext } from "./useLedger";

/**
 * One snapshot for the whole app. Screens only render it. A write replaces it
 * with the state slice the server returns, and a register-changing write
 * refreshes the register once, in the background.
 */
export function LedgerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LedgerState | null>(null);
  const [transfers, setTransfers] = useState<RegisterTransfer[] | null>(null);
  const [stateLoading, setStateLoading] = useState(true);
  const [registerLoading, setRegisterLoading] = useState(true);
  const [stateError, setStateError] = useState<string | null>(null);
  const [registerError, setRegisterError] = useState<string | null>(null);

  const refreshState = useCallback(async () => {
    setStateLoading(true);
    try {
      setState(await api<LedgerState>("/api/state"));
      setStateError(null);
    } catch (err) {
      setStateError(messageOf(err, "Could not load the ledger."));
    } finally {
      setStateLoading(false);
    }
  }, []);

  const refreshRegister = useCallback(async () => {
    setRegisterLoading(true);
    try {
      const body = await api<{ transfers: RegisterTransfer[] }>("/api/transfers?limit=50");
      setTransfers(body.transfers);
      setRegisterError(null);
    } catch (err) {
      setRegisterError(messageOf(err, "Could not read the register."));
    } finally {
      setRegisterLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshState();
    void refreshRegister();
  }, [refreshState, refreshRegister]);

  const applyWrite = useCallback(
    (next: LedgerState, options?: { registerChanged?: boolean }) => {
      setState(next);
      setStateError(null);
      if (options?.registerChanged) void refreshRegister();
    },
    [refreshRegister],
  );

  const value = useMemo(
    () => ({
      state,
      transfers,
      stateLoading,
      registerLoading,
      stateError,
      registerError,
      applyWrite,
    }),
    [state, transfers, stateLoading, registerLoading, stateError, registerError, applyWrite],
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}
