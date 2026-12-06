import { useState } from "react";
import { api } from "./api/client";
import { LedgerProvider } from "./state/LedgerProvider";
import { useLedger } from "./state/useLedger";
import { AccountsScreen } from "./AccountsScreen";
import { CategoriesScreen } from "./CategoriesScreen";
import { NetScreen } from "./NetScreen";
import { RecordScreen } from "./RecordScreen";
import { RegisterScreen } from "./RegisterScreen";
import { TabBar } from "./TabBar";
import { useTabRoute } from "./tabs";
import type { User } from "./api/contract";

export function Ledger({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  return (
    <LedgerProvider>
      <LedgerShell user={user} onSignedOut={onSignedOut} />
    </LedgerProvider>
  );
}

function LedgerShell({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  const { tab, navigate } = useTabRoute();
  const { stateError } = useLedger();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    try {
      await api<void>("/api/auth/logout", { method: "POST" });
      onSignedOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="app-top">
        <span className="wordmark">Ledger</span>
        <button className="ghost small" type="button" onClick={signOut} disabled={signingOut}>
          {signingOut ? "signing out…" : "sign out"}
        </button>
      </header>

      <main className="app-main">
        {stateError && <p className="form-error">{stateError}</p>}

        <section className="tab-panel" hidden={tab !== "net"}>
          <NetScreen onAddAccount={() => navigate("accounts")} />
        </section>

        <section className="tab-panel" hidden={tab !== "accounts"}>
          <AccountsScreen />
        </section>

        <section className="tab-panel" hidden={tab !== "record"}>
          <RecordScreen />
        </section>

        <section className="tab-panel" hidden={tab !== "categories"}>
          <CategoriesScreen />
        </section>

        <section className="tab-panel" hidden={tab !== "register"}>
          <RegisterScreen />
        </section>

      </main>

      <TabBar tab={tab} username={user.username} onNavigate={navigate} onSignOut={signOut} />
    </div>
  );
}
