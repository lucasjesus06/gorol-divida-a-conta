import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expenses, notifications, outingParticipants, payments, people } from "@/db/schema";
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
const lifecycle = await import("./outing-lifecycle");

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
let outingId: string;

beforeEach(async () => {
  state.db = await createTestDatabase();
  rafa = await account("Rafa", "+5511999990001");
  sara = await account("Sara", "+5511999990002");
  davi = await account("Davi", "+5511999990003");
  outingId = await outingsServer.createOuting({ personId: rafa, displayName: "Rafa" }, { name: "Churrasco", kind: "event" });
  await addAndJoin(rafa, outingId, { name: "Sara", phone: "11999990002" });
  await addAndJoin(rafa, outingId, { name: "Davi", phone: "11999990003" });
  await expensesServer.declarePayer(rafa, outingId, sara);
  await insertExpense(db(), { outingId, registeredBy: rafa, totalCents: 9000, payers: { [rafa]: 9000 }, shares: { [rafa]: 3000, [sara]: 3000, [davi]: 3000 } });
  await insertExpense(db(), { outingId, registeredBy: sara, totalCents: 1000, payers: { [sara]: 1000 }, shares: { [rafa]: 600, [davi]: 400 }, splitMethod: "exact" });
});

const nets = async () => Object.fromEntries((await balances.getOutingBalances(rafa, outingId)).balances.map((balance) => [balance.personId, balance.netCents]));

describe("sair dizendo que não participou", () => {
  it("a prévia diz quanto da pessoa vai para os outros", async () => {
    expect(await lifecycle.getNotRecognizedPreview(davi, outingId)).toEqual({ blocker: null, shareCents: 3400 });
  });

  it("cada despesa ganha uma versão sem a pessoa, os outros assumem na proporção, e todos são avisados", async () => {
    await lifecycle.leaveAsNotParticipant(davi, outingId);
    const active = await db().select().from(expenses).where(and(eq(expenses.outingId, outingId), eq(expenses.status, "active")));
    expect(active).toHaveLength(2);
    expect(active.every((expense) => expense.version === 2)).toBe(true);
    expect(await nets()).toEqual({ [rafa]: 4500 - 1000, [sara]: -4500 + 1000 });
    const [left] = await db().select({ leftAt: outingParticipants.leftAt }).from(outingParticipants).where(eq(outingParticipants.personId, davi));
    expect(left?.leftAt).not.toBeNull();
    expect((await db().select({ personId: notifications.personId }).from(notifications)).map((row) => row.personId).sort()).toEqual([rafa, sara].sort());
  });

  it("quem pagou alguma coisa participou, e o dono não sai assim", async () => {
    await db().insert(payments).values({ outingId, fromId: davi, toId: rafa, amountCents: 100, status: "declared" });
    await expect(lifecycle.leaveAsNotParticipant(davi, outingId)).rejects.toMatchObject({ code: "not_recognized_not_allowed" });
    expect((await lifecycle.getNotRecognizedPreview(davi, outingId)).blocker).toContain("pagamentos");
    await expect(lifecycle.leaveAsNotParticipant(rafa, outingId)).rejects.toMatchObject({ code: "not_recognized_not_allowed" });
  });

  it("o dono tira quem foi adicionado por engano: a parte vai para os outros e a pessoa é avisada", async () => {
    const preview = await lifecycle.getRemovalPreview(rafa, outingId, davi);
    expect(preview.mistake).toEqual({ blocker: null, shareCents: 3400 });
    await lifecycle.removeAsNotParticipant(rafa, outingId, davi);
    expect(await nets()).toEqual({ [rafa]: 3500, [sara]: -3500 });
    expect((await db().select({ personId: notifications.personId, kind: notifications.kind }).from(notifications)).map((row) => `${row.personId === davi ? "davi" : row.personId === sara ? "sara" : "rafa"}:${row.kind}`).sort()).toEqual(["davi:participant_removed", "sara:participant_left"]);
    await expect(lifecycle.removeAsNotParticipant(sara, outingId, rafa)).rejects.toMatchObject({ code: "only_admin_manages_outing" });
  });
});

