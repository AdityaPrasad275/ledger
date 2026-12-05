import { useEffect, useState } from "react";
import { api, ApiError } from "./api";
import { Home } from "./Home";
import { Login } from "./Login";
import type { LedgerState, User } from "./types";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [state, setState] = useState<LedgerState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const me = await api<User>("/api/auth/me");
        if (cancelled) return;
        setUser(me);

        const ledger = await api<LedgerState>("/api/state");
        if (!cancelled) setState(ledger);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return;
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not reach the API.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void boot();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSignedIn(me: User) {
    setUser(me);
    setError(null);

    try {
      setState(await api<LedgerState>("/api/state"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the ledger.");
    }
  }

  if (loading) {
    return (
      <main>
        <p className="sub">loading</p>
      </main>
    );
  }

  if (!user) {
    return <Login onSignedIn={handleSignedIn} notice={error} />;
  }

  return (
    <Home
      user={user}
      state={state}
      error={error}
      onStateChange={setState}
      onSignedOut={() => {
        setUser(null);
        setState(null);
      }}
    />
  );
}
