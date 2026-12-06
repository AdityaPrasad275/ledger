import { formatDate } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import type { NodeRef, RegisterTransfer } from "../../api/contract";

function label(node: NodeRef): string {
  if (node.path === "genesis") return "opening";
  if (node.path === "unexplained") return "unexplained";
  return node.kind === "expense" || node.kind === "income" ? node.path : node.name;
}

function tone(transfer: RegisterTransfer): "out" | "in" | "move" {
  if (transfer.to.kind === "expense") return "out";
  if (transfer.from.kind === "expense") return "in";
  if (transfer.from.kind === "income") return "in";
  if (transfer.to.kind === "income") return "out";
  return "move";
}

function tag(transfer: RegisterTransfer): string | null {
  if (transfer.from.path === "genesis" || transfer.to.path === "genesis") return "opening";
  if (transfer.from.kind === "expense") return "refund";
  if (transfer.to.kind === "income") return "reversal";
  return null;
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
    return <p className="empty">Nothing recorded yet. The first transfer starts the book.</p>;
  }

  return (
    <>
      {error && <p className="form-error">{error}</p>}
      <ol className="register">
        {transfers.map((transfer) => {
          const direction = tone(transfer);
          const note = tag(transfer);

          return (
            <li className="entry" key={transfer.id}>
              <time className="entry-date" dateTime={transfer.date}>
                {formatDate(transfer.date)}
              </time>

              <div className="entry-main">
                <p className="entry-route">
                  <span>{label(transfer.from)}</span>
                  <span className="arrow" aria-hidden="true">
                    →
                  </span>
                  <span>{label(transfer.to)}</span>
                  {note && <span className={`tag tag-${note}`}>{note}</span>}
                </p>
                {transfer.note && transfer.note.toLowerCase() !== "opening balance" && (
                  <p className="entry-note">{transfer.note}</p>
                )}
              </div>

              <span className={`entry-amount amount-${direction}`}>
                {direction === "out" ? "−" : direction === "in" ? "+" : ""}
                {formatMoney(transfer.amountPaise)}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
