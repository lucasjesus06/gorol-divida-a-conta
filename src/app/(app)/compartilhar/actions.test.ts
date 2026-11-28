import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/domain-error";

const auth = vi.hoisted(() => ({ getRenderProfile: vi.fn() }));
const outings = vi.hoisted(() => ({ createOuting: vi.fn() }));
vi.mock("@/server/auth", () => auth);
vi.mock("@/server/outings", () => outings);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { createOutingForNoteAction } = await import("./actions");

beforeEach(() => {
  vi.clearAllMocks();
  auth.getRenderProfile.mockResolvedValue({ personId: "p1", displayName: "Lucas" });
});

describe("rolê aberto para uma nota", () => {
  it("cria um rolê pontual em nome de quem está logado e devolve o identificador", async () => {
    outings.createOuting.mockResolvedValue("o1");
    expect(await createOutingForNoteAction("Rolê de 28/11")).toEqual({ outingId: "o1" });
    expect(outings.createOuting).toHaveBeenCalledWith({ personId: "p1", displayName: "Lucas" }, { name: "Rolê de 28/11", kind: "event" });
  });

  it("devolve o aviso da regra, como nome vazio ou conta sem aprovação", async () => {
    outings.createOuting.mockRejectedValue(new DomainError("account_not_approved", "Só quem tem conta aprovada cria rolês."));
    expect(await createOutingForNoteAction("x")).toEqual({ error: "Só quem tem conta aprovada cria rolês." });
  });
});
