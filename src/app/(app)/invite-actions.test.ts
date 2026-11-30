import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/domain-error";

const auth = vi.hoisted(() => ({ getRenderProfile: vi.fn() }));
const invites = vi.hoisted(() => ({ acceptInvite: vi.fn(), declineInvite: vi.fn() }));
const navigation = vi.hoisted(() => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));
vi.mock("@/server/auth", () => auth);
vi.mock("@/server/invites", () => invites);
vi.mock("next/navigation", () => navigation);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const actions = await import("./invite-actions");
const outingId = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  auth.getRenderProfile.mockResolvedValue({ personId: "p1", displayName: "Mari" });
});

describe("responder convite", () => {
  it("aceitar entra no rolê em nome de quem está logado", async () => {
    await expect(actions.acceptInviteAction(outingId)).rejects.toThrow(`REDIRECT:/roles/${outingId}`);
    expect(invites.acceptInvite).toHaveBeenCalledWith("p1", outingId);
  });

  it("recusar fica na tela, e convite cancelado mostra o aviso", async () => {
    expect(await actions.declineInviteAction(outingId)).toEqual({});
    expect(invites.declineInvite).toHaveBeenCalledWith("p1", outingId);
    invites.acceptInvite.mockRejectedValue(new DomainError("invite_cancelled", "Este convite foi cancelado por quem organiza o rolê."));
    expect(await actions.acceptInviteAction(outingId)).toEqual({ error: "Este convite foi cancelado por quem organiza o rolê." });
  });
});
