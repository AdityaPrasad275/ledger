import { useEffect, useState } from "react";
import { api, ApiError } from "./api/client";
import { Ledger } from "./Ledger";
import { Login } from "./Login";
import type { User } from "./api/contract";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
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

  function handleSignedIn(me: User) {
    setUser(me);
    setError(null);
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
    <Ledger
      user={user}
      onSignedOut={() => {
        setUser(null);
      }}
    />
  );
}
