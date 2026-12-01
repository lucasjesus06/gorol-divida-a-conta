import { describe, expect, it } from "vitest";
import { formatCents } from "@/domain/money";
import { outingMeta } from "./outing-labels";

const outing = { id: "o1", name: "Churrasco", kind: "event", status: "active", role: "member", icon: { emoji: null, color: "violet", shine: false }, createdAt: new Date(), closedAt: null, peopleCount: 5 } as const;

describe("card do rolê", () => {
  it("mostra se o rolê está aberto ou com a conta fechada, antes do tipo e do resumo", () => {
    expect(outingMeta(outing, { totalCents: 45000, netCents: 0 })).toBe(`Aberto · Pontual · 5 pessoas · ${formatCents(45000)}`);
    expect(outingMeta({ ...outing, status: "closed", closedAt: new Date() }, { totalCents: 45000, netCents: 0 })).toBe(`Conta fechada · Pontual · 5 pessoas · ${formatCents(45000)}`);
  });

  it("no histórico, o rolê aparece como encerrado", () => {
    expect(outingMeta({ ...outing, status: "closed", closedAt: new Date(), peopleCount: 1 }, undefined, "Rolê encerrado")).toBe(`Rolê encerrado · Pontual · 1 pessoa · ${formatCents(0)}`);
  });
});
