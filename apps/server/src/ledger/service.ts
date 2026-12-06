import type { DatabaseSync } from "node:sqlite";
import {
  displayBalance,
  isInSubtree,
  planOperation,
  slugify,
  validateTransfer,
  type Node,
  type Operation,
  type Transfer,
} from "@ledger/core";
import { withTransaction } from "../db/connection.js";
import { isCalendarDate } from "../validation.js";
import { ConflictError, NotFoundError, ValidationError } from "../errors.js";
import {
  buildRegister,
  buildState,
  type LedgerState,
  type RegisterEntry,
} from "./read-model.js";
import type { LedgerRepository } from "./repository.js";

export type CreateNodeKind = "asset" | "liability" | "expense" | "income";

export type CreateNodeInput = {
  id?: string;
  kind: CreateNodeKind;
  name: string;
  parentId?: string | null;
  openingBalancePaise?: number;
  openingBalanceDate?: string;
};

export type CreateTransferInput = {
  id?: string;
  fromId: string;
  toId: string;
  amountPaise: number;
  date: string;
  note?: string;
  counterparty?: string;
};

/** An operation plus the optional client id used for idempotent retries. */
export type CreateOperationInput = Operation & { id?: string };

export type SetAccountBalanceInput = {
  id?: string;
  accountId: string;
  balancePaise: number;
  date: string;
};

export type RegisterFilters = {
  limit: number;
  accountId?: string;
  categoryPath?: string;
  from?: string;
  to?: string;
};

export interface LedgerService {
  getState(): LedgerState;
  createNode(input: CreateNodeInput): { node: Node; state: LedgerState; created: boolean };
  createTransfer(input: CreateTransferInput): {
    transfer: Transfer;
    state: LedgerState;
    created: boolean;
  };
  createOperation(input: CreateOperationInput): {
    transfer: Transfer;
    state: LedgerState;
    created: boolean;
    operation: Operation["kind"];
  };
  setAccountBalance(input: SetAccountBalanceInput): {
    transfer: Transfer | null;
    state: LedgerState;
    created: boolean;
  };
  listRegister(filters: RegisterFilters): RegisterEntry[];
}

