import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notifications, outingJoinAttempts, outingJoinLinks, outingJoinRequests, outingParticipants, people } from "@/db/schema";
import { MAX_FAILED_ATTEMPTS_PER_PARTICIPANT } from "@/domain/join";
import { approveAccount, createTestDatabase } from "@/test/database";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));

const outings = await import("./outings");
const join = await import("./join");
const invites = await import("./invites");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

let lucas: { personId: string; displayName: string };
let outingId: string;
let biaParticipant: string;

async function guest(email = `${crypto.randomUUID()}@convidado.local`) {
  const id = crypto.randomUUID();
  await db().execute(sql`insert into auth.users (id, email) values (${id}, ${email})`);
  return id;
}

async function participantByName(displayName: string) {
  const [row] = await db().select({ id: outingParticipants.id }).from(outingParticipants).where(eq(outingParticipants.displayName, displayName));
  return row.id;
}

beforeEach(async () => {
  state.db = await createTestDatabase();
  const [owner] = await db().insert(people).values({ displayName: "Lucas", phone: "+5511999990000" }).returning();
  await approveAccount(db(), owner.id);
  lucas = { personId: owner.id, displayName: "Lucas" };
  outingId = await outings.createOuting(lucas, { name: "Churrasco", kind: "event" });
  await outings.addParticipant(lucas.personId, outingId, { name: "Bia", phone: "11988880002" });
  await outings.addParticipant(lucas.personId, outingId, { name: "Caio", phone: "11977770003" });
  biaParticipant = await participantByName("Bia");
});

describe("link do rolê", () => {
  it("sem ninguém além do dono não há link: primeiro se adicionam as pessoas", async () => {
    const empty = await outings.createOuting(lucas, { name: "Vazio", kind: "event" });
    await expect(join.createJoinLink(lucas.personId, empty)).rejects.toMatchObject({ code: "join_link_needs_people" });
  });

  it("só o dono gera o link, e o banco guarda só o resumo dele", async () => {
    const token = await join.createJoinLink(lucas.personId, outingId);
    const [row] = await db().select().from(outingJoinLinks);
    expect(row.tokenHash).not.toContain(token);
    expect(await join.getJoinPage(token)).not.toBeNull();

    const [bia] = await db().select().from(people).where(eq(people.phone, "+5511988880002"));
    await expect(join.createJoinLink(bia.id, outingId)).rejects.toMatchObject({ code: "outing_not_found" });
  });

  it("gerar outro link revoga o anterior", async () => {
    const first = await join.createJoinLink(lucas.personId, outingId);
    const second = await join.createJoinLink(lucas.personId, outingId);
    expect(await join.getJoinPage(first)).toBeNull();
    expect(await join.getJoinPage(second)).not.toBeNull();
  });

  it("revogar, vencer ou encerrar o rolê desativa o link", async () => {
    const token = await join.createJoinLink(lucas.personId, outingId);
    await db().update(outingJoinLinks).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await join.getJoinPage(token)).toBeNull();

    const fresh = await join.createJoinLink(lucas.personId, outingId);
    await join.revokeJoinLink(lucas.personId, outingId);
    expect(await join.getJoinPage(fresh)).toBeNull();
    expect(await join.getActiveJoinLink(lucas.personId, outingId)).toBeNull();
  });

  it("a tela de entrada mostra só o nome e o ícone do rolê e os nomes ainda livres, sem telefone", async () => {
    const token = await join.createJoinLink(lucas.personId, outingId);
    const page = await join.getJoinPage(token);
    expect(page).toEqual({
      outingId,
      outingName: "Churrasco",
      icon: { emoji: null, color: "violet", shine: false },
      participants: [
        { id: expect.any(String), displayName: "Bia" },
        { id: expect.any(String), displayName: "Caio" },
      ],
      viewer: null,
    });
  });
});

