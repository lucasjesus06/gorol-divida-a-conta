import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accessBans, accessRemovals, notifications, outingParticipants, outings, people, superAdmins } from "@/db/schema";
import { approveAccount, createTestDatabase, insertExpense } from "@/test/database";

const state = vi.hoisted(() => ({ strict: false, db: undefined as unknown, bans: [] as { id: string; ban: string }[], deleted: [] as string[], banError: false }));
vi.mock("@/db/client", async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  const scope = new AsyncLocalStorage<boolean>();
  return {
    // Like the real one: outside a service scope there is no person to read as, so a query there must fail.
    getDb: () => {
      if (state.strict && !scope.getStore()) throw new Error("Consulta ao banco sem usuário identificado na requisição");
      return state.db;
    },
    getServiceDb: () => state.db,
    asService: <T>(work: () => Promise<T>) => scope.run(true, work),
  };
});
vi.mock("./storage", () => ({ removeStored: async () => undefined }));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        updateUserById: async (id: string, attrs: { ban_duration: string }) => (state.banError ? { error: { message: "falha" } } : (state.bans.push({ id, ban: attrs.ban_duration }), { error: null })),
        getUserById: async () => ({ data: { user: { email: "maria@example.com" } } }),
        deleteUser: async (id: string) => (state.deleted.push(id), { error: null }),
      },
    },
  }),
}));

const outingsServer = await import("./outings");
const expensesServer = await import("./expenses");
const real = await import("./access-removal");
// The server functions run strictly: only the test setup may read the database without a service scope.
const server = Object.fromEntries(
  Object.entries(real).map(([name, fn]) => [
    name,
    async (...args: unknown[]) => {
      state.strict = true;
      try {
        return await (fn as (...a: unknown[]) => Promise<unknown>)(...args);
      } finally {
        state.strict = false;
      }
    },
  ]),
) as typeof real;

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

let admin: string;
let maria: string;
let mariaUser: string;
let outingId: string;

beforeEach(async () => {
  state.db = await createTestDatabase();
  state.bans.length = 0;
  state.deleted.length = 0;
  state.banError = false;
  const [owner] = await db().insert(people).values({ displayName: "Lucas", phone: "+5511999990000" }).returning();
  const adminUser = await approveAccount(db(), owner.id);
  await db().insert(superAdmins).values({ userId: adminUser });
  admin = owner.id;
  outingId = await outingsServer.createOuting({ personId: admin, displayName: "Lucas" }, { name: "Churrasco", kind: "event" });
  const [row] = await db().insert(people).values({ displayName: "Maria", phone: "+5511999990001" }).returning();
  mariaUser = await approveAccount(db(), row.id);
  maria = row.id;
  await outingsServer.addParticipant(admin, outingId, { name: "Maria", phone: "11999990001" });
});

const actions = async () => (await db().select().from(accessRemovals)).map((row) => row.action);

const stale = async (personId: string) => (await db().select().from(people).where(eq(people.id, personId)))[0]?.sessionsValidAfter;

describe("derrubar acesso", () => {
  it("só marca que as sessões antigas não valem mais e registra; a pessoa continua com acesso", async () => {
    await server.dropAccess(admin, maria);
    expect(await stale(maria)).toBeInstanceOf(Date);
    expect((await db().select().from(people).where(eq(people.id, maria)))[0]).toMatchObject({ accessRevokedAt: null });
    expect(state.bans).toEqual([]);
    expect(await actions()).toEqual(["drop"]);
  });

  it("não vale para quem está banido", async () => {
    await server.banAccess(admin, maria, "BANIR");
    await expect(server.dropAccess(admin, maria)).rejects.toMatchObject({ code: "already_banned" });
  });
});

