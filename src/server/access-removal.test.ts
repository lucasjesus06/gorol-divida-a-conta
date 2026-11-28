import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accessRemovals, people, superAdmins } from "@/db/schema";
import { approveAccount, createTestDatabase } from "@/test/database";

const state = vi.hoisted(() => ({ db: undefined as unknown, bans: [] as { id: string; ban: string }[], deleted: [] as string[], banError: false }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));
vi.mock("./storage", () => ({ removeStored: async () => undefined }));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        updateUserById: async (id: string, attrs: { ban_duration: string }) => (state.banError ? { error: { message: "falha" } } : (state.bans.push({ id, ban: attrs.ban_duration }), { error: null })),
        deleteUser: async (id: string) => (state.deleted.push(id), { error: null }),
      },
    },
  }),
}));

const outingsServer = await import("./outings");
const server = await import("./access-removal");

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

describe("remover o acesso mantendo os dados", () => {
  it("marca a conta, bloqueia o login, mantém o nome e registra quem fez", async () => {
    await server.removeAccess(admin, maria, { mode: "keep", confirmation: "REMOVER" });
    const [row] = await db().select().from(people).where(eq(people.id, maria));
    expect(row).toMatchObject({ displayName: "Maria", accessRevokedBy: admin, anonymizedAt: null });
    expect(row?.accessRevokedAt).toBeInstanceOf(Date);
    expect(state.bans).toEqual([{ id: mariaUser, ban: "876000h" }]);
    expect(await actions()).toEqual(["keep"]);
  });

  it("restaurar devolve o acesso, tira o bloqueio e registra", async () => {
    await server.removeAccess(admin, maria, { mode: "keep", confirmation: "REMOVER" });
    await server.restoreAccess(admin, maria);
    expect((await db().select().from(people).where(eq(people.id, maria)))[0]).toMatchObject({ accessRevokedAt: null, accessRevokedBy: null });
    expect(state.bans.at(-1)).toEqual({ id: mariaUser, ban: "none" });
    expect(await actions()).toEqual(["keep", "restore"]);
    await expect(server.restoreAccess(admin, maria)).rejects.toMatchObject({ code: "not_revoked" });
  });

  it("se o bloqueio do login falhar, o app já barra a pessoa e repetir só tenta o login de novo", async () => {
    state.banError = true;
    await expect(server.removeAccess(admin, maria, { mode: "keep", confirmation: "REMOVER" })).rejects.toMatchObject({ code: "login_not_changed" });
    expect((await db().select().from(people).where(eq(people.id, maria)))[0]?.accessRevokedAt).toBeInstanceOf(Date);
    state.banError = false;
    await server.removeAccess(admin, maria, { mode: "keep", confirmation: "REMOVER" });
    expect(state.bans).toEqual([{ id: mariaUser, ban: "876000h" }]);
    expect(await actions()).toEqual(["keep"]);
  });
});

describe("remover o acesso e apagar os dados", () => {
  it("anonimiza, apaga o login e registra", async () => {
    await server.removeAccess(admin, maria, { mode: "erase", confirmation: "REMOVER" });
    const [row] = await db().select().from(people).where(eq(people.id, maria));
    expect(row).toMatchObject({ displayName: "Pessoa removida" });
    expect(row?.anonymizedAt).toBeInstanceOf(Date);
    expect(state.deleted).toEqual([mariaUser]);
    expect(await actions()).toEqual(["erase"]);
    await expect(server.restoreAccess(admin, maria)).rejects.toMatchObject({ code: "already_erased" });
  });

  it("não apaga quem é dono de rolê aberto", async () => {
    const [owner] = await db().insert(people).values({ displayName: "Caio", phone: "+5511999990002" }).returning();
    await approveAccount(db(), owner.id);
    await outingsServer.createOuting({ personId: owner.id, displayName: "Caio" }, { name: "Praia", kind: "event" });
    await expect(server.removeAccess(admin, owner.id, { mode: "erase", confirmation: "REMOVER" })).rejects.toMatchObject({ code: "owns_outing" });
    expect(await actions()).toEqual([]);
  });
});

describe("quem pode", () => {
  it("só super administrador, nunca a si mesmo nem outro super administrador", async () => {
    await expect(server.removeAccess(maria, admin, { mode: "keep", confirmation: "REMOVER" })).rejects.toMatchObject({ code: "not_super_admin" });
    await expect(server.removeAccess(admin, admin, { mode: "keep", confirmation: "REMOVER" })).rejects.toMatchObject({ code: "cannot_remove_self" });
    await db().insert(superAdmins).values({ userId: mariaUser });
    await expect(server.removeAccess(admin, maria, { mode: "keep", confirmation: "REMOVER" })).rejects.toMatchObject({ code: "cannot_remove_super_admin" });
    expect(await actions()).toEqual([]);
  });

  it("a prévia diz o que fica em aberto e quais rolês a pessoa administra", async () => {
    const preview = await server.previewRemoval(admin, admin);
    expect(preview.ownedActiveOutings).toEqual(["Churrasco"]);
    expect((await server.previewRemoval(admin, maria)).openItems).toEqual([]);
  });
});
