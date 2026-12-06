export type User = {
  username: string;
};

export type Account = {
  id: string;
  name: string;
  kind: "asset" | "liability";
  path: string;
  balancePaise: number;
};

export type Category = {
  id: string;
  name: string;
  kind: "expense" | "income";
  path: string;
  parentId: string | null;
  totalPaise: number;
};

export type LedgerState = {
  accounts: Account[];
  categories: Category[];
};

export type Transfer = {
  id: string;
  fromId: string;
  toId: string;
  amountPaise: number;
  date: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

export type NodeRef = {
  id: string;
  name: string;
  path: string;
  kind: "asset" | "liability" | "equity" | "expense" | "income";
};

export type RegisterTransfer = Transfer & {
  from: NodeRef;
  to: NodeRef;
};

export type NodeResponse = {
  node: NodeRef;
  state: LedgerState;
};

export type TransferResponse = {
  transfer: Transfer;
  state: LedgerState;
};
