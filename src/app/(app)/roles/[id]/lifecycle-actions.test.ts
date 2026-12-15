import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/domain-error";

const auth = vi.hoisted(() => ({ getRenderProfile: vi.fn() }));
const lifecycle = vi.hoisted(() => ({ deleteOuting: vi.fn(), closeOuting: vi.fn(), leaveOuting: vi.fn(), leaveAsNotParticipant: vi.fn(), removeParticipant: vi.fn(), removeAsNotParticipant: vi.fn(), getRemovalPreview: vi.fn() }));
const ownership = vi.hoisted(() => ({ offerOwnership: vi.fn(), cancelOwnershipOffer: vi.fn(), answerOwnership: vi.fn() }));
const invites = vi.hoisted(() => ({ cancelInvite: vi.fn() }));
const votes = vi.hoisted(() => ({ requestClosing: vi.fn(), answerClosing: vi.fn() }));
vi.mock("@/server/auth", () => auth);
vi.mock("@/server/outing-lifecycle", () => lifecycle);
vi.mock("@/server/closing-votes", () => votes);
vi.mock("@/server/ownership", () => ownership);
vi.mock("@/server/invites", () => invites);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));

const actions = await import("./lifecycle-actions");

const outingId = "11111111-1111-4111-8111-111111111111";
const targetId = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
  auth.getRenderProfile.mockResolvedValue({ personId: "p1", displayName: "Lucas" });
});

describe("encerrar rolê", () => {
  it("encerra em nome de quem está logado", async () => {
    expect(await actions.closeOutingAction(outingId)).toEqual({});
    expect(lifecycle.closeOuting).toHaveBeenCalledWith("p1", outingId);
  });

  it("devolve a mensagem da regra quando ainda há saldo, sem encerrar", async () => {
    lifecycle.closeOuting.mockRejectedValue(new DomainError("outing_cannot_close", "Não dá para encerrar o rolê: ainda há saldo."));
    expect(await actions.closeOutingAction(outingId)).toEqual({ error: "Não dá para encerrar o rolê: ainda há saldo." });
    expect(await actions.closeOutingAction("x")).toEqual({ error: "Rolê não encontrado." });
  });
});

describe("remover e sair", () => {
  it("o dono remove uma pessoa; id inválido nem chama o servidor", async () => {
    expect(await actions.removeParticipantAction(outingId, targetId)).toEqual({});
    expect(lifecycle.removeParticipant).toHaveBeenCalledWith("p1", outingId, targetId);
    expect(await actions.removeParticipantAction(outingId, "x")).toHaveProperty("error");
    expect(lifecycle.removeParticipant).toHaveBeenCalledTimes(1);
  });

  it("ao sair volta para a lista de rolês; se a regra recusar, fica e mostra o motivo", async () => {
    await expect(actions.leaveOutingAction(outingId)).rejects.toThrow("REDIRECT:/roles");
    lifecycle.leaveOuting.mockRejectedValue(new DomainError("participant_cannot_leave", "Você não pode sair do rolê agora: há acerto em aberto."));
    expect(await actions.leaveOutingAction(outingId)).toEqual({ error: "Você não pode sair do rolê agora: há acerto em aberto." });
  });
});

describe("votação de encerramento", () => {
  it("o dono pede o encerramento e quem tem a receber responde, em nome de quem está logado", async () => {
    expect(await actions.requestClosingAction(outingId)).toEqual({});
    expect(votes.requestClosing).toHaveBeenCalledWith("p1", outingId);
    expect(await actions.answerClosingAction(outingId, false)).toEqual({});
    expect(votes.answerClosing).toHaveBeenCalledWith("p1", outingId, false);
  });

  it("devolve a mensagem da regra e recusa rolê inválido", async () => {
    votes.answerClosing.mockRejectedValue(new DomainError("not_a_voter", "Só quem tem a receber neste rolê responde, e uma vez."));
    expect(await actions.answerClosingAction(outingId, true)).toEqual({ error: "Só quem tem a receber neste rolê responde, e uma vez." });
    expect(await actions.requestClosingAction("x")).toEqual({ error: "Rolê não encontrado." });
  });
});