export function createLedgerService({
  db,
  repository,
}: {
  db: DatabaseSync;
  repository: LedgerRepository;
}): LedgerService {
  function snapshot(): LedgerState {
    return buildState(repository.listNodes(), repository.listTransfers());
  }

  return {
    getState: snapshot,

    createNode(input) {
      const id = input.id ?? crypto.randomUUID();

      // A retried create returns the row it already made.
      const existing = repository.getNode(id);
      if (existing) {
        return { node: existing, state: snapshot(), created: false };
      }

      const name = input.name.trim();
      const slug = slugify(name);
      if (!slug) {
        throw new ValidationError("Name must contain a letter or digit.");
      }

      const parent = input.parentId ? repository.getNode(input.parentId) : null;
      if (input.parentId && !parent) {
        throw new NotFoundError("Parent node not found.");
      }
      if (parent && (parent.system || parent.archivedAt)) {
        throw new ValidationError("That parent is not available.");
      }
      if (parent && !(parent.kind === "expense" || parent.kind === "income")) {
        throw new ValidationError("Only categories can have children.");
      }
      if (parent && parent.kind !== input.kind) {
        throw new ValidationError("A child must have the same kind as its parent.");
      }

      const path = parent ? `${parent.path}/${slug}` : slug;
      if (repository.getNodeByPath(path)) {
        throw new ConflictError(`A node already exists at "${path}".`);
      }

      const openingBalance = input.openingBalancePaise ?? 0;
      if (
        input.openingBalancePaise !== undefined &&
        input.kind !== "asset" &&
        input.kind !== "liability"
      ) {
        throw new ValidationError("Only accounts (asset or liability) can have an opening balance.");
      }

      const openingDate = input.openingBalanceDate ?? new Date().toISOString().slice(0, 10);
      if (!isCalendarDate(openingDate)) {
        throw new ValidationError("Opening balance date is not a real date.");
      }

      const now = new Date().toISOString();

      withTransaction(db, () => {
        repository.insertNode({
          id,
          kind: input.kind,
          name,
          path,
          parentId: parent?.id ?? null,
          createdAt: now,
          updatedAt: now,
        });

        if (openingBalance > 0) {
          const [fromId, toId] = input.kind === "asset" ? ["genesis", id] : [id, "genesis"];

          repository.insertTransfer({
            id: `opening-${id}`,
            fromId,
            toId,
            amountPaise: openingBalance,
            date: openingDate,
            note: "Opening balance",
            counterparty: null,
            createdAt: now,
            updatedAt: now,
          });
        }
      });

      const node = repository.getNode(id)!;
      return { node, state: snapshot(), created: true };
    },

    createTransfer(input) {
      if (input.id) {
        const existing = repository.getTransfer(input.id);
        if (existing) {
          return { transfer: existing, state: snapshot(), created: false };
        }
      }

      const from = repository.getNode(input.fromId);
      const to = repository.getNode(input.toId);

      if (!from) {
        throw new NotFoundError("Source node not found.");
      }
      if (!to) {
        throw new NotFoundError("Destination node not found.");
      }

      const validation = validateTransfer(from, to, input.amountPaise);
      if (!validation.ok) {
        throw new ValidationError(validation.message, validation.code);
      }

      const id = input.id ?? crypto.randomUUID();
      const note = input.note?.trim() ? input.note.trim() : null;
      const counterparty = input.counterparty?.trim() ? input.counterparty.trim() : null;
      const now = new Date().toISOString();

      repository.insertTransfer({
        id,
        fromId: from.id,
        toId: to.id,
        amountPaise: input.amountPaise,
        date: input.date,
        note,
        counterparty,
        createdAt: now,
        updatedAt: now,
      });

      const transfer = repository.getTransfer(id)!;
      return { transfer, state: snapshot(), created: true };
    },

    createOperation(input) {
      if (input.id) {
        const existing = repository.getTransfer(input.id);
        if (existing) {
          return {
            transfer: existing,
            state: snapshot(),
            created: false,
            operation: input.kind,
          };
        }
      }

      const ids =
        input.kind === "move"
          ? [input.fromAccountId, input.toAccountId]
          : [input.accountId, input.categoryId];

      const nodes = new Map<string, Node>();
      for (const nodeId of ids) {
        const node = repository.getNode(nodeId);
        if (node) nodes.set(nodeId, node);
      }

      const plan = planOperation(input, nodes);
      if (!plan.ok) {
        if (plan.code === "MISSING_ACCOUNT" || plan.code === "MISSING_CATEGORY") {
          throw new NotFoundError(plan.message);
        }
        throw new ValidationError(plan.message, plan.code);
      }

      const id = input.id ?? crypto.randomUUID();
      const now = new Date().toISOString();

      repository.insertTransfer({
        id,
        ...plan.transfer,
        createdAt: now,
        updatedAt: now,
      });

      const transfer = repository.getTransfer(id)!;
      return {
        transfer,
        state: snapshot(),
        created: true,
        operation: input.kind,
      };
    },

    setAccountBalance(input) {
      if (input.id) {
        const existing = repository.getTransfer(input.id);
        if (existing) {
          return { transfer: existing, state: snapshot(), created: false };
        }
      }

      const account = repository.getNode(input.accountId);
      if (!account) {
        throw new NotFoundError("Account not found.");
      }
      if (account.archivedAt) {
        throw new ValidationError("That account is archived.");
      }
      if (account.kind !== "asset" && account.kind !== "liability") {
        throw new ValidationError("Only accounts can have their balance set.");
      }
      if (!Number.isSafeInteger(input.balancePaise)) {
        throw new ValidationError("Balance must be a whole number of paise.");
      }

      const current = displayBalance(account, repository.listTransfers());
      const delta = input.balancePaise - current;

      if (delta === 0) {
        return { transfer: null, state: snapshot(), created: false };
      }

      const id = input.id ?? crypto.randomUUID();
      const now = new Date().toISOString();
      const fromId = delta > 0 ? "genesis" : account.id;
      const toId = delta > 0 ? account.id : "genesis";
      const amountPaise = Math.abs(delta);

      repository.insertTransfer({
        id,
        fromId,
        toId,
        amountPaise,
        date: input.date,
        note: "Balance adjustment",
        counterparty: null,
        createdAt: now,
        updatedAt: now,
      });

      const transfer = repository.getTransfer(id)!;
      return { transfer, state: snapshot(), created: true };
    },

    listRegister(filters) {
      const nodes = repository.listNodes(true);

      let nodeIds: string[] | undefined;
      if (filters.categoryPath) {
        nodeIds = nodes
          .filter((node) => isInSubtree(node.path, filters.categoryPath!))
          .map((node) => node.id);

        if (nodeIds.length === 0) return [];
      }

      const transfers = repository.listRegister({
        limit: filters.limit,
        accountId: filters.accountId,
        nodeIds,
        from: filters.from,
        to: filters.to,
      });

      return buildRegister(nodes, transfers);
    },
  };
}
