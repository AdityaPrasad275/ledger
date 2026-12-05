import { paise, type Paise } from "./money.js";
import type { Node, Transfer } from "./types.js";

function normalizePath(path: string): string {
  return path.replace(/^\/+|\/+$/g, "");
}

/** True when `path` is `root` itself or somewhere inside its subtree. */
export function isInSubtree(path: string, root: string): boolean {
  const normalized = normalizePath(root);
  return path === normalized || path.startsWith(`${normalized}/`);
}

/**
 * A category's signed total: every transfer into its subtree minus every
 * transfer out of it, for the inclusive date range. Reversals therefore
 * reduce it. Income flows out of its category, so its signed total is
 * negative; the API negates it for display as "earned".
 */
export function categoryTotal(
  nodes: readonly Pick<Node, "id" | "path">[],
  transfers: readonly Transfer[],
  path: string,
  fromDate?: string,
  toDate?: string,
): Paise {
  const normalized = normalizePath(path);
  const ids = new Set(
    nodes.filter((node) => isInSubtree(node.path, normalized)).map((node) => node.id),
  );

  let total = 0;
  for (const transfer of transfers) {
    if (fromDate !== undefined && transfer.date < fromDate) continue;
    if (toDate !== undefined && transfer.date > toDate) continue;
    if (ids.has(transfer.toId)) total += transfer.amountPaise;
    if (ids.has(transfer.fromId)) total -= transfer.amountPaise;
  }

  return paise(total);
}