describe("delegar o rolê", () => {
  const offerId = "33333333-3333-4333-8333-333333333333";

  it("oferece, cancela e responde em nome de quem está logado", async () => {
    expect(await actions.offerOwnershipAction(outingId, targetId)).toEqual({});
    expect(ownership.offerOwnership).toHaveBeenCalledWith("p1", outingId, targetId);
    expect(await actions.cancelOwnershipAction(outingId, offerId)).toEqual({});
    expect(ownership.cancelOwnershipOffer).toHaveBeenCalledWith("p1", outingId, offerId);
    expect(await actions.answerOwnershipAction(outingId, offerId, true)).toEqual({});
    expect(ownership.answerOwnership).toHaveBeenCalledWith("p1", outingId, offerId, true);
  });

  it("devolve a mensagem da regra e recusa identificador inválido", async () => {
    ownership.offerOwnership.mockRejectedValue(new DomainError("target_without_account", "Só uma pessoa com conta pode virar dona do rolê."));
    expect(await actions.offerOwnershipAction(outingId, targetId)).toEqual({ error: "Só uma pessoa com conta pode virar dona do rolê." });
    expect((await actions.answerOwnershipAction(outingId, "x", true)).error).toBeDefined();
    expect(ownership.answerOwnership).not.toHaveBeenCalled();
  });
});

describe("leaveAsNotParticipantAction", () => {
  it("sai em nome de quem está logado e volta para a lista de rolês", async () => {
    await expect(actions.leaveAsNotParticipantAction(outingId)).rejects.toThrow("REDIRECT:/roles");
    expect(lifecycle.leaveAsNotParticipant).toHaveBeenCalledWith("p1", outingId);
  });
});

describe("remover alguém do rolê", () => {
  const targetId = "22222222-2222-4222-8222-222222222222";

  it("mostra as duas escolhas prontas para ler", async () => {
    lifecycle.getRemovalPreview.mockResolvedValue({
      mistake: { blocker: null, shareCents: 3400 },
      keepingAccounts: { blockers: [], openWith: [{ name: "Rafa", netCents: -3000 }] },
    });
    expect(await actions.removalChoicesAction(outingId, targetId)).toEqual({
      mistake: { allowed: true, reason: null, shareText: "R$\u00a034,00" },
      keeping: { allowed: true, reason: null, staysOpen: ["deve R$\u00a030,00 a Rafa"] },
    });
  });

  it("convidado com saldo não sai mantendo as contas, e por engano a parte vai para os outros", async () => {
    lifecycle.getRemovalPreview.mockResolvedValue({
      mistake: { blocker: "Você pagou uma despesa deste rolê, então participou dele.", shareCents: 0 },
      keepingAccounts: { blockers: [{ code: "guest_open_balance", message: "x" }], openWith: [] },
    });
    const choices = await actions.removalChoicesAction(outingId, targetId);
    expect(choices.mistake?.allowed).toBe(false);
    expect(choices.keeping).toMatchObject({ allowed: false, reason: expect.stringContaining("criar uma conta") });
    await actions.removeAsNotParticipantAction(outingId, targetId);
    expect(lifecycle.removeAsNotParticipant).toHaveBeenCalledWith("p1", outingId, targetId);
  });
});

describe("cancelInviteAction", () => {
  it("o dono cancela o convite de quem ainda não entrou", async () => {
    const participantId = "33333333-3333-4333-8333-333333333333";
    expect(await actions.cancelInviteAction(outingId, participantId)).toEqual({});
    expect(invites.cancelInvite).toHaveBeenCalledWith("p1", outingId, participantId);
    expect(await actions.cancelInviteAction(outingId, "x")).toHaveProperty("error");
  });
});

describe("excluir rolê", () => {
  function form(values: Record<string, string>) {
    const data = new FormData();
    Object.entries(values).forEach(([key, value]) => data.set(key, value));
    return data;
  }

  it("exclui em nome de quem está logado, com a palavra digitada, e volta para a lista", async () => {
    await expect(actions.deleteOutingAction({}, form({ outingId, confirmation: "EXCLUIR" }))).rejects.toThrow("REDIRECT:/roles");
    expect(lifecycle.deleteOuting).toHaveBeenCalledWith("p1", outingId, "EXCLUIR");
  });

  it("devolve a mensagem da regra sem sair da tela, e recusa rolê inválido", async () => {
    lifecycle.deleteOuting.mockRejectedValue(new DomainError("outing_cannot_be_deleted", "Este rolê já tem despesas."));
    expect(await actions.deleteOutingAction({}, form({ outingId, confirmation: "EXCLUIR" }))).toEqual({ error: "Este rolê já tem despesas." });
    expect(await actions.deleteOutingAction({}, form({ outingId: "x", confirmation: "EXCLUIR" }))).toEqual({ error: "Rolê não encontrado." });
  });
});
