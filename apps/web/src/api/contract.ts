export type User = {
  id: string;
  username: string;
};

export type Account = {
  id: string;
  name: string;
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

export type OperationKind = "spend" | "receive" | "move" | "refund";

export type SpendInput = {
  kind: "spend";
  accountId: string;
  categoryId: string;
  counterparty?: string;
  amountPaise: number;
  date: string;
  note?: string;
};

export type ReceiveInput = {
  kind: "receive";
  accountId: string;
  categoryId: string;
  counterparty?: string;
  amountPaise: number;
  date: string;
  note?: string;
};

export type MoveInput = {
  kind: "move";
  fromAccountId: string;
  toAccountId: string;
  amountPaise: number;
  date: string;
  note?: string;
};

export type RefundInput = {
  kind: "refund";
  accountId: string;
  categoryId: string;
  counterparty?: string;
  amountPaise: number;
  date: string;
  note?: string;
};

export type OperationInput = SpendInput | ReceiveInput | MoveInput | RefundInput;

export type Transfer = {
  id: string;
  fromId: string;
  toId: string;
  amountPaise: number;
  date: string;
  note: string | null;
  counterparty: string | null;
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
  operation: OperationKind | null;
};

export type NodeResponse = {
  node: NodeRef;
  state: LedgerState;
};

export type TransferResponse = {
  transfer: Transfer;
  state: LedgerState;
};

export type SetBalanceResponse = {
  transfer: Transfer | null;
  state: LedgerState;
};

export type OperationResponse = {
  operation: OperationKind;
  transfer: Transfer;
  state: LedgerState;
};
