import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notifications, outingParticipants, outings, people } from "@/db/schema";
import { approveAccount, createTestDatabase } from "@/test/database";
import { addAndJoin } from "@/test/join-outing";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));

const outingsServer = await import("./outings");
const server = await import("./ownership");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

let lucas: string;
let maria: string;
let caio: string;
let guest: string;
let outingId: string;

async function member(name: string, phone: string, account = true) {
  const [row] = await db().insert(people).values({ displayName: name, phone: `+55${phone}` }).returning({ id: people.id });
  if (account) await approveAccount(db(), row.id);
  await addAndJoin(lucas, outingId, { name, phone });
  return row.id;
}

const roleOf = async (personId: string) => (await db().select().from(outingParticipants).where(eq(outingParticipants.personId, personId)))[0]?.role;
const kinds = async (personId: string) => (await db().select().from(notifications).where(eq(notifications.personId, personId))).map((row) => row.kind);

beforeEach(async () => {
  state.db = await createTestDatabase();
  const [owner] = await db().insert(people).values({ displayName: "Lucas", phone: "+5511999990000" }).returning();
  await approveAccount(db(), owner.id);
  lucas = owner.id;
  outingId = await outingsServer.createOuting({ personId: lucas, displayName: "Lucas" }, { name: "Churrasco", kind: "event" });
  maria = await member("Maria", "11999990001");
  caio = await member("Caio", "11999990002");
  guest = await member("Visitante", "11999990003", false);
});

describe("delegar o rolê", () => {
  it("o dono vê quem pode receber: só quem tem conta, e os outros não veem candidatos", async () => {
    expect((await server.getOwnershipState(lucas, outingId)).candidates.sort()).toEqual([maria, caio].sort());
    expect((await server.getOwnershipState(maria, outingId)).candidates).toEqual([]);
  });

  it("a oferta fica pendente e avisa a pessoa; aceitar troca os papéis e avisa o dono e os outros", async () => {
    await server.offerOwnership(lucas, outingId, maria);
    const state = await server.getOwnershipState(maria, outingId);
    expect(state.pending).toMatchObject({ fromId: lucas, toId: maria, fromName: "Lucas" });
    expect(await kinds(maria)).toEqual(["ownership_offered"]);
    expect(await roleOf(maria)).toBe("member");

    await server.answerOwnership(maria, outingId, state.pending!.id, true);
    expect(await roleOf(maria)).toBe("admin");
    expect(await roleOf(lucas)).toBe("member");
    expect(await kinds(lucas)).toEqual(["ownership_answered"]);
    expect(await kinds(caio)).toEqual(["ownership_changed"]);
    expect((await server.getOwnershipState(maria, outingId)).pending).toBeNull();
  });

  it("recusar mantém o dono, avisa e libera outra oferta", async () => {
    await server.offerOwnership(lucas, outingId, maria);
    const id = (await server.getOwnershipState(lucas, outingId)).pending!.id;
    await server.answerOwnership(maria, outingId, id, false);
    expect(await roleOf(lucas)).toBe("admin");
    expect(await roleOf(maria)).toBe("member");
    await server.offerOwnership(lucas, outingId, caio);
    expect((await server.getOwnershipState(lucas, outingId)).pending?.toId).toBe(caio);
  });

  it("o dono cancela a oferta, e a pessoa não consegue mais aceitá-la", async () => {
    await server.offerOwnership(lucas, outingId, maria);
    const id = (await server.getOwnershipState(lucas, outingId)).pending!.id;
    await server.cancelOwnershipOffer(lucas, outingId, id);
    await expect(server.answerOwnership(maria, outingId, id, true)).rejects.toMatchObject({ code: "offer_not_found" });
    expect(await roleOf(lucas)).toBe("admin");
  });

  it("só uma oferta por vez, só o dono oferece, só a pessoa escolhida responde e só quem tem conta recebe", async () => {
    await expect(server.offerOwnership(maria, outingId, caio)).rejects.toMatchObject({ code: "not_owner" });
    await expect(server.offerOwnership(lucas, outingId, guest)).rejects.toMatchObject({ code: "person_not_in_outing" });
    await db().update(outingParticipants).set({ confirmedAt: new Date() }).where(eq(outingParticipants.personId, guest));
    await expect(server.offerOwnership(lucas, outingId, guest)).rejects.toMatchObject({ code: "target_without_account" });
    await expect(server.offerOwnership(lucas, outingId, lucas)).rejects.toMatchObject({ code: "cannot_offer_to_self" });
    await server.offerOwnership(lucas, outingId, maria);
    await expect(server.offerOwnership(lucas, outingId, caio)).rejects.toMatchObject({ code: "offer_already_pending" });
    const id = (await server.getOwnershipState(lucas, outingId)).pending!.id;
    await expect(server.answerOwnership(caio, outingId, id, true)).rejects.toMatchObject({ code: "offer_not_found" });
  });

  it("rolê encerrado não passa de dono, e oferta antiga não vale se a pessoa saiu", async () => {
    await server.offerOwnership(lucas, outingId, maria);
    const id = (await server.getOwnershipState(lucas, outingId)).pending!.id;
    await db().update(outingParticipants).set({ leftAt: new Date(), leftBy: lucas }).where(eq(outingParticipants.personId, caio));
    await db().update(outings).set({ status: "closed", closedAt: new Date() }).where(eq(outings.id, outingId));
    await expect(server.answerOwnership(maria, outingId, id, true)).rejects.toMatchObject({ code: "outing_closed" });
  });
});