describe("entrar pelo link", () => {
  it("convidado com o telefone certo entra direto, sem aprovação, e o dono é avisado", async () => {
    const token = await join.createJoinLink(lucas.personId, outingId);
    await expect(join.confirmByLink(token, await guest(), { participantId: biaParticipant, phone: "11999999999" })).rejects.toThrow();
    expect(await db().$count(notifications)).toBe(0);

    const session = await guest();
    expect(await join.confirmByLink(token, session, { participantId: biaParticipant, phone: "(11) 98888-0002" })).toEqual({ kind: "guest", outingId, name: "Bia" });
    const [bia] = await db().select().from(people).where(eq(people.phone, "+5511988880002"));
    expect(bia.userId).toBe(session);
    expect((await outings.getOuting(bia.id, outingId)).participants.find((participant) => participant.displayName === "Bia")?.joined).toBe(true);
    expect((await join.getJoinPage(token))?.participants.map((participant) => participant.displayName)).toEqual(["Caio"]);
    const [notice] = await db().select().from(notifications);
    expect(notice).toMatchObject({ personId: lucas.personId, kind: "invite_answered", body: "Bia entrou em Churrasco." });
  });

  it("depois de entrar, o convidado escolhe como quer ser chamado; o nome não pode repetir", async () => {
    const token = await join.createJoinLink(lucas.personId, outingId);
    const session = await guest();
    await join.confirmByLink(token, session, { participantId: biaParticipant, phone: "11988880002" });
    await expect(join.chooseOutingName(session, outingId, "caio")).rejects.toMatchObject({ code: "participant_name_taken" });
    await join.chooseOutingName(session, outingId, "  Beatriz  ");
    const [row] = await db().select({ name: outingParticipants.displayName }).from(outingParticipants).where(eq(outingParticipants.id, biaParticipant));
    expect(row?.name).toBe("Beatriz");
  });

  it("telefone errado não entra e a tentativa é registrada", async () => {
    const token = await join.createJoinLink(lucas.personId, outingId);
    await expect(join.confirmByLink(token, await guest(), { participantId: biaParticipant, phone: "11999999999" })).rejects.toMatchObject({ code: "phone_mismatch" });
    expect(await db().$count(outingJoinAttempts, eq(outingJoinAttempts.succeeded, false))).toBe(1);
  });

  it("depois de errar demais, nem o telefone certo passa", async () => {
    const token = await join.createJoinLink(lucas.personId, outingId);
    for (let attempt = 0; attempt < MAX_FAILED_ATTEMPTS_PER_PARTICIPANT; attempt += 1) {
      await expect(join.confirmByLink(token, await guest(), { participantId: biaParticipant, phone: "11999999999" })).rejects.toMatchObject({ code: "phone_mismatch" });
    }
    await expect(join.confirmByLink(token, await guest(), { participantId: biaParticipant, phone: "11988880002" })).rejects.toMatchObject({ code: "too_many_join_attempts" });
  });

  it("link inválido, o dono ou um nome já escolhido são recusados", async () => {
    await expect(join.confirmByLink("inventado", await guest(), { participantId: biaParticipant, phone: "11988880002" })).rejects.toMatchObject({ code: "link_unavailable" });
    const token = await join.createJoinLink(lucas.personId, outingId);
    await expect(join.confirmByLink(token, await guest(), { participantId: await participantByName("Lucas"), phone: "11999990000" })).rejects.toMatchObject({ code: "participant_unavailable" });
  });

  it("uma sessão já ligada a uma pessoa não vira outra", async () => {
    const token = await join.createJoinLink(lucas.personId, outingId);
    const session = await guest();
    await join.confirmByLink(token, session, { participantId: biaParticipant, phone: "11988880002" });
    await expect(join.confirmByLink(token, session, { participantId: await participantByName("Caio"), phone: "11977770003" })).rejects.toMatchObject({ code: "guest_linked_elsewhere" });
  });

  it("liberar o nome devolve a vaga: o impostor perde o rolê e a pessoa de verdade retoma", async () => {
    const token = await join.createJoinLink(lucas.personId, outingId);
    await join.confirmByLink(token, await guest(), { participantId: biaParticipant, phone: "11988880002" });
    await join.releaseParticipant(lucas.personId, outingId, biaParticipant);
    const real = await guest();
    await join.confirmByLink(token, real, { participantId: biaParticipant, phone: "11988880002" });
    const [after] = await db().select().from(people).where(eq(people.phone, "+5511988880002"));
    expect(after.userId).toBe(real);
  });
});

