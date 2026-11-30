import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accessRequests, files, notifications, outingParticipants, outingPayers, payments, people, pixKeys, pushSubscriptions, sharedFunds, superAdmins } from "@/db/schema";
import { approveAccount, createTestDatabase, insertExpense } from "@/test/database";
import { addAndJoin } from "@/test/join-outing";

const state = vi.hoisted(() => ({ db: undefined as unknown, removed: [] as string[], deleted: [] as string[], authError: null as string | null }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));
vi.mock("./storage", () => ({
  removeStored: async (paths: string[]) => void state.removed.push(...paths),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    auth: { admin: { deleteUser: async (id: string) => (state.authError ? { error: { message: state.authError } } : (state.deleted.push(id), { error: null })) } },
  }),
}));

const outingsServer = await import("./outings");
const paymentsServer = await import("./payments");
const billsServer = await import("./bills");
const fundsServer = await import("./shared-funds");
const balances = await import("./balances");
const server = await import("./account");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

let lucas: string;
let maria: string;
let caio: string;
let outingId: string;
let mariaUser: string;

async function member(name: string, phone: string) {
  const [row] = await db().insert(people).values({ displayName: name, phone: `+55${phone}` }).returning({ id: people.id });
  const userId = await approveAccount(db(), row.id);
  await addAndJoin(lucas, outingId, { name, phone });
  return { id: row.id, userId };
}

/** Maria owes Lucas 3000 for a shared expense; the debt is paid and confirmed unless `settled` is false. */
async function churrasco(settled = true) {
  await db().insert(outingPayers).values({ outingId, personId: lucas, declaredBy: lucas }).onConflictDoNothing();
  await insertExpense(db(), { outingId, registeredBy: lucas, totalCents: 6000, description: "Carne", payers: { [lucas]: 6000 }, shares: { [lucas]: 3000, [maria]: 3000 } });
  const id = await paymentsServer.declarePayment(maria, outingId, { toId: lucas, amountCents: 3000 });
  if (settled) await paymentsServer.confirmPayment(lucas, outingId, id);
  return id;
}

beforeEach(async () => {
  state.db = await createTestDatabase();
  state.removed.length = 0;
  state.deleted.length = 0;
  state.authError = null;
  const [owner] = await db().insert(people).values({ displayName: "Lucas", phone: "+5511999990000" }).returning();
  await approveAccount(db(), owner.id);
  lucas = owner.id;
  outingId = await outingsServer.createOuting({ personId: lucas, displayName: "Lucas" }, { name: "Churrasco", kind: "event" });
  const m = await member("Maria", "11999990001");
  maria = m.id;
  mariaUser = m.userId;
  caio = (await member("Caio", "11999990002")).id;
});

describe("o que impede a exclusão", () => {
  it("sem nada em aberto nada impede", async () => {
    expect(await server.getDeletionBlockers(maria)).toEqual([]);
  });

  it("dívida em aberto, pagamento esperando e rolê ativo de que é dona", async () => {
    await churrasco(false);
    const forMaria = (await server.getDeletionBlockers(maria)).map((blocker) => blocker.code);
    expect(forMaria).toEqual(["pending_payments"]);
    const forLucas = (await server.getDeletionBlockers(lucas)).map((blocker) => blocker.code);
    expect(forLucas).toEqual(["owns_outing", "pending_payments"]);

    // Once the payment is confirmed the debt is settled; without it declared, the debt itself is what blocks.
    await db().update(payments).set({ status: "rejected", resolvedAt: new Date() });
    expect((await server.getDeletionBlockers(maria)).map((blocker) => blocker.code)).toEqual(["open_balance"]);
  });

  it("item marcado numa conta por consumo aberta e super administrador", async () => {
    const billId = await billsServer.openBill(lucas, outingId, { description: "Bar", occurredAt: new Date(), mode: "detailed", items: [{ description: "Pizza", totalCents: 4000, quantity: "1" }] });
    const [item] = (await billsServer.getBill(lucas, outingId, billId)).items;
    await billsServer.claimItem(maria, outingId, billId, item?.id ?? "", { quantity: "1", sharedWith: [] });
    expect((await server.getDeletionBlockers(maria)).map((blocker) => blocker.code)).toContain("open_bill");
    await db().insert(superAdmins).values({ userId: mariaUser });
    expect((await server.getDeletionBlockers(maria)).map((blocker) => blocker.code)).toContain("super_admin");
  });
});

