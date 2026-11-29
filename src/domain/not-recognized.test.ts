import { describe, expect, it } from "vitest";
import { notRecognizedBlocker, sharesWithout, type NotRecognizedInput } from "./not-recognized";

const clean: NotRecognizedInput = { isOwner: false, paidAnExpense: false, hasPayments: false, hasTransfers: false, hasAmnesties: false, hasOpenBillClaims: false };
const total = (shares: { amountCents: number }[]) => shares.reduce((sum, share) => sum + share.amountCents, 0);

describe("sharesWithout", () => {
  it("por igual: a parte de quem sai é dividida igualmente entre os que ficaram", () => {
    const expense = { payers: [{ participantId: "rafa", amountCents: 9000 }], shares: new Map([["rafa", 3000], ["sara", 3000], ["davi", 3000]]) };
    const shares = sharesWithout(expense, "davi");
    expect(Object.fromEntries(shares.map((share) => [share.participantId, share.amountCents]))).toEqual({ rafa: 4500, sara: 4500 });
  });

  it("por valores: cada um assume na proporção do que já tinha, e a soma continua igual ao total", () => {
    const expense = { payers: [{ participantId: "rafa", amountCents: 10000 }], shares: new Map([["rafa", 6000], ["sara", 3000], ["davi", 1000]]) };
    const shares = sharesWithout(expense, "davi");
    expect(Object.fromEntries(shares.map((share) => [share.participantId, share.amountCents]))).toEqual({ rafa: 6667, sara: 3333 });
    expect(total(shares)).toBe(10000);
  });

  it("se só quem saiu estava na despesa, volta para quem pagou", () => {
    const expense = { payers: [{ participantId: "rafa", amountCents: 3000 }, { participantId: "sara", amountCents: 1000 }], shares: new Map([["davi", 4000]]) };
    expect(sharesWithout(expense, "davi")).toEqual([
      { participantId: "rafa", amountCents: 3000 },
      { participantId: "sara", amountCents: 1000 },
    ]);
  });
});

describe("notRecognizedBlocker", () => {
  it("só quem não deixou rastro no rolê sai dizendo que não participou", () => {
    expect(notRecognizedBlocker(clean)).toBeNull();
    expect(notRecognizedBlocker({ ...clean, isOwner: true })).toContain("dono");
    expect(notRecognizedBlocker({ ...clean, paidAnExpense: true })).toContain("pagou uma despesa");
    expect(notRecognizedBlocker({ ...clean, hasPayments: true })).toContain("pagamentos");
    expect(notRecognizedBlocker({ ...clean, hasTransfers: true })).toContain("transferência");
    expect(notRecognizedBlocker({ ...clean, hasAmnesties: true })).toContain("perdoada");
    expect(notRecognizedBlocker({ ...clean, hasOpenBillClaims: true })).toContain("conta ainda aberta");
  });
});
