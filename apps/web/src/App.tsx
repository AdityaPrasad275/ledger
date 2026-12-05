import { useEffect, useState } from "react";

type Health = {
  ok: boolean;
  db: boolean;
  time: string;
};

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/health");
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = (await response.json()) as Health;
        if (!cancelled) setHealth(data);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, []);

  const apiStatus = health ? (health.ok ? "ok" : "down") : error ? "down" : "…";
  const dbStatus = health ? (health.db ? "ok" : "down") : error ? "—" : "…";

  return (
    <main>
      <h1>Ledger</h1>
      <p className="sub">walking skeleton</p>

      <div className="row">
        <span className="label">api</span>
        <span className={health?.ok ? "value ok" : "value"}>{apiStatus}</span>
      </div>

      <div className="row">
        <span className="label">database</span>
        <span className={health?.db ? "value ok" : "value"}>{dbStatus}</span>
      </div>

      {error && <p className="error">api unreachable: {error}</p>}
    </main>
  );
}
