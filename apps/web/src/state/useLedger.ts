import { createContext, useContext } from "react";
import type { LedgerState, RegisterTransfer } from "../api/contract";

export type LedgerContextValue = {
  state: LedgerState | null;
  transfers: RegisterTransfer[] | null;
  stateLoading: boolean;
  registerLoading: boolean;
  stateError: string | null;
  registerError: string | null;
  /**
   * Replace the snapshot with what a write returned. If that write also changed
   * the register, the register is refetched once, in the background.
   */
  applyWrite: (state: LedgerState, options?: { registerChanged?: boolean }) => void;
};

export const LedgerContext = createContext<LedgerContextValue | null>(null);

export function useLedger(): LedgerContextValue {
  const value = useContext(LedgerContext);
  if (!value) {
    throw new Error("useLedger must be used inside LedgerProvider.");
  }
  return value;
}
