import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/domain-error";

const auth = vi.hoisted(() => ({ getIdentity: vi.fn(), getProfile: vi.fn() }));
const join = vi.hoisted(() => ({ confirmByLink: vi.fn(), chooseOutingName: vi.fn(), joinWithAccount: vi.fn() }));
const supabase = vi.hoisted(() => ({ auth: { signInAnonymously: vi.fn() } }));
const navigation = vi.hoisted(() => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));

vi.mock("@/server/auth", () => auth);
vi.mock("@/server/join", () => join);
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => supabase }));
vi.mock("next/navigation", () => navigation);

const { chooseNameAction, joinAction, joinWithAccountAction } = await import("./actions");

function form(values: Record<string, string>) {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}

const dados = { token: "tok", participantId: "p1", phone: "11988880002" };
const outingId = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  auth.getIdentity.mockResolvedValue(null);
  supabase.auth.signInAnonymously.mockResolvedValue({ data: { user: { id: "guest-1" } }, error: null });
  join.confirmByLink.mockResolvedValue({ kind: "guest", outingId, name: "Bia" });
});

describe("joinAction", () => {
  it("sem sessão, cria a de convidado e confirma pelo link, sem esperar aprovação", async () => {
    expect(await joinAction({}, form(dados))).toEqual({ confirmed: { kind: "guest", outingId, name: "Bia" } });
    expect(join.confirmByLink).toHaveBeenCalledWith("tok", "guest-1", { participantId: "p1", phone: "11988880002" });
  });

  it("convidado que já tem sessão não cria outra", async () => {
    auth.getIdentity.mockResolvedValue({ kind: "guest", userId: "guest-9" });
    await joinAction({}, form(dados));
    expect(supabase.auth.signInAnonymously).not.toHaveBeenCalled();
    expect(join.confirmByLink).toHaveBeenCalledWith("tok", "guest-9", expect.anything());
  });

  it("quem está logado com conta usa o botão de entrar com a conta, não o formulário", async () => {
    auth.getIdentity.mockResolvedValue({ kind: "account", userId: "u1" });
    expect((await joinAction({}, form(dados))).error).toContain("logado com uma conta");
    expect(join.confirmByLink).not.toHaveBeenCalled();
  });

  it("mostra o aviso da regra de negócio, como telefone que não confere", async () => {
    join.confirmByLink.mockRejectedValue(new DomainError("phone_mismatch", "O telefone não confere."));
    expect(await joinAction({}, form(dados))).toEqual({ error: "O telefone não confere." });
  });
});

describe("chooseNameAction", () => {
  it("o convidado escolhe o nome e vai para o rolê", async () => {
    auth.getIdentity.mockResolvedValue({ kind: "guest", userId: "guest-1" });
    await expect(chooseNameAction({}, form({ outingId, name: "Beatriz" }))).rejects.toThrow(`REDIRECT:/roles/${outingId}`);
    expect(join.chooseOutingName).toHaveBeenCalledWith("guest-1", outingId, "Beatriz");
  });

  it("sem sessão de convidado não muda nome nenhum", async () => {
    expect((await chooseNameAction({}, form({ outingId, name: "Beatriz" }))).error).toBe("Rolê não encontrado.");
    expect(join.chooseOutingName).not.toHaveBeenCalled();
  });
});

describe("joinWithAccountAction", () => {
  it("com conta, entra pelo link e vai para o rolê", async () => {
    auth.getIdentity.mockResolvedValue({ kind: "account", userId: "u1" });
    auth.getProfile.mockResolvedValue({ personId: "person-1", displayName: "Dani" });
    join.joinWithAccount.mockResolvedValue({ outingId });
    await expect(joinWithAccountAction({}, form({ token: "tok" }))).rejects.toThrow(`REDIRECT:/roles/${outingId}`);
    expect(join.joinWithAccount).toHaveBeenCalledWith("tok", "person-1");
  });
});
