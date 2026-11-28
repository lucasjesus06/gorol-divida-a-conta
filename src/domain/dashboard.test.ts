import { describe, expect, it } from "vitest";
import { buildDashboard, parsePeriod, type DashboardInput } from "./dashboard";
import type { Expense } from "./expense";
import type { Payment } from "./payment";

const me = "me";
const now = new Date("2026-06-20T15:00:00Z");

function expense(id: string, outingId: string, occurredAt: string, total: number, payer: string, shares: Record<string, number>): Expense {
  return {
    id,
    outingId,
    version: 1,
    previousVersionId: null,
    status: "active",
    description: `Despesa ${id}`,
    totalCents: total,
    payers: [{ participantId: payer, amountCents: total }],
    split: { method: "exact", shares: Object.entries(shares).map(([participantId, amountCents]) => ({ participantId, amountCents })) },
    shares: new Map(Object.entries(shares)),
    evidence: [],
    registeredBy: payer,
    occurredAt: new Date(occurredAt),
    createdAt: new Date(occurredAt),
    voidedBy: null,
    voidReason: null,
  };
}

function payment(id: string, outingId: string, fromId: string, toId: string, declaredAt: string, amountCents: number): Payment {
  return { id, outingId, fromId, toId, amountCents, onBehalfOfId: null, status: "confirmed", proof: null, confirmedBy: "creditor", contestableUntil: null, contestReason: null, declaredAt: new Date(declaredAt), resolvedAt: new Date(declaredAt) };
}

const base: DashboardInput = {
  personId: me,
  expenses: [
    expense("e1", "o1", "2026-06-10T12:00:00Z", 10000, me, { me: 5000, ana: 5000 }),
    expense("e2", "o1", "2026-06-12T12:00:00Z", 3000, "ana", { me: 1000, ana: 1000, caio: 1000 }),
    expense("e3", "o2", "2026-04-02T12:00:00Z", 6000, "caio", { me: 2000, caio: 4000 }),
    expense("e4", "o3", "2026-01-05T12:00:00Z", 9000, me, { me: 9000 }),
  ],
  payments: [],
  outings: [
    { id: "o1", name: "Churrasco", createdAt: new Date("2026-06-09T12:00:00Z"), closedAt: null },
    { id: "o2", name: "Praia", createdAt: new Date("2026-04-01T12:00:00Z"), closedAt: new Date("2026-04-05T12:00:00Z") },
    { id: "o3", name: "Réveillon", createdAt: new Date("2026-01-04T12:00:00Z"), closedAt: new Date("2026-01-06T12:00:00Z") },
  ],
  participants: new Map([
    ["o1", ["me", "ana", "caio"]],
    ["o2", ["me", "caio"]],
    ["o3", ["me"]],
  ]),
  personNames: new Map([["ana", "Ana"], ["caio", "Caio"]]),
};

describe("período", () => {
  it("aceita só os períodos conhecidos e usa 3 meses por padrão", () => {
    expect(parsePeriod("12m")).toBe("12m");
    expect(parsePeriod("x")).toBe("3m");
    expect(parsePeriod(undefined)).toBe("3m");
  });
});

describe("gastos e despesas", () => {
  it("soma a parte da pessoa só no período e compara com o período anterior", () => {
    const dashboard = buildDashboard(base, "3m", now);
    expect(dashboard.spending.totalCents).toBe(5000 + 1000 + 2000);
    expect(dashboard.spending.previousCents).toBe(9000);
    expect(buildDashboard(base, "30d", now).spending.totalCents).toBe(6000);
    expect(buildDashboard(base, "all", now).spending.totalCents).toBe(17000);
    expect(buildDashboard(base, "all", now).spending.previousCents).toBeNull();
  });

  it("separa o que a pessoa pagou da parte dela e lista as maiores", () => {
    const { expenses } = buildDashboard(base, "3m", now);
    expect(expenses).toMatchObject({ count: 3, shareCents: 8000, paidCents: 10000, averageCents: 2667 });
    expect(expenses.biggest.map((item) => item.cents)).toEqual([5000, 2000, 1000]);
  });

  it("os meses sem gasto aparecem vazios no gráfico", () => {
    const { buckets } = buildDashboard(base, "all", now).spending;
    expect(buckets.map((bucket) => bucket.label)).toEqual(["jan/26", "fev/26", "mar/26", "abr/26", "mai/26", "jun/26"]);
    expect(buckets.map((bucket) => bucket.cents)).toEqual([9000, 0, 0, 2000, 0, 6000]);
  });

  it("não conta despesa anulada nem despesa sem a pessoa", () => {
    const voided = { ...expense("e5", "o1", "2026-06-11T12:00:00Z", 9900, "ana", { me: 9900 }), status: "voided" as const };
    const other = expense("e6", "o1", "2026-06-11T12:00:00Z", 9900, "ana", { ana: 5000, caio: 4900 });
    expect(buildDashboard({ ...base, expenses: [...base.expenses, voided, other] }, "3m", now).spending.totalCents).toBe(8000);
  });
});

