import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "./api/client";
import type { LedgerState, RegisterTransfer } from "./api/contract";

type LedgerContextValue = {
  state: LedgerState | null;
  transfers: RegisterTransfer[] | null;
  stateLoading: boolean;
  registerLoading: boolean;
  stateError: string | null;
  registerError: string | null;
  applyState: (state: LedgerState) => void;
  refreshState: () => Promise<void>;
  refreshRegister: () => Promise<void>;
};

const LedgerContext = createContext<LedgerContextValue | null>(null);

/**
 * One snapshot for the whole app. Tabs only render it; writes replace it with
 * the state slice the server returns, and register-changing writes refresh the
 * register once, in the background.
 */
export function LedgerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LedgerState | null>(null);
  const [transfers, setTransfers] = useState<RegisterTransfer[] | null>(null);
  const [stateLoading, setStateLoading] = useState(true);
  const [registerLoading, setRegisterLoading] = useState(true);
  const [stateError, setStateError] = useState<string | null>(null);
  const [registerError, setRegisterError] = useState<string | null>(null);

  const applyState = useCallback((next: LedgerState) => {
    setState(next);
    setStateError(null);
  }, []);

  const refreshState = useCallback(async () => {
    setStateLoading(true);
    try {
      setState(await api<LedgerState>("/api/state"));
      setStateError(null);
    } catch (err) {
      setStateError(err instanceof Error ? err.message : "Could not load the ledger.");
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
      setRegisterError(err instanceof Error ? err.message : "Could not read the register.");
    } finally {
      setRegisterLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshState();
    void refreshRegister();
  }, [refreshState, refreshRegister]);

  const value = useMemo(
    () => ({
      state,
      transfers,
      stateLoading,
      registerLoading,
      stateError,
      registerError,
      applyState,
      refreshState,
      refreshRegister,
    }),
    [
      state,
      transfers,
      stateLoading,
      registerLoading,
      stateError,
      registerError,
      applyState,
      refreshState,
      refreshRegister,
    ],
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger(): LedgerContextValue {
  const value = useContext(LedgerContext);
  if (!value) {
    throw new Error("useLedger must be used inside LedgerProvider.");
  }
  return value;
}
