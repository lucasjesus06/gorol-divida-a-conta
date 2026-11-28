import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/domain-error";

const server = vi.hoisted(() => ({
  requireAccount: vi.fn(),
  loadProfile: vi.fn(),
  addPixKey: vi.fn(),
  hasPixKey: vi.fn(),
  setDefaultPixKey: vi.fn(),
  removePixKey: vi.fn(),
}));
vi.mock("@/server/auth", () => ({ requireAccount: server.requireAccount }));
vi.mock("@/server/profiles", () => ({ loadProfile: server.loadProfile }));
vi.mock("@/server/pix", () => ({ addPixKey: server.addPixKey, hasPixKey: server.hasPixKey, setDefaultPixKey: server.setDefaultPixKey, removePixKey: server.removePixKey }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { addPixKeyAction, removePixKeyAction, setDefaultPixKeyAction } = await import("./actions");

function form(values: Record<string, string>) {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}

const keyId = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  server.requireAccount.mockResolvedValue({ kind: "account", userId: "user-1", email: "ana@exemplo.com" });
  server.loadProfile.mockResolvedValue({ personId: "p1", displayName: "Ana" });
  server.hasPixKey.mockResolvedValue(true);
});

describe("addPixKeyAction", () => {
  it("a primeira chave segue para o início, que estava esperando por ela", async () => {
    server.hasPixKey.mockResolvedValue(false);
    await expect(addPixKeyAction({}, form({ type: "email", value: "ana@exemplo.com" }))).rejects.toThrow("REDIRECT:/");
    expect(server.addPixKey).toHaveBeenCalledWith("p1", { type: "email", value: "ana@exemplo.com" });
  });

  it("as outras ficam na lista, sem sair da tela", async () => {
    expect(await addPixKeyAction({}, form({ type: "phone", value: "(11) 98888-7777" }))).toEqual({});
    expect(server.addPixKey).toHaveBeenCalledWith("p1", { type: "phone", value: "(11) 98888-7777" });
  });

  it("recusa tipo desconhecido sem chamar o servidor", async () => {
    expect(await addPixKeyAction({}, form({ type: "outro", value: "x" }))).toEqual({ error: "Escolha o tipo da chave Pix." });
    expect(server.addPixKey).not.toHaveBeenCalled();
  });

  it("devolve a mensagem da regra, sem seguir", async () => {
    server.hasPixKey.mockResolvedValue(false);
    server.addPixKey.mockRejectedValue(new DomainError("invalid_pix_key", "Confira a chave Pix."));
    expect(await addPixKeyAction({}, form({ type: "cpf", value: "1" }))).toEqual({ error: "Confira a chave Pix." });
  });

  it("manda para o cadastro quem ainda não tem perfil", async () => {
    server.loadProfile.mockResolvedValue(null);
    await expect(addPixKeyAction({}, form({ type: "email", value: "a@b.co" }))).rejects.toThrow("REDIRECT:/perfil");
  });
});

describe("escolher e remover", () => {
  it("escolhe a chave em uso e remove, em nome de quem está logado", async () => {
    expect(await setDefaultPixKeyAction({}, form({ keyId }))).toEqual({});
    expect(server.setDefaultPixKey).toHaveBeenCalledWith("p1", keyId);
    expect(await removePixKeyAction({}, form({ keyId }))).toEqual({});
    expect(server.removePixKey).toHaveBeenCalledWith("p1", keyId);
  });

  it("recusa identificador que não é UUID e devolve o aviso da regra", async () => {
    expect((await setDefaultPixKeyAction({}, form({ keyId: "x" }))).error).toBeDefined();
    expect(server.setDefaultPixKey).not.toHaveBeenCalled();
    server.removePixKey.mockRejectedValue(new DomainError("pix_key_required", "Você precisa ter ao menos uma chave Pix."));
    expect(await removePixKeyAction({}, form({ keyId }))).toEqual({ error: "Você precisa ter ao menos uma chave Pix." });
  });
});