describe("decisão do dono", () => {
  // Requests made before the link stopped waiting for the owner can still be in the database.
  async function pedido(session: string, participantId = biaParticipant) {
    const [row] = await db().insert(outingJoinRequests).values({ outingId, participantId, guestUserId: session }).returning({ id: outingJoinRequests.id });
    return row!.id;
  }

  it("aprovar vincula a sessão à pessoa e libera o rolê para ela", async () => {
    const session = await guest();
    const requestId = await pedido(session);
    expect(await join.decideJoinRequest(lucas.personId, outingId, requestId, true)).toEqual({ name: "Bia" });

    const [bia] = await db().select().from(people).where(eq(people.phone, "+5511988880002"));
    expect(bia.userId).toBe(session);
    const detail = await outings.getOuting(bia.id, outingId);
    expect(detail.participants.find((participant) => participant.displayName === "Bia")?.joined).toBe(true);
    expect(await join.getGuestJoinStatus(session)).toEqual({ status: "approved", outingName: "Churrasco" });
  });

  it("recusar mantém a pessoa de fora", async () => {
    const session = await guest();
    const requestId = await pedido(session);
    expect(await join.decideJoinRequest(lucas.personId, outingId, requestId, false)).toEqual({ name: "Bia" });

    const [bia] = await db().select().from(people).where(eq(people.phone, "+5511988880002"));
    expect(bia.userId).toBeNull();
    await expect(outings.getOuting(bia.id, outingId)).rejects.toMatchObject({ code: "outing_not_found" });
    expect(await join.getGuestJoinStatus(session)).toMatchObject({ status: "rejected" });
  });

  it("só o dono decide, e cada pedido é decidido uma vez", async () => {
    const requestId = await pedido(await guest());
    const [caio] = await db().select().from(people).where(eq(people.phone, "+5511977770003"));
    await expect(join.decideJoinRequest(caio.id, outingId, requestId, true)).rejects.toMatchObject({ code: "outing_not_found" });

    await join.decideJoinRequest(lucas.personId, outingId, requestId, true);
    await expect(join.decideJoinRequest(lucas.personId, outingId, requestId, true)).rejects.toMatchObject({ code: "request_not_pending" });
  });

  it("não libera o dono nem quem tem conta aprovada", async () => {
    const [lucasRow] = await db().select({ id: outingParticipants.id }).from(outingParticipants).where(eq(outingParticipants.displayName, "Lucas"));
    await expect(join.releaseParticipant(lucas.personId, outingId, lucasRow.id)).rejects.toMatchObject({ code: "participant_not_releasable" });

    const [caio] = await db().select().from(people).where(eq(people.phone, "+5511977770003"));
    await approveAccount(db(), caio.id);
    await expect(join.releaseParticipant(lucas.personId, outingId, await participantByName("Caio"))).rejects.toMatchObject({
      code: "participant_not_releasable",
    });
  });
});

async function pedidoAntigo(session: string, participantId: string) {
  await db().insert(outingJoinRequests).values({ outingId, participantId, guestUserId: session });
}

