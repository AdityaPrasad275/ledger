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
};

export type LedgerState = {
  accounts: Account[];
  categories: Category[];
};
