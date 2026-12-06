import type { OperationInput, OperationKind } from "../api/contract";
import { formatMoney } from "./money";

export type OperationDraft = {
  accountId: string;
  categoryId: string;
  fromAccountId: string;
  toAccountId: string;
  counterparty: string;
  amountPaise: number;
  date: string;
  note: string;
};

export type SentenceParts = {
  accountName?: string;
  categoryName?: string;
  counterparty?: string;
  fromAccountName?: string;
  toAccountName?: string;
};

function text(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/** Build the wire payload for the selected mode. */
export function buildOperation(mode: OperationKind, draft: OperationDraft): OperationInput {
  const note = text(draft.note);
  const counterparty = text(draft.counterparty);

  switch (mode) {
    case "spend":
      return {
        kind: "spend",
        accountId: draft.accountId,
        categoryId: draft.categoryId,
        ...(counterparty ? { counterparty } : {}),
        amountPaise: draft.amountPaise,
        date: draft.date,
        ...(note ? { note } : {}),
      };

    case "receive":
      return {
        kind: "receive",
        accountId: draft.accountId,
        categoryId: draft.categoryId,
        ...(counterparty ? { counterparty } : {}),
        amountPaise: draft.amountPaise,
        date: draft.date,
        ...(note ? { note } : {}),
      };

    case "move":
      return {
        kind: "move",
        fromAccountId: draft.fromAccountId,
        toAccountId: draft.toAccountId,
        amountPaise: draft.amountPaise,
        date: draft.date,
        ...(note ? { note } : {}),
      };

    case "refund":
      return {
        kind: "refund",
        accountId: draft.accountId,
        categoryId: draft.categoryId,
        ...(counterparty ? { counterparty } : {}),
        amountPaise: draft.amountPaise,
        date: draft.date,
        ...(note ? { note } : {}),
      };
  }
}

function name(value: string | undefined): string {
  return value?.trim() || "…";
}

/** The sentence the form shows before saving. */
export function operationSentence(
  mode: OperationKind,
  parts: SentenceParts,
  amountPaise: number,
): string {
  const amount = formatMoney(amountPaise);
  const party = text(parts.counterparty);

  switch (mode) {
    case "spend":
      return `Paid ${amount} from ${name(parts.accountName)} on ${name(parts.categoryName)}${
        party ? ` to ${party}` : ""
      }.`;

    case "receive":
      return `Received ${amount} into ${name(parts.accountName)} for ${name(
        parts.categoryName,
      )}${party ? ` from ${party}` : ""}.`;

    case "move":
      return `Moved ${amount} from ${name(parts.fromAccountName)} to ${name(
        parts.toAccountName,
      )}.`;

    case "refund":
      return `Refunded ${amount} into ${name(parts.accountName)} for ${name(
        parts.categoryName,
      )}${party ? ` from ${party}` : ""}.`;
  }
}
