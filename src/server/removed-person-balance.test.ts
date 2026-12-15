import { beforeEach, describe, expect, it, vi } from "vitest";
import { people, superAdmins } from "@/db/schema";
import { approveAccount, createTestDatabase, insertExpense } from "@/test/database";
import { addAndJoin } from "@/test/join-outing";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));
vi.mock("./storage", () => ({ removeStored: async () => undefined }));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({ auth: { admin: { updateUserById: async () => ({ error: null }), deleteUser: async () => ({ error: null }), getUserById: async () => ({ data: { user: null } }) } } }),
}));

const outingsServer = await import("./outings");
const expensesServer = await import("./expenses");
const removal = await import("./access-removal");
const balances = await import("./balances");
const lifecycle = await import("./outing-lifecycle");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

async function account(name: string, phone: string) {
  const [row] = await db().insert(people).values({ displayName: name, phone }).returning();
  const userId = await approveAccount(db(), row.id);
  return { id: row.id, userId };
}

let admin: string;
let rafa: string;
let sara: string;
let davi: string;
let outingId: string;

beforeEach(async () => {
  state.db = await createTestDatabase();
  const root = await account("Admin", "+5511999990000");
  await db().insert(superAdmins).values({ userId: root.userId });
  admin = root.id;
  rafa = (await account("Rafa", "+5511999990001")).id;
  sara = (await account("Sara", "+5511999990002")).id;
  davi = (await account("Davi", "+5511999990003")).id;
  outingId = await outingsServer.createOuting({ personId: rafa, displayName: "Rafa" }, { name: "Churrasco", kind: "event" });
  await addAndJoin(rafa, outingId, { name: "Sara", phone: "11999990002" });
  await addAndJoin(rafa, outingId, { name: "Davi", phone: "11999990003" });
  await expensesServer.declarePayer(rafa, outingId, sara);
  // Rafa (dono) pagou 90 por igual; Sara pagou 60 por igual. Rafa recebe 40, Sara recebe 10, Davi deve 50.
  await insertExpense(db(), { outingId, registeredBy: rafa, totalCents: 9000, payers: { [rafa]: 9000 }, shares: { [rafa]: 3000, [sara]: 3000, [davi]: 3000 } });
  await insertExpense(db(), { outingId, registeredBy: rafa, totalCents: 6000, payers: { [sara]: 6000 }, shares: { [rafa]: 2000, [sara]: 2000, [davi]: 2000 } });
});

const nets = async (viewer: string) => Object.fromEntries((await balances.getOutingBalances(viewer, outingId)).balances.map((balance) => [balance.personId, balance.netCents]));

const pairWith = async (viewer: string, otherId: string) => (await balances.getRelations(viewer)).find((relation) => relation.otherId === otherId);

describe("saldo depois de limpar os dados de quem tinha a receber", () => {
  it("os saldos do rolê não mudam: quem recebia continua recebendo", async () => {
    const before = await nets(sara);
    expect(before).toEqual({ [rafa]: 4000, [sara]: 1000, [davi]: -5000 });
    await removal.eraseData(admin, rafa, "LIMPAR");
    expect(await nets(sara)).toEqual(before);
  });

  it("a dívida direta entre duas pessoas já era diferente da rota do rolê, e a remoção não a muda", async () => {
    // Sara recebe 10 no rolê (rota inteligente), mas deve 10 ao Rafa na conta direta entre os dois: são dois modelos.
    expect((await pairWith(sara, rafa))?.byOuting.map((item) => item.netCents)).toEqual([-1000]);
    await removal.eraseData(admin, rafa, "LIMPAR");
    expect((await pairWith(sara, rafa))?.byOuting.map((item) => item.netCents)).toEqual([-1000]);
  });
});

describe("Pessoa removida na divisão, no Resumo e no encerramento", () => {
  it("as transferências com ela saem da rota e ficam à parte; as outras continuam", async () => {
    await removal.eraseData(admin, rafa, "LIMPAR");
    const view = await balances.getOutingBalances(sara, outingId);
    expect(view.smart.some((transfer) => transfer.toId === rafa || transfer.fromId === rafa)).toBe(false);
    expect(view.unpayable.smart).toEqual([expect.objectContaining({ fromId: davi, toId: rafa, amountCents: 4000, to: "Pessoa removida" })]);
    expect(view.smart).toEqual([expect.objectContaining({ fromId: davi, toId: sara, amountCents: 1000 })]);
  });

  it("no Resumo ela aparece marcada e fica fora dos totais", async () => {
    await removal.eraseData(admin, rafa, "LIMPAR");
    const relations = await balances.getRelations(sara);
    expect(relations.find((relation) => relation.otherId === rafa)?.removed).toBe(true);
    expect(balances.relationTotals(relations)).toEqual({ owe: 0, receive: 2000 });
    // What was left out is not lost from view: the Resumo says how much is open with removed people.
    expect(balances.removedTotals(relations)).toEqual({ owe: 1000, receive: 0 });
  });

  it("o encerramento só espera o que dá para acertar pelo app", async () => {
    await removal.eraseData(admin, rafa, "LIMPAR");
    const blockers = await lifecycle.getCloseBlockers(sara, outingId);
    const open = blockers.find((blocker) => blocker.code === "open_balance");
    expect(open?.message).not.toContain("Pessoa removida");
    expect(open?.message).toContain("Davi");
  });
});

