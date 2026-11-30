import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notifications, outingParticipants, people } from "@/db/schema";
import { approveAccount, createTestDatabase } from "@/test/database";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));

const outingsServer = await import("./outings");
const server = await import("./invites");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

let lucas: string;
let mari: string;
let outingId: string;

const row = async () => (await db().select().from(outingParticipants).where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, mari))))[0];
const kinds = async (personId: string) => (await db().select().from(notifications).where(eq(notifications.personId, personId))).map((notice) => notice.kind);

beforeEach(async () => {
  state.db = await createTestDatabase();
  const [owner] = await db().insert(people).values({ displayName: "Lucas", phone: "+5511999990000" }).returning();
  await approveAccount(db(), owner.id);
  lucas = owner.id;
  const [person] = await db().insert(people).values({ displayName: "Mariana Souza", phone: "+5511999990001", nickname: "Mari" }).returning();
  await approveAccount(db(), person.id);
  mari = person.id;
  outingId = await outingsServer.createOuting({ personId: lucas, displayName: "Lucas" }, { name: "Churrasco", kind: "event" });
  await outingsServer.addParticipant(lucas, outingId, { name: "Nome Aleatório", phone: "11999990001" });
});

describe("convites para quem tem conta", () => {
  it("quem é adicionado recebe um convite e não entra com o nome que o dono digitou", async () => {
    expect(await row()).toMatchObject({ confirmedAt: null, inviteStatus: "pending" });
    expect(await kinds(mari)).toEqual(["outing_invited"]);
    expect(await server.listMyInvites(mari)).toEqual([{ outingId, outingName: "Churrasco", inviterName: "Lucas" }]);
    expect((await outingsServer.getOuting(lucas, outingId)).participants.find((participant) => participant.personId === mari)?.invite).toBe("pending");
  });

  it("aceitar põe a pessoa no rolê com o apelido da conta e avisa o dono", async () => {
    await server.acceptInvite(mari, outingId);
    expect(await row()).toMatchObject({ inviteStatus: "accepted", displayName: "Mari" });
    expect((await row())?.confirmedAt).not.toBeNull();
    expect(await kinds(lucas)).toEqual(["invite_answered"]);
    expect(await server.listMyInvites(mari)).toEqual([]);
  });

  it("recusar deixa a pessoa de fora, marcada como recusou para o dono", async () => {
    await server.declineInvite(mari, outingId);
    expect(await row()).toMatchObject({ confirmedAt: null, inviteStatus: "declined" });
    expect((await outingsServer.getOuting(lucas, outingId)).participants.find((participant) => participant.personId === mari)?.invite).toBe("declined");
    await expect(server.declineInvite(mari, outingId)).rejects.toMatchObject({ code: "invite_cancelled" });
  });

  it("o dono cancela o convite: a vaga some e aceitar depois mostra que foi cancelado", async () => {
    const participantId = (await row())!.id;
    await expect(server.cancelInvite(mari, outingId, participantId)).rejects.toMatchObject({ code: "outing_not_found" });
    await server.cancelInvite(lucas, outingId, participantId);
    expect(await row()).toBeUndefined();
    await expect(server.acceptInvite(mari, outingId)).rejects.toMatchObject({ code: "invite_cancelled" });
  });

  it("se o nome da conta já existe no rolê, fica o nome que o dono digitou", async () => {
    await db().update(people).set({ nickname: "Lucas" }).where(eq(people.id, mari));
    await server.acceptInvite(mari, outingId);
    expect((await row())?.displayName).toBe("Nome Aleatório");
  });

  it("não cancela quem já entrou: para isso existe Remover", async () => {
    await server.acceptInvite(mari, outingId);
    await expect(server.cancelInvite(lucas, outingId, (await row())!.id)).rejects.toMatchObject({ code: "participant_already_in" });
  });
});
