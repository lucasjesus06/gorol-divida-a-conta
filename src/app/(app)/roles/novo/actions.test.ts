import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/domain-error";

const auth = vi.hoisted(() => ({ getRenderProfile: vi.fn() }));
const outings = vi.hoisted(() => ({ createOuting: vi.fn() }));

vi.mock("@/server/auth", () => auth);
vi.mock("@/server/outings", () => outings);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { createOutingAction } = await import("./actions");

function form(values: Record<string, string>) {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}

const profile = { personId: "p1", displayName: "Lucas" };

beforeEach(() => {
  vi.clearAllMocks();
  auth.getRenderProfile.mockResolvedValue(profile);
  outings.createOuting.mockResolvedValue("o1");
});

describe("createOutingAction", () => {
  it("cria o rolê em nome de quem está logado e devolve o rolê novo, para a tela abri-lo", async () => {
    expect(await createOutingAction({}, form({ name: "Churrasco", kind: "event" }))).toEqual({ outingId: "o1" });
    expect(outings.createOuting).toHaveBeenCalledWith(profile, { name: "Churrasco", kind: "event", icon: { emoji: "", color: "", shine: "" } });
  });

  it("leva o ícone escolhido para o servidor validar", async () => {
    await createOutingAction({}, form({ name: "Praia", kind: "event", iconEmoji: "🏖️", iconColor: "blue", iconShine: "on" }));
    expect(outings.createOuting).toHaveBeenCalledWith(profile, { name: "Praia", kind: "event", icon: { emoji: "🏖️", color: "blue", shine: "on" } });
  });

  it("mostra o aviso da regra de negócio, sem sair da tela", async () => {
    outings.createOuting.mockRejectedValue(new DomainError("account_not_approved", "Só quem tem conta aprovada cria rolês."));
    expect(await createOutingAction({}, form({ name: "Churrasco", kind: "event" }))).toEqual({
      error: "Só quem tem conta aprovada cria rolês.",
    });
  });

  it("não esconde erro inesperado", async () => {
    outings.createOuting.mockRejectedValue(new Error("banco fora"));
    await expect(createOutingAction({}, form({ name: "Churrasco", kind: "event" }))).rejects.toThrow("banco fora");
  });
});
