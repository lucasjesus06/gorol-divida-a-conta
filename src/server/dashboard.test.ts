import { beforeEach, describe, expect, it, vi } from "vitest";
import { outingParticipants, people } from "@/db/schema";
import { approveAccount, createTestDatabase } from "@/test/database";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));

const outingsServer = await import("./outings");
const expensesServer = await import("./expenses");
const server = await import("./dashboard");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

let lucas: string;
let maria: string;
let caio: string;

async function person(name: string, phone: string, outing: string) {
  const [row] = await db().insert(people).values({ displayName: name, phone: `+55${phone}` }).returning({ id: people.id });
  await approveAccount(db(), row.id);
  await db().insert(outingParticipants).values({ outingId: outing, personId: row.id, displayName: name });
  return row.id;
}

beforeEach(async () => {
  state.db = await createTestDatabase();
  const [owner] = await db().insert(people).values({ displayName: "Lucas", phone: "+5511999990000" }).returning();
  await approveAccount(db(), owner.id);
  lucas = owner.id;
  const mine = await outingsServer.createOuting({ personId: lucas, displayName: "Lucas" }, { name: "Churrasco", kind: "event" });
  maria = await person("Maria", "11999990001", mine);
  await expensesServer.registerExpense(lucas, mine, {
    description: "Carne",
    totalCents: 10000,
    payers: [{ personId: lucas, amountCents: 10000 }],
    split: { method: "equal", personIds: [lucas, maria] },
    occurredAt: daysAgo(10),
  });
  const others = await outingsServer.createOuting({ personId: maria, displayName: "Maria" }, { name: "Só da Maria", kind: "event" });
  caio = await person("Caio", "11999990002", others);
  await expensesServer.registerExpense(maria, others, {
    description: "Segredo",
    totalCents: 8000,
    payers: [{ personId: maria, amountCents: 8000 }],
    split: { method: "equal", personIds: [maria, caio] },
    occurredAt: daysAgo(9),
  });
});

describe("painel de números", () => {
  it("usa só os rolês da pessoa e a parte dela", async () => {
    const dashboard = await server.getDashboard(lucas, "3m");
    expect(dashboard.spending.totalCents).toBe(5000);
    expect(dashboard.expenses).toMatchObject({ count: 1, paidCents: 10000 });
    expect(dashboard.outings.count).toBe(1);
    expect(dashboard.topSpending.map((entry) => entry.name)).toEqual(["Maria"]);
    expect(dashboard.topEncounters.map((entry) => entry.name)).toEqual(["Maria"]);
  });

  it("quem não está em nenhum rolê recebe o painel vazio", async () => {
    const [stranger] = await db().insert(people).values({ displayName: "Zé", phone: "+5511999990009" }).returning();
    const dashboard = await server.getDashboard(stranger.id, "all");
    expect(dashboard.expenses.count).toBe(0);
    expect(dashboard.topSpending).toEqual([]);
  });
});
