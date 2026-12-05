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

    fetch("/api/health")
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<Health>;
      })
      .then((data) => {
        if (!cancelled) setHealth(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main>
      <h1>Ledger</h1>
      <p className="sub">walking skeleton</p>

      <div className="row">
        <span className="label">api</span>
        <span className={health?.ok ? "value ok" : "value"}>
          {health ? (health.ok ? "ok" : "down") : error ? "down" : "…"}
        </span>
      </div>

      <div className="row">
        <span className="label">database</span>
        <span className={health?.db ? "value ok" : "value"}>
          {health ? (health.db ? "ok" : "down") : error ? "—" : "…"}
        </span>
      </div>

      {error && <p className="error">api unreachable: {error}</p>}
    </main>
  );
}
