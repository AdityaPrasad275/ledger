import { useState } from "react";
import { api } from "../api/client";
import type { User } from "../api/contract";
import { useLedger } from "../state/useLedger";
import { AccountsScreen } from "../screens/accounts/AccountsScreen";
import { CategoriesScreen } from "../screens/categories/CategoriesScreen";
import { NetScreen } from "../screens/NetScreen";
import { RecordScreen } from "../screens/record/RecordScreen";
import { RegisterScreen } from "../screens/register/RegisterScreen";
import { TabBar } from "./TabBar";
import { useTabRoute } from "./routes";

/**
 * The signed-in chrome: top bar, the five tab panels, and the tab bar. All
 * panels stay mounted; `hidden` only hides them. Screens own their content.
 */
export function Shell({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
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