describe("banir", () => {
  it("bloqueia o acesso e o login, bane e-mail e telefone e mantém os dados", async () => {
    await server.banAccess(admin, maria, "BANIR");
    const [row] = await db().select().from(people).where(eq(people.id, maria));
    expect(row).toMatchObject({ displayName: "Maria", accessRevokedBy: admin, anonymizedAt: null });
    expect(row?.accessRevokedAt).toBeInstanceOf(Date);
    expect(state.bans).toEqual([{ id: mariaUser, ban: "876000h" }]);
    const bans = await db().select().from(accessBans);
    expect(bans.map((ban) => [ban.kind, ban.value]).sort()).toEqual([["email", "maria@example.com"], ["phone", "+5511999990001"]]);
    expect(await actions()).toEqual(["ban"]);
  });

  it("exige a palavra BANIR", async () => {
    await expect(server.banAccess(admin, maria, "sim")).rejects.toMatchObject({ code: "removal_not_confirmed" });
    expect(await actions()).toEqual([]);
  });

  it("se o bloqueio do login falhar, o app já barra a pessoa e repetir só tenta o login de novo", async () => {
    state.banError = true;
    await expect(server.banAccess(admin, maria, "BANIR")).rejects.toMatchObject({ code: "login_not_changed" });
    expect((await db().select().from(people).where(eq(people.id, maria)))[0]?.accessRevokedAt).toBeInstanceOf(Date);
    state.banError = false;
    await server.banAccess(admin, maria, "BANIR");
    expect(state.bans).toEqual([{ id: mariaUser, ban: "876000h" }]);
    expect(await actions()).toEqual(["ban"]);
  });

  it("remover o banimento libera os contatos, devolve o acesso e registra", async () => {
    await server.banAccess(admin, maria, "BANIR");
    await server.liftBan(admin, maria);
    expect((await db().select().from(people).where(eq(people.id, maria)))[0]).toMatchObject({ accessRevokedAt: null, accessRevokedBy: null });
    expect(state.bans.at(-1)).toEqual({ id: mariaUser, ban: "none" });
    expect((await db().select().from(accessBans)).every((ban) => ban.liftedAt !== null)).toBe(true);
    expect(await actions()).toEqual(["ban", "unban"]);
    await expect(server.liftBan(admin, maria)).rejects.toMatchObject({ code: "not_banned" });
  });
});

