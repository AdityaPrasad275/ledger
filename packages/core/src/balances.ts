import { paise, type Paise } from "./money.js";
import type { Node, Transfer } from "./types.js";

/** Signed net: +amount to `to`, -amount from `from`. */
export function netForNode(nodeId: string, transfers: readonly Transfer[]): Paise {
  let total = 0;
  for (const transfer of transfers) {
    if (transfer.toId === nodeId) total += transfer.amountPaise;
    if (transfer.fromId === nodeId) total -= transfer.amountPaise;
  }
  return paise(total);
}

/**
 * Balance as a human reads it.
 * Assets and expenses: in - out. Liabilities and income: out - in.
 */
export function displayBalance(node: Node, transfers: readonly Transfer[]): Paise {
  const net = netForNode(node.id, transfers);
  switch (node.kind) {
    case "asset":
    case "expense":
      return net;
    case "liability":
    case "income":
      return paise(-net);
    case "equity":
      return net;
  }
}