describe("pedidos esperando o dono", () => {
  it("conta só os pedidos pendentes dos rolês de que a pessoa é dona", async () => {
    await pedidoAntigo(await guest(), biaParticipant);
    await pedidoAntigo(await guest(), await participantByName("Caio"));
    expect(await join.countPendingJoinRequests(lucas.personId)).toBe(2);

    const [request] = await join.listJoinRequests(lucas.personId, outingId);
    await join.decideJoinRequest(lucas.personId, outingId, request.id, false);
    expect(await join.countPendingJoinRequests(lucas.personId)).toBe(1);

    const [bia] = await db().select().from(people).where(eq(people.phone, "+5511988880002"));
    expect(await join.countPendingJoinRequests(bia.id)).toBe(0);
  });
});

describe("pessoa que já tem conta", () => {
  it("logada, o link acha a vaga pela conta e entra na hora, com o próprio nome", async () => {
    const [dani] = await db().insert(people).values({ displayName: "Daniela Rocha", phone: "+5511966660004" }).returning();
    await approveAccount(db(), dani.id);
    await outings.addParticipant(lucas.personId, outingId, { name: "Dani", phone: "11966660004" });
    const token = await join.createJoinLink(lucas.personId, outingId);
    expect((await join.getJoinPage(token, dani.id))?.viewer).toEqual({ state: "invited", name: "Daniela Rocha" });
    expect(await join.joinWithAccount(token, dani.id)).toEqual({ outingId });
    expect((await join.getJoinPage(token, dani.id))?.viewer?.state).toBe("in");
    expect((await outings.getOuting(dani.id, outingId)).participants.map((participant) => participant.displayName)).toContain("Daniela Rocha");

    const [zé] = await db().insert(people).values({ displayName: "Zé", phone: "+5511966660005" }).returning();
    await approveAccount(db(), zé.id);
    expect((await join.getJoinPage(token, zé.id))?.viewer?.state).toBe("absent");
    await expect(join.joinWithAccount(token, zé.id)).rejects.toMatchObject({ code: "not_on_list" });
  });

  it("sem login, confirmando o telefone de quem tem conta, a vaga é aceita mas a sessão não vira a conta", async () => {
    const [dani] = await db().insert(people).values({ displayName: "Daniela Rocha", phone: "+5511966660004" }).returning();
    const daniUser = await approveAccount(db(), dani.id);
    await outings.addParticipant(lucas.personId, outingId, { name: "Dani", phone: "11966660004" });
    const token = await join.createJoinLink(lucas.personId, outingId);
    const session = await guest();
    expect(await join.confirmByLink(token, session, { participantId: await participantByName("Dani"), phone: "11966660004" })).toEqual({ kind: "account", outingId });
    const [after] = await db().select().from(people).where(eq(people.id, dani.id));
    expect(after.userId).toBe(daniUser);
    expect((await outings.getOuting(dani.id, outingId)).participants.find((participant) => participant.personId === dani.id)?.joined).toBe(true);
  });

  it("recebe convite em vez de entrar direto; aceitando, entra com o próprio nome e sai da lista do link", async () => {
    const [dani] = await db().insert(people).values({ displayName: "Daniela Rocha", phone: "+5511966660004" }).returning();
    await approveAccount(db(), dani.id);
    await outings.addParticipant(lucas.personId, outingId, { name: "Fulana Qualquer", phone: "11966660004" });

    await expect(outings.getOuting(dani.id, outingId)).rejects.toMatchObject({ code: "outing_not_found" });
    expect((await db().select().from(notifications)).some((row) => row.personId === dani.id && row.kind === "outing_invited")).toBe(true);
    const token = await join.createJoinLink(lucas.personId, outingId);
    expect((await join.getJoinPage(token))?.participants.map((participant) => participant.displayName)).toContain("Fulana Qualquer");

    await invites.acceptInvite(dani.id, outingId);
    expect((await outings.getOuting(dani.id, outingId)).participants.map((participant) => participant.displayName)).toContain("Daniela Rocha");
    expect((await join.getJoinPage(token))?.participants.map((participant) => participant.displayName)).toEqual(["Bia", "Caio"]);
  });
});
