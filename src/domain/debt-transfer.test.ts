import { describe, expect, it } from "vitest";
import { anExpense } from "@/test/expense-fixtures";
import { forgivableBetween } from "./amnesty";
import { planDebtTransfer, type DebtTransfer } from "./debt-transfer";
import { computeOutingBalances } from "./outing-balance";
import { pairStatement } from "./pair-statement";
import { manualRoute } from "./settlement-routes";

// Rafa pagou 90 por igual (Rafa, Sara, Davi); Sara pagou 60 por igual. Davi deve 30 ao Rafa e 20 à Sara.
const OUTING = "churrasco";
const carne = anExpense({ id: "carne", outingId: OUTING, payers: [{ participantId: "rafa", amountCents: 9000 }], split: { method: "equal", participantIds: ["rafa", "sara", "davi"] } });
const bebida = anExpense({ id: "bebida", outingId: OUTING, payers: [{ participantId: "sara", amountCents: 6000 }], split: { method: "equal", participantIds: ["rafa", "sara", "davi"] } });
const expenses = [carne, bebida];

const owedByDavi = new Map([
  ["rafa", 3000],
  ["sara", 2000],
]);

function accepted(items: DebtTransfer["items"], toId = "eva"): DebtTransfer {
  return { id: "t1", outingId: OUTING, fromId: "davi", toId, acceptedAt: new Date("2026-11-20T12:00:00Z"), items };
}

describe("planDebtTransfer", () => {
  it("divide o valor entre quem a pessoa deve, na proporção do que cada um tem a receber", () => {
    expect(planDebtTransfer("davi", "eva", 5000, owedByDavi)).toEqual([
      { creditorId: "rafa", amountCents: 3000 },
      { creditorId: "sara", amountCents: 2000 },
    ]);
    expect(planDebtTransfer("davi", "eva", 1001, owedByDavi)).toEqual([
      { creditorId: "rafa", amountCents: 601 },
      { creditorId: "sara", amountCents: 400 },
    ]);
  });

  it("recusa transferir para si mesmo, valor inválido, mais do que deve ou sem dívida", () => {
    expect(() => planDebtTransfer("davi", "davi", 100, owedByDavi)).toThrow("outra pessoa");
    expect(() => planDebtTransfer("davi", "eva", 0, owedByDavi)).toThrow("maior que zero");
    expect(() => planDebtTransfer("davi", "eva", 5001, owedByDavi)).toThrow("transfira até esse valor");
    expect(() => planDebtTransfer("davi", "eva", 100, new Map([["rafa", -100]]))).toThrow("não deve nada");
  });
});

describe("transferência aceita", () => {
  const transfer = accepted(planDebtTransfer("davi", "eva", 5000, owedByDavi));

  it("no rolê: quem pediu fica em dia, quem aceitou passa a dever, os credores não mudam", () => {
    const nets = Object.fromEntries([...computeOutingBalances(OUTING, expenses, [], [], [], [transfer]).values()].map((balance) => [balance.participantId, balance.netCents]));
    expect(nets).toEqual({ rafa: 4000, sara: 1000, davi: 0, eva: -5000 });
  });

  it("entre as pessoas: cada credor passa a cobrar quem aceitou, e quem pediu não deve a ninguém", () => {
    expect(pairStatement("rafa", "davi", expenses, [], [], [], [transfer]).netCents).toBe(0);
    expect(pairStatement("rafa", "eva", expenses, [], [], [], [transfer]).netCents).toBe(3000);
    expect(pairStatement("sara", "eva", expenses, [], [], [], [transfer]).netCents).toBe(2000);
    expect(pairStatement("davi", "eva", expenses, [], [], [], [transfer]).netCents).toBe(0);
    expect(pairStatement("eva", "rafa", expenses, [], [], [], [transfer]).entries.at(-1)).toMatchObject({ kind: "transfer", effectCents: -3000 });
  });

  it("na rota manual, quem aceitou paga os credores de quem pediu", () => {
    const route = manualRoute(OUTING, expenses, [], [], [], [transfer]);
    expect(route).toEqual(
      expect.arrayContaining([
        { fromId: "eva", toId: "rafa", amountCents: 3000 },
        { fromId: "eva", toId: "sara", amountCents: 2000 },
      ]),
    );
    expect(route.some((item) => item.fromId === "davi")).toBe(false);
  });

  it("assumir uma dívida que era com você mesmo só diminui o que te devem", () => {
    const toSara = accepted([{ creditorId: "sara", amountCents: 2000 }], "sara");
    expect(pairStatement("sara", "davi", expenses, [], [], [], [toSara]).netCents).toBe(0);
  });

  it("o credor não perdoa de quem pediu o que já foi transferido", () => {
    expect(forgivableBetween("rafa", "davi", expenses, [], [], [], [transfer]).maxCents).toBe(0);
  });
});
