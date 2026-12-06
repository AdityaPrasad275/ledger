import type { Paise } from "./money.js";

export type NodeKind = "asset" | "liability" | "equity" | "expense" | "income";

export interface Node {
  id: string;
  kind: NodeKind;
  name: string;
  path: string;
  parentId: string | null;
  system: boolean;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface Transfer {
  id: string;
  fromId: string;
  toId: string;
  amountPaise: Paise;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  note: string | null;
  /** The other party: payee for a spend, payer for a receive. */
  counterparty: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Observation {
  id: string;
  accountId: string;
  /** Local calendar date, YYYY-MM-DD. */
  observedOn: string;
  balancePaise: Paise;
  note: string | null;
  createdAt: string;
}
