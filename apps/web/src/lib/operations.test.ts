import { describe, expect, it } from "vitest";
import { buildOperation, operationSentence, type OperationDraft } from "./operations";

const draft: OperationDraft = {
  accountId: "upi",
  categoryId: "beauty",
  fromAccountId: "upi",
  toAccountId: "groww",
  counterparty: "  Blinkit  ",
  amountPaise: 54_000,
  date: "2026-12-06",
  note: "  lip gloss  ",
};

describe("buildOperation", () => {
  it("builds a spend with trimmed optional text", () => {
    expect(buildOperation("spend", draft)).toEqual({
      kind: "spend",
      accountId: "upi",
      categoryId: "beauty",
      counterparty: "Blinkit",
      amountPaise: 54_000,
      date: "2026-12-06",
      note: "lip gloss",
    });
  });

  it("omits empty optional text", () => {
    const operation = buildOperation("spend", {
      ...draft,
      counterparty: " ",
      note: "",
    });

    expect(operation).not.toHaveProperty("counterparty");
    expect(operation).not.toHaveProperty("note");
  });

  it("builds receive", () => {
    expect(buildOperation("receive", { ...draft, categoryId: "salary" })).toEqual({
      kind: "receive",
      accountId: "upi",
      categoryId: "salary",
      counterparty: "Blinkit",
      amountPaise: 54_000,
      date: "2026-12-06",
      note: "lip gloss",
    });
  });

  it("builds move without a counterparty", () => {
    expect(buildOperation("move", draft)).toEqual({
      kind: "move",
      fromAccountId: "upi",
      toAccountId: "groww",
      amountPaise: 54_000,
      date: "2026-12-06",
      note: "lip gloss",
    });
  });

  it("builds refund", () => {
    expect(buildOperation("refund", draft)).toEqual({
      kind: "refund",
      accountId: "upi",
      categoryId: "beauty",
      counterparty: "Blinkit",
      amountPaise: 54_000,
      date: "2026-12-06",
      note: "lip gloss",
    });
  });
});

describe("operationSentence", () => {
  it("writes a spend", () => {
    expect(
      operationSentence(
        "spend",
        { accountName: "UPI", categoryName: "Beauty", counterparty: "Blinkit" },
        54_000,
      ),
    ).toBe("Paid ₹540 from UPI on Beauty to Blinkit.");
  });

  it("omits the counterparty when absent", () => {
    expect(
      operationSentence("spend", { accountName: "UPI", categoryName: "Beauty" }, 54_000),
    ).toBe("Paid ₹540 from UPI on Beauty.");
  });

  it("writes a receive", () => {
    expect(
      operationSentence(
        "receive",
        { accountName: "UPI", categoryName: "Salary", counterparty: "Employer" },
        8_500_000,
      ),
    ).toBe("Received ₹85,000 into UPI for Salary from Employer.");
  });

  it("writes a move", () => {
    expect(
      operationSentence(
        "move",
        { fromAccountName: "UPI", toAccountName: "Groww" },
        500_000,
      ),
    ).toBe("Moved ₹5,000 from UPI to Groww.");
  });

  it("writes a refund", () => {
    expect(
      operationSentence(
        "refund",
        { accountName: "UPI", categoryName: "Beauty", counterparty: "Blinkit" },
        54_000,
      ),
    ).toBe("Refunded ₹540 into UPI for Beauty from Blinkit.");
  });
});