describe("excluir a conta", () => {
  it("exige a palavra EXCLUIR e recusa quando há algo em aberto, sem mudar nada", async () => {
    await expect(server.deleteAccount(maria, "sim")).rejects.toMatchObject({ code: "deletion_not_confirmed" });
    await churrasco(false);
    await expect(server.deleteAccount(maria, "EXCLUIR")).rejects.toMatchObject({ code: "account_deletion_blocked" });
    expect((await db().select().from(people).where(eq(people.id, maria)))[0]).toMatchObject({ displayName: "Maria", anonymizedAt: null });
    expect(state.deleted).toEqual([]);
  });

  it("apaga o que identifica, mantém o histórico sem nome e encerra o acesso", async () => {
    await churrasco();
    await db().update(people).set({ nickname: "Mari" }).where(eq(people.id, maria));
    await db().insert(pixKeys).values([{ personId: maria, type: "email", value: "maria@exemplo.com", isDefault: true }, { personId: maria, type: "phone", value: "11988887777" }]);
    await db().insert(pushSubscriptions).values({ personId: maria, endpoint: "https://push.example/1", p256dh: "k", auth: "a" });
    await db().insert(notifications).values({ personId: maria, kind: "payment_declared", title: "t", body: "b", url: "/x" });
    await db().insert(files).values({ kind: "profile_photo", ownerId: maria, path: "fotos/maria", mimeType: "image/jpeg", sizeBytes: 10, originalName: "eu.jpg", status: "ready" });
    await db().insert(accessRequests).values({ name: "Maria", email: "maria@exemplo.com", phone: "+5511999990001", personId: maria });

    await server.deleteAccount(maria, "EXCLUIR");

    const [row] = await db().select().from(people).where(eq(people.id, maria));
    expect(row).toMatchObject({ displayName: "Pessoa removida", nickname: null, accountApprovedAt: null });
    expect(await db().$count(pixKeys)).toBe(0);
    expect(row?.anonymizedAt).toBeInstanceOf(Date);
    expect(row?.phone).toMatch(/^\+9\d{13}$/);
    const [membership] = await db().select().from(outingParticipants).where(eq(outingParticipants.personId, maria));
    expect(membership).toMatchObject({ displayName: "Pessoa removida", leftBy: maria });
    expect(membership?.leftAt).toBeInstanceOf(Date);
    expect(await db().$count(pushSubscriptions)).toBe(0);
    expect(await db().$count(notifications, eq(notifications.personId, maria))).toBe(0);
    expect(await db().$count(files, eq(files.kind, "profile_photo"))).toBe(0);
    expect(state.removed).toEqual(["fotos/maria"]);
    expect(state.deleted).toEqual([mariaUser]);
    const [request] = await db().select().from(accessRequests);
    expect(request).toMatchObject({ name: "Pessoa removida" });
    expect(request?.email).toContain("@removido.invalid");

    // The history is whole: the expense, the payment and the balances still add up, with the name replaced.
    expect(await db().$count(payments)).toBe(1);
    const view = await balances.getOutingBalances(lucas, outingId);
    expect(view.balances.map((balance) => balance.name).sort()).toEqual(["Lucas", "Pessoa removida"]);
    expect(view.balances.reduce((sum, balance) => sum + balance.netCents, 0)).toBe(0);
  });

  it("quem sai depois também vira \"Pessoa removida\", numerada para não repetir no rolê", async () => {
    await server.deleteAccount(maria, "EXCLUIR");
    await server.deleteAccount(caio, "EXCLUIR");
    const names = (await db().select().from(outingParticipants).where(eq(outingParticipants.outingId, outingId))).map((row) => row.displayName).sort();
    expect(names).toEqual(["Lucas", "Pessoa removida", "Pessoa removida (2)"]);
  });

  it("encerra a declaração de despesas compartilhadas, ativa ou pendente", async () => {
    await fundsServer.acceptFund(maria, await fundsServer.requestFund(lucas, maria));
    await server.deleteAccount(maria, "EXCLUIR");
    expect((await db().select().from(sharedFunds))[0]).toMatchObject({ status: "ended", endedBy: maria });
    const pending = await fundsServer.requestFund(lucas, caio);
    await server.deleteAccount(caio, "EXCLUIR");
    expect((await db().select().from(sharedFunds).where(eq(sharedFunds.id, pending)))[0]?.status).toBe("declined");
  });

  it("se o acesso não puder ser encerrado, os dados já foram apagados e dá para repetir", async () => {
    state.authError = "indisponível";
    await expect(server.deleteAccount(maria, "EXCLUIR")).rejects.toMatchObject({ code: "login_not_deleted" });
    expect((await db().select().from(people).where(eq(people.id, maria)))[0]?.displayName).toBe("Pessoa removida");
    expect(state.deleted).toEqual([]);

    state.authError = null;
    await server.finishDeletion(maria);
    expect(state.deleted).toEqual([mariaUser]);
    await expect(server.deleteAccount(maria, "")).resolves.toBeUndefined();
  });
});

describe("baixar meus dados", () => {
  it("traz o que é da pessoa e não traz dado de outras", async () => {
    await churrasco();
    await db().insert(notifications).values({ personId: maria, kind: "payment_declared", title: "Aviso", body: "Corpo", url: "/x" });
    await db().insert(pixKeys).values({ personId: maria, type: "email", value: "maria@exemplo.com", isDefault: true });

    const data = await server.exportPersonalData(maria);
    expect(data.person).toMatchObject({ id: maria, name: "Maria", phone: "+5511999990001" });
    expect(data.pixKeys).toEqual([{ type: "email", key: "maria@exemplo.com", inUse: true }]);
    expect(data.outings).toEqual([expect.objectContaining({ outing: "Churrasco", role: "member", nameInOuting: "Maria" })]);
    expect(data.expenses).toEqual([expect.objectContaining({ description: "Carne", totalCents: 6000, paidCents: 0, shareCents: 3000 })]);
    expect(data.payments).toEqual([expect.objectContaining({ direction: "sent", amountCents: 3000, status: "confirmed" })]);
    expect(data.notifications).toEqual([expect.objectContaining({ title: "Aviso" })]);
    const text = JSON.stringify(data);
    expect(text).not.toContain("+5511999990000");
    expect(text).not.toContain("+5511999990002");
  });
});