describe("rolês e pessoas", () => {
  it("conta os rolês do período, abertos e encerrados, e os mais caros", () => {
    const { outings } = buildDashboard(base, "3m", now);
    expect(outings).toMatchObject({ count: 2, active: 1, closed: 1, averageCents: 4000 });
    expect(outings.costliest).toEqual([{ outingId: "o1", name: "Churrasco", cents: 6000 }, { outingId: "o2", name: "Praia", cents: 2000 }]);
  });

  it("ranqueia quem mais divide dinheiro e quem mais divide rolê com a pessoa", () => {
    const dashboard = buildDashboard(base, "3m", now);
    expect(dashboard.topSpending).toEqual([
      { personId: "ana", name: "Ana", value: 13000 },
      { personId: "caio", name: "Caio", value: 9000 },
    ]);
    expect(dashboard.topEncounters).toEqual([
      { personId: "caio", name: "Caio", value: 2 },
      { personId: "ana", name: "Ana", value: 1 },
    ]);
  });

  it("quem saiu da conta aparece como pessoa removida", () => {
    expect(buildDashboard({ ...base, personNames: new Map() }, "3m", now).topSpending[0]?.name).toBe("Pessoa removida");
  });

  it("o dia da semana usa o fuso do Brasil", () => {
    const late = expense("e7", "o1", "2026-06-16T01:30:00Z", 1000, me, { me: 1000 });
    const weekdays = buildDashboard({ ...base, expenses: [late] }, "30d", now).weekdays;
    expect(weekdays.find((day) => day.label === "seg")?.cents).toBe(1000);
  });
});

describe("pagamentos e melhores dias", () => {
  const paid = [
    payment("p1", "o1", "ana", me, "2026-06-11T12:00:00Z", 2000),
    payment("p2", "o1", "caio", me, "2026-06-12T18:00:00Z", 1000),
    payment("p3", "o2", "caio", me, "2026-04-15T12:00:00Z", 3000),
    payment("p4", "o2", "caio", me, "2026-04-25T12:00:00Z", 500),
    payment("p5", "o1", me, "ana", "2026-06-13T12:00:00Z", 700),
  ];

  it("soma o que entrou e o que saiu só dos pagamentos da pessoa", () => {
    const other = payment("p6", "o1", "ana", "caio", "2026-06-13T12:00:00Z", 9999);
    const { payments } = buildDashboard({ ...base, payments: [...paid, other] }, "3m", now);
    expect(payments).toMatchObject({ receivedCents: 6500, paidCents: 700 });
  });

  it("com poucos pagamentos não aponta padrão", () => {
    const { bestDays } = buildDashboard({ ...base, payments: paid.slice(0, 2) }, "3m", now);
    expect(bestDays).toMatchObject({ enoughData: false, fastest: null, richest: null });
  });

  it("aponta a janela do mês em que o dinheiro entra mais e a em que chega mais rápido", () => {
    const input: DashboardInput = {
      ...base,
      expenses: [
        expense("a", "o1", "2026-06-01T12:00:00Z", 10000, me, { me: 5000, ana: 5000 }),
        expense("b", "o1", "2026-05-18T12:00:00Z", 10000, me, { me: 5000, ana: 5000 }),
        expense("c", "o1", "2026-04-18T12:00:00Z", 10000, me, { me: 5000, ana: 5000 }),
      ],
      payments: [
        payment("q1", "o1", "ana", me, "2026-06-02T12:00:00Z", 1000),
        payment("q2", "o1", "ana", me, "2026-06-03T12:00:00Z", 1000),
        payment("q3", "o1", "ana", me, "2026-05-28T12:00:00Z", 4000),
        payment("q4", "o1", "ana", me, "2026-04-30T12:00:00Z", 4000),
      ],
    };
    const { bestDays } = buildDashboard(input, "3m", now);
    expect(bestDays.enoughData).toBe(true);
    expect(bestDays.fastest).toBe("Dias 1 a 10");
    expect(bestDays.richest).toBe("Dias 21 a 31");
    expect(bestDays.windows[0]).toMatchObject({ payments: 2, receivedCents: 2000 });
  });
});
