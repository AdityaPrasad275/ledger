import {
  categoryTotal,
  displayBalance,
  operationKindForTransfer,
  type Node,
  type OperationKind,
  type Transfer,
} from "@ledger/core";

export type AccountState = {
  id: string;
  name: string;
  kind: "asset" | "liability";
  path: string;
  balancePaise: number;
};

export type CategoryState = {
  id: string;
  name: string;
  kind: "expense" | "income";
  path: string;
  parentId: string | null;
  /** Positive when spent (expense) or earned (income). */
  totalPaise: number;
};

export type LedgerState = {
  accounts: AccountState[];
  categories: CategoryState[];
};

export type NodeRef = {
  id: string;
  name: string;
  path: string;
  kind: Node["kind"];
};

export type RegisterEntry = Transfer & {
  from: NodeRef;
  to: NodeRef;
  operation: OperationKind | null;
};

/** The home screen in one read: account balances and category totals. */
export function buildState(nodes: readonly Node[], transfers: readonly Transfer[]): LedgerState {
  const visible = nodes.filter((node) => !node.system && node.archivedAt === null);

  const accounts = visible
    .filter((node): node is Node & { kind: "asset" | "liability" } =>
      node.kind === "asset" || node.kind === "liability",
    )
    .map((node) => ({
      id: node.id,
      name: node.name,
      kind: node.kind,
      path: node.path,
      balancePaise: displayBalance(node, transfers),
    }));

  const categories = visible
    .filter((node): node is Node & { kind: "expense" | "income" } =>
      node.kind === "expense" || node.kind === "income",
    )
    .map((node) => {
      const signed = categoryTotal(nodes, transfers, node.path);
      return {
        id: node.id,
        name: node.name,
        kind: node.kind,
        path: node.path,
        parentId: node.parentId,
        totalPaise: node.kind === "income" ? -signed : signed,
      };
    });

  return { accounts, categories };
}

/** Register rows need the names of both endpoints, not just their ids. */
export function buildRegister(
  nodes: readonly Node[],
  transfers: readonly Transfer[],
): RegisterEntry[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));

  return transfers.flatMap((transfer) => {
    const from = byId.get(transfer.fromId);
    const to = byId.get(transfer.toId);
    if (!from || !to) return [];

    return [
      {
        ...transfer,
        from: { id: from.id, name: from.name, path: from.path, kind: from.kind },
        to: { id: to.id, name: to.name, path: to.path, kind: to.kind },
        operation: operationKindForTransfer(from, to),
      },
    ];
  });
}
