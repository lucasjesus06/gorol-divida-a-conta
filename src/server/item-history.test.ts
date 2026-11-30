import { beforeEach, describe, expect, it, vi } from "vitest";
import { people } from "@/db/schema";
import { approveAccount, createTestDatabase, insertExpense } from "@/test/database";
import { addAndJoin } from "@/test/join-outing";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));

const outingsServer = await import("./outings");
const server = await import("./item-history");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

let lucas: string;
let maria: string;
let outingId: string;

beforeEach(async () => {
  state.db = await createTestDatabase();
  const [owner] = await db().insert(people).values({ displayName: "Lucas", phone: "+5511999990000" }).returning();
  await approveAccount(db(), owner.id);
  lucas = owner.id;
  outingId = await outingsServer.createOuting({ personId: lucas, displayName: "Lucas" }, { name: "Churrasco", kind: "event" });
  const [other] = await db().insert(people).values({ displayName: "Maria", phone: "+5511999990001" }).returning();
  await approveAccount(db(), other.id);
  await addAndJoin(lucas, outingId, { name: "Maria", phone: "11999990001" });
  maria = other.id;
});

const spend = (registeredBy: string, description: string) =>
  insertExpense(db(), { outingId, registeredBy, description, totalCents: 1000, payers: { [lucas]: 1000 }, shares: { [lucas]: 500, [maria]: 500 } });

describe("histórico de itens", () => {
  it("devolve só o que a própria pessoa digitou, o mais usado primeiro, sem repetir", async () => {
    await spend(lucas, "Carne");
    await spend(lucas, "carne");
    await spend(lucas, "Gelo");
    await spend(lucas, "Carne");
    await spend(maria, "Segredo da Maria");
    expect(await server.listItemHistory(lucas)).toEqual(["Carne", "Gelo"]);
    expect(await server.listItemHistory(maria)).toEqual(["Segredo da Maria"]);
  });

  it("quem nunca lançou nada recebe a lista vazia", async () => {
    expect(await server.listItemHistory(lucas)).toEqual([]);
  });
});