describe("limpar dados", () => {
  it("anonimiza, apaga o login, registra e não bane", async () => {
    await server.eraseData(admin, maria, "LIMPAR");
    const [row] = await db().select().from(people).where(eq(people.id, maria));
    expect(row).toMatchObject({ displayName: "Pessoa removida" });
    expect(row?.anonymizedAt).toBeInstanceOf(Date);
    expect(state.deleted).toEqual([mariaUser]);
    expect(await db().select().from(accessBans)).toEqual([]);
    expect(await actions()).toEqual(["erase"]);
  });

  it("o rolê aberto do dono passa para o membro mais antigo com conta, e o rolê encerrado fica sem dono", async () => {
    const [owner] = await db().insert(people).values({ displayName: "Caio", phone: "+5511999990002" }).returning();
    await approveAccount(db(), owner.id);
    const open = await outingsServer.createOuting({ personId: owner.id, displayName: "Caio" }, { name: "Praia", kind: "event" });
    await outingsServer.addParticipant(owner.id, open, { name: "Maria", phone: "11999990001" });
    const closed = await outingsServer.createOuting({ personId: owner.id, displayName: "Caio" }, { name: "Sítio", kind: "event" });
    await db().update(outings).set({ status: "closed", closedAt: new Date() }).where(eq(outings.id, closed));

    expect((await server.previewRemoval(admin, owner.id)).handovers).toEqual(["Praia passa para Maria"]);
    await server.eraseData(admin, owner.id, "LIMPAR");

    const rows = await db().select().from(outingParticipants);
    const role = (outingId: string, personId: string) => rows.find((row) => row.outingId === outingId && row.personId === personId)?.role;
    expect(role(open, maria)).toBe("admin");
    expect(role(open, owner.id)).toBe("member");
    expect(rows.filter((row) => row.outingId === closed && row.role === "admin")).toEqual([]);
    expect(rows.find((row) => row.outingId === open && row.personId === owner.id)?.leftAt).toBeInstanceOf(Date);
    expect(await actions()).toEqual(["erase"]);
  });

  it("quem registrou mais despesas no rolê assume antes do membro mais antigo, e é avisado", async () => {
    const [owner] = await db().insert(people).values({ displayName: "Caio", phone: "+5511999990002" }).returning();
    await approveAccount(db(), owner.id);
    const praia = await outingsServer.createOuting({ personId: owner.id, displayName: "Caio" }, { name: "Praia", kind: "event" });
    await outingsServer.addParticipant(owner.id, praia, { name: "Maria", phone: "11999990001" });
    const [joana] = await db().insert(people).values({ displayName: "Joana", phone: "+5511999990005" }).returning();
    await approveAccount(db(), joana.id);
    await outingsServer.addParticipant(owner.id, praia, { name: "Joana", phone: "11999990005" });
    await expensesServer.declarePayer(owner.id, praia, joana.id);
    await insertExpense(db(), { outingId: praia, registeredBy: joana.id, totalCents: 1000, payers: { [joana.id]: 1000 }, shares: { [owner.id]: 500, [joana.id]: 500 } });

    expect((await server.previewRemoval(admin, owner.id)).handovers).toEqual(["Praia passa para Joana"]);
    await server.eraseData(admin, owner.id, "LIMPAR");
    const role = async (personId: string) => (await db().select().from(outingParticipants).where(and(eq(outingParticipants.outingId, praia), eq(outingParticipants.personId, personId))))[0]?.role;
    expect(await role(joana.id)).toBe("admin");
    expect(await role(maria)).toBe("member");
    expect((await db().select().from(notifications).where(eq(notifications.personId, joana.id))).map((notice) => notice.kind)).toEqual(["ownership_received"]);
  });

  it("o rolê aberto em que não há outra pessoa com conta para assumir é encerrado, e a limpeza segue", async () => {
    const [owner] = await db().insert(people).values({ displayName: "Caio", phone: "+5511999990002" }).returning();
    await approveAccount(db(), owner.id);
    const alone = await outingsServer.createOuting({ personId: owner.id, displayName: "Caio" }, { name: "Praia", kind: "event" });
    expect((await server.previewRemoval(admin, owner.id)).closures).toEqual(["Praia"]);
    await server.eraseData(admin, owner.id, "LIMPAR");
    expect((await db().select().from(outings).where(eq(outings.id, alone)))[0]).toMatchObject({ status: "closed", closedBy: owner.id });
    expect(await actions()).toEqual(["erase"]);
  });

  it("o banimento continua depois de limpar os dados", async () => {
    await server.banAccess(admin, maria, "BANIR");
    await server.eraseData(admin, maria, "LIMPAR");
    expect((await db().select().from(accessBans)).some((ban) => ban.liftedAt === null)).toBe(true);
  });
});

describe("quem pode", () => {
  it("só super administrador, nunca a si mesmo nem outro super administrador", async () => {
    await expect(server.dropAccess(maria, admin)).rejects.toMatchObject({ code: "not_super_admin" });
    await expect(server.dropAccess(admin, admin)).rejects.toMatchObject({ code: "cannot_remove_self" });
    await db().insert(superAdmins).values({ userId: mariaUser });
    await expect(server.banAccess(admin, maria, "BANIR")).rejects.toMatchObject({ code: "cannot_remove_super_admin" });
    expect(await actions()).toEqual([]);
  });

  it("a prévia diz o que fica em aberto e para quem vão os rolês que a pessoa administra", async () => {
    const preview = await server.previewRemoval(admin, admin);
    expect(preview.handovers).toEqual(["Churrasco passa para Maria"]);
    expect(preview.closures).toEqual([]);
    expect((await server.previewRemoval(admin, maria)).openItems).toEqual([]);
  });
});
