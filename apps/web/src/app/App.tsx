import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { User } from "../api/contract";
import { messageOf } from "../lib/errors";
import { LoginScreen } from "../screens/LoginScreen";
import { SignUpScreen } from "../screens/SignUpScreen";
import { LedgerProvider } from "../state/LedgerProvider";
import { Shell } from "./Shell";

type SignedOutScreen = "login" | "sign-up";

/**
 * Session gate. Everything above the shell is about who is signed in; the
 * ledger snapshot only exists once there is a session.
 */
export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [screen, setScreen] = useState<SignedOutScreen>("login");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const me = await api<User>("/api/auth/me");
        if (!cancelled) setUser(me);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return;
        if (!cancelled) setError(messageOf(err, "Could not reach the API."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void boot();

    return () => {
      cancelled = true;
    };
  }, []);

  function handleSignedIn(me: User) {
    setUser(me);
    setError(null);
  }

  function handleSignedOut() {
    setUser(null);
    setScreen("login");
  }

  if (loading) {
    return (
      <main>
        <p className="sub">loading</p>
      </main>
    );
  }

  if (!user) {
    return screen === "sign-up" ? (
      <SignUpScreen onSignedIn={handleSignedIn} onSignIn={() => setScreen("login")} />
    ) : (
      <LoginScreen
        onSignedIn={handleSignedIn}
        onCreateAccount={() => setScreen("sign-up")}
        notice={error}
      />
    );
  }

  return (
    <LedgerProvider>
      <Shell user={user} onSignedOut={handleSignedOut} />
    </LedgerProvider>
  );
}
