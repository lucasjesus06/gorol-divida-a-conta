import { beforeEach, describe, expect, it, vi } from "vitest";
import { debtTransfers, notifications, payments, people } from "@/db/schema";
import { approveAccount, createTestDatabase, insertExpense } from "@/test/database";
import { addAndJoin } from "@/test/join-outing";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));

const outingsServer = await import("./outings");
const expensesServer = await import("./expenses");
const balances = await import("./balances");
const server = await import("./debt-transfers");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

async function account(name: string, phone: string) {
  const [row] = await db().insert(people).values({ displayName: name, phone }).returning();
  await approveAccount(db(), row.id);
  return row.id;
}

let rafa: string;
let sara: string;
let davi: string;
let eva: string;
let outingId: string;

beforeEach(async () => {
  state.db = await createTestDatabase();
  rafa = await account("Rafa", "+5511999990001");
  sara = await account("Sara", "+5511999990002");
  davi = await account("Davi", "+5511999990003");
  eva = await account("Eva", "+5511999990004");
  outingId = await outingsServer.createOuting({ personId: rafa, displayName: "Rafa" }, { name: "Churrasco", kind: "event" });
  for (const [name, phone] of [["Sara", "11999990002"], ["Davi", "11999990003"], ["Eva", "11999990004"]]) {
    await addAndJoin(rafa, outingId, { name: name as string, phone: phone as string });
  }
  await expensesServer.declarePayer(rafa, outingId, sara);
  // Davi deve 30 ao Rafa e 20 à Sara; Eva não tem nada.
  await insertExpense(db(), { outingId, registeredBy: rafa, totalCents: 9000, payers: { [rafa]: 9000 }, shares: { [rafa]: 3000, [sara]: 3000, [davi]: 3000 } });
  await insertExpense(db(), { outingId, registeredBy: rafa, totalCents: 6000, payers: { [sara]: 6000 }, shares: { [rafa]: 2000, [sara]: 2000, [davi]: 2000 } });
});

const nets = async () => Object.fromEntries((await balances.getOutingBalances(rafa, outingId)).balances.map((balance) => [balance.personId, balance.netCents]));
const pair = async (viewer: string, otherId: string) => (await balances.getRelations(viewer)).find((relation) => relation.otherId === otherId)?.netCents ?? 0;

describe("transferir minha parte", () => {
  it("o pedido avisa a pessoa; ao aceitar, a dívida passa para ela, credor por credor", async () => {
    const id = await server.requestDebtTransfer(davi, outingId, eva, 5000);
    expect((await db().select().from(notifications)).map((row) => [row.personId, row.kind])).toEqual([[eva, "debt_transfer_requested"]]);
    expect(await server.listPendingDebtTransfers(eva, outingId)).toEqual([{ id, fromId: davi, fromName: "Davi", toId: eva, toName: "Eva", amountCents: 5000 }]);
    expect((await nets())[davi]).toBe(-5000);

    await server.answerDebtTransfer(eva, outingId, id, true);
    expect(await nets()).toMatchObject({ [rafa]: 4000, [sara]: 1000, [davi]: 0, [eva]: -5000 });
    expect(await pair(rafa, eva)).toBe(3000);
    expect(await pair(sara, eva)).toBe(2000);
    expect(await pair(rafa, davi)).toBe(0);
    expect((await db().select().from(notifications)).some((row) => row.personId === davi && row.kind === "debt_transfer_answered")).toBe(true);
  });

  it("transfere só uma parte, e recusa mais do que a pessoa deve", async () => {
    await expect(server.requestDebtTransfer(davi, outingId, eva, 5001)).rejects.toMatchObject({ code: "transfer_above_debt" });
    const id = await server.requestDebtTransfer(davi, outingId, eva, 2000);
    await server.answerDebtTransfer(eva, outingId, id, true);
    expect(await nets()).toMatchObject({ [davi]: -3000, [eva]: -2000 });
  });

  it("um pedido por vez; quem pediu cancela e quem foi chamado recusa", async () => {
    const first = await server.requestDebtTransfer(davi, outingId, eva, 1000);
    await expect(server.requestDebtTransfer(davi, outingId, sara, 1000)).rejects.toMatchObject({ code: "transfer_already_pending" });
    await expect(server.cancelDebtTransfer(eva, outingId, first)).rejects.toMatchObject({ code: "transfer_not_yours" });
    await server.cancelDebtTransfer(davi, outingId, first);
    const second = await server.requestDebtTransfer(davi, outingId, eva, 1000);
    await expect(server.answerDebtTransfer(davi, outingId, second, true)).rejects.toMatchObject({ code: "transfer_not_yours" });
    await server.answerDebtTransfer(eva, outingId, second, false);
    await expect(server.answerDebtTransfer(eva, outingId, second, true)).rejects.toMatchObject({ code: "transfer_not_pending" });
    expect((await db().select({ status: debtTransfers.status }).from(debtTransfers)).map((row) => row.status).sort()).toEqual(["cancelled", "declined"]);
    expect((await nets())[davi]).toBe(-5000);
  });

  it("se a dívida diminuiu depois do pedido, aceitar pede um pedido novo", async () => {
    const id = await server.requestDebtTransfer(davi, outingId, eva, 5000);
    await db().insert(payments).values({ outingId, fromId: davi, toId: rafa, amountCents: 3000, status: "confirmed", confirmedBy: "creditor", resolvedAt: new Date() });
    await expect(server.answerDebtTransfer(eva, outingId, id, true)).rejects.toMatchObject({ code: "transfer_debt_changed" });
  });

  it("não transfere para quem está fora do rolê nem sem dever", async () => {
    const [stranger] = await db().insert(people).values({ displayName: "Zé", phone: "+5511999990009" }).returning();
    await expect(server.requestDebtTransfer(davi, outingId, stranger.id, 1000)).rejects.toMatchObject({ code: "person_not_in_outing" });
    await expect(server.requestDebtTransfer(eva, outingId, davi, 1000)).rejects.toMatchObject({ code: "transfer_nothing_owed" });
  });
});
