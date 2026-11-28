import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  claims: undefined as Record<string, unknown> | undefined,
  profile: null as { personId: string; displayName: string; anonymized?: boolean; accessRevoked?: boolean; sessionsValidAfter?: Date } | null,
  terms: false,
  pix: false,
  admin: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));
vi.mock("@/db/client", () => ({ bindRequestPerson: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getClaims: async () => ({ data: { claims: state.claims } }) } }),
}));
vi.mock("./access", () => ({ isSuperAdmin: async () => state.admin }));
vi.mock("./profiles", () => ({ loadProfile: async () => state.profile }));
vi.mock("./terms", () => ({ hasAcceptedTerms: async () => state.terms }));
vi.mock("./pix", () => ({ hasPixKey: async () => state.pix }));

const auth = await import("./auth");

const account = { sub: "u1", email: "ana@exemplo.com" };

beforeEach(() => {
  state.claims = account;
  state.profile = { personId: "p1", displayName: "Ana" };
  state.terms = true;
  state.pix = true;
  state.admin = false;
});

describe("isOnboarded", () => {
  it("conta com perfil, termos e chave Pix está pronta", async () => {
    expect(await auth.isOnboarded()).toBe(true);
  });

  it("sem aceitar os termos, sem chave Pix ou sem perfil não está pronta: nada de menu", async () => {
    state.terms = false;
    expect(await auth.isOnboarded()).toBe(false);
    state.terms = true;
    state.pix = false;
    expect(await auth.isOnboarded()).toBe(false);
    state.pix = true;
    state.profile = null;
    expect(await auth.isOnboarded()).toBe(false);
  });

  it("sem sessão não está pronta", async () => {
    state.claims = undefined;
    expect(await auth.isOnboarded()).toBe(false);
  });
});

describe("requireReadyAccount", () => {
  it("devolve a conta quando está tudo feito", async () => {
    expect(await auth.requireReadyAccount()).toMatchObject({ profile: { personId: "p1" } });
  });

  it("manda terminar a etapa que falta, na ordem: perfil, termos, chave Pix", async () => {
    state.profile = null;
    await expect(auth.requireReadyAccount()).rejects.toThrow("REDIRECT:/perfil");
    state.profile = { personId: "p1", displayName: "Ana" };
    state.terms = false;
    await expect(auth.requireReadyAccount()).rejects.toThrow("REDIRECT:/termos");
    state.terms = true;
    state.pix = false;
    await expect(auth.requireReadyAccount()).rejects.toThrow("REDIRECT:/configuracoes/pix");
  });
});

describe("conta excluída", () => {
  it("não está pronta, não vê o menu e é levada para concluir a exclusão", async () => {
    state.profile = { personId: "p1", displayName: "Pessoa removida", anonymized: true };
    expect(await auth.isOnboarded()).toBe(false);
    await expect(auth.requireReadyAccount()).rejects.toThrow("REDIRECT:/conta-excluida");
    await expect(auth.getRenderProfile()).rejects.toThrow("REDIRECT:/conta-excluida");
  });
});

describe("acesso removido pelo administrador", () => {
  it("não está pronta, não vê o menu e vai para a tela do acesso removido", async () => {
    state.profile = { personId: "p1", displayName: "Ana", accessRevoked: true };
    expect(await auth.isOnboarded()).toBe(false);
    await expect(auth.requireReadyAccount()).rejects.toThrow("REDIRECT:/acesso-removido");
    await expect(auth.getRenderProfile()).rejects.toThrow("REDIRECT:/acesso-removido");
  });
});

describe("acesso derrubado pelo administrador", () => {
  it("a sessão iniciada antes de derrubar sai e vai para /sair; a nova passa", async () => {
    state.profile = { personId: "p1", displayName: "Ana", sessionsValidAfter: new Date("2026-01-01T12:00:00Z") };
    state.claims = { ...state.claims, iat: Date.parse("2026-01-01T11:00:00Z") / 1000 };
    expect(await auth.isOnboarded()).toBe(false);
    await expect(auth.requireReadyAccount()).rejects.toThrow("REDIRECT:/sair");
    state.claims = { ...state.claims, iat: Date.parse("2026-01-01T13:00:00Z") / 1000 };
    expect(await auth.isOnboarded()).toBe(true);
  });
});

describe("requireSuperAdmin", () => {
  it("não deixa o super admin entrar nas telas dele sem aceitar os termos", async () => {
    state.admin = true;
    state.terms = false;
    await expect(auth.requireSuperAdmin()).rejects.toThrow("REDIRECT:/termos");
  });

  it("quem não é super admin não encontra a tela, e o super admin pronto entra", async () => {
    await expect(auth.requireSuperAdmin()).rejects.toThrow("NOT_FOUND");
    state.admin = true;
    expect(await auth.requireSuperAdmin()).toEqual({ userId: "u1", personId: "p1" });
  });
});
