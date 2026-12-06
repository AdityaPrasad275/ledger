import { formatDate } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import type { NodeRef, RegisterTransfer } from "../../api/contract";

function nodeLabel(node: NodeRef): string {
  if (node.path === "genesis") return "opening";
  if (node.path === "unexplained") return "unexplained";
  return node.kind === "expense" || node.kind === "income" ? node.path : node.name;
}

function fallbackDirection(transfer: RegisterTransfer): "out" | "in" | "move" {
  if (transfer.to.kind === "expense") return "out";
  if (transfer.from.kind === "expense") return "in";
  if (transfer.from.kind === "income") return "in";
  if (transfer.to.kind === "income") return "out";
  return "move";
}

function direction(transfer: RegisterTransfer): "out" | "in" | "move" {
  switch (transfer.operation) {
    case "spend":
      return "out";
    case "receive":
    case "refund":
      return "in";
    case "move":
      return "move";
    default:
      return fallbackDirection(transfer);
  }
}

function tag(transfer: RegisterTransfer): string | null {
  if (transfer.operation === "refund") return "refund";
  if (transfer.note === "Balance adjustment") return "adjustment";
  if (transfer.from.path === "genesis" || transfer.to.path === "genesis") return "opening";
  if (transfer.from.kind === "expense") return "refund";
  if (transfer.to.kind === "income") return "reversal";
  return null;
}

function Route({ transfer, badge }: { transfer: RegisterTransfer; badge: string | null }) {
  const suffix = badge ? <span className={`tag tag-${badge}`}>{badge}</span> : null;

  if (transfer.operation === "move") {
    return (
      <p className="entry-route">
        <span>{transfer.from.name}</span>
        <span className="arrow" aria-hidden="true">
          →
        </span>
        <span>{transfer.to.name}</span>
        {suffix}
      </p>
    );
  }

  if (transfer.operation === "spend") {
    return (
      <p className="entry-route">
        <span>{transfer.to.path}</span>
        {transfer.counterparty && <span className="entry-party">{transfer.counterparty}</span>}
        <span className="entry-account">{transfer.from.name}</span>
        {suffix}
      </p>
    );
  }

  if (transfer.operation === "receive" || transfer.operation === "refund") {
    return (
      <p className="entry-route">
        <span>{transfer.from.path}</span>
        {transfer.counterparty && <span className="entry-party">{transfer.counterparty}</span>}
        <span className="entry-account">{transfer.to.name}</span>
        {suffix}
      </p>
    );
  }

  return (
    <p className="entry-route">
      <span>{nodeLabel(transfer.from)}</span>
      <span className="arrow" aria-hidden="true">
        →
      </span>
      <span>{nodeLabel(transfer.to)}</span>
      {suffix}
    </p>
  );
}

export function RegisterList({
  transfers,
  loading,
  error,
}: {
  transfers: RegisterTransfer[] | null;
  loading: boolean;
  error: string | null;
}) {
  if (loading && !transfers) return <p className="empty">reading the register…</p>;
  if (error && !transfers) return <p className="form-error">{error}</p>;
  if (!transfers || transfers.length === 0) {
    return <p className="empty">Nothing recorded yet. The first operation starts the book.</p>;
  }

  return (
    <>
      {error && <p className="form-error">{error}</p>}
      <ol className="register">
        {transfers.map((transfer) => {
          const dir = direction(transfer);
          const badge = tag(transfer);

          return (
            <li className="entry" key={transfer.id}>
              <time className="entry-date" dateTime={transfer.date}>
                {formatDate(transfer.date)}
              </time>

              <div className="entry-main">
                <Route transfer={transfer} badge={badge} />
                {transfer.note && transfer.note.toLowerCase() !== "opening balance" && (
                  <p className="entry-note">{transfer.note}</p>
                )}
              </div>

              <span className={`entry-amount amount-${dir}`}>
                {dir === "out" ? "−" : dir === "in" ? "+" : ""}
                {formatMoney(transfer.amountPaise)}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
