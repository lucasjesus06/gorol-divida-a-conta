import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/domain-error";

const access = vi.hoisted(() => ({
  approveAccessRequest: vi.fn(),
  rejectAccessRequest: vi.fn(),
  createInvite: vi.fn(),
  dismissInvite: vi.fn(),
}));
const removal = vi.hoisted(() => ({ previewRemoval: vi.fn(), dropAccess: vi.fn(), banAccess: vi.fn(), liftBan: vi.fn(), eraseData: vi.fn() }));
const auth = vi.hoisted(() => ({ requireSuperAdmin: vi.fn() }));

vi.mock("@/server/access", () => access);
vi.mock("@/server/auth", () => auth);
vi.mock("@/server/access-removal", () => removal);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { approveRequestAction, banAccessAction, createInviteAction, dismissInviteAction, dropAccessAction, eraseDataAction, liftBanAction, previewRemovalAction, rejectRequestAction } = await import("./actions");

function form(values: Record<string, string>) {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.requireSuperAdmin.mockResolvedValue({ userId: "u1", personId: "p1" });
  access.approveAccessRequest.mockResolvedValue(undefined);
  access.rejectAccessRequest.mockResolvedValue(undefined);
  access.createInvite.mockResolvedValue("tok");
});

describe("ações do painel", () => {
  it("aprova em nome do super admin logado", async () => {
    expect(await approveRequestAction({}, form({ id: "r1" }))).toEqual({});
    expect(access.approveAccessRequest).toHaveBeenCalledWith("r1", "p1");
  });

  it("recusa com o motivo informado", async () => {
    await rejectRequestAction({}, form({ id: "r1", note: "sem vaga" }));
    expect(access.rejectAccessRequest).toHaveBeenCalledWith("r1", "p1", "sem vaga");
  });

  it("quem não é super admin não executa nada", async () => {
    auth.requireSuperAdmin.mockRejectedValue(new Error("NOT_FOUND"));
    await expect(approveRequestAction({}, form({ id: "r1" }))).rejects.toThrow("NOT_FOUND");
    await expect(createInviteAction()).rejects.toThrow("NOT_FOUND");
    expect(access.approveAccessRequest).not.toHaveBeenCalled();
    expect(access.createInvite).not.toHaveBeenCalled();
  });

  it("devolve o aviso da regra de negócio", async () => {
    access.approveAccessRequest.mockRejectedValue(new DomainError("email_already_registered", "Já existe uma conta com este e-mail."));
    expect(await approveRequestAction({}, form({ id: "r1" }))).toEqual({ error: "Já existe uma conta com este e-mail." });
  });

  it("gera o convite e devolve o caminho do link", async () => {
    expect(await createInviteAction()).toEqual({ invitePath: "/convite/tok" });
    expect(access.createInvite).toHaveBeenCalledWith("p1");
  });
});

describe("dismissInviteAction", () => {
  it("fecha o convite e devolve o aviso da regra quando ele ainda espera uso", async () => {
    expect(await dismissInviteAction({}, form({ id: "i1" }))).toEqual({});
    expect(access.dismissInvite).toHaveBeenCalledWith("i1");
    access.dismissInvite.mockRejectedValue(new DomainError("invite_not_closed", "Só dá para fechar um convite já usado, revogado ou vencido."));
    expect(await dismissInviteAction({}, form({ id: "i2" }))).toEqual({ error: "Só dá para fechar um convite já usado, revogado ou vencido." });
  });
});

describe("derrubar, banir e limpar", () => {
  const personId = "11111111-1111-4111-8111-111111111111";

  it("mostra a prévia antes de decidir", async () => {
    removal.previewRemoval.mockResolvedValue({ name: "Maria", outingsWithoutSuccessor: [], handovers: [], openItems: ["acerto em aberto com Caio"] });
    expect(await previewRemovalAction({}, form({ personId }))).toEqual({ preview: { name: "Maria", outingsWithoutSuccessor: [], handovers: [], openItems: ["acerto em aberto com Caio"] } });
    expect(removal.previewRemoval).toHaveBeenCalledWith("p1", personId);
  });

  it("cada ação chama a sua função, em nome do admin", async () => {
    await dropAccessAction({}, form({ personId }));
    expect(removal.dropAccess).toHaveBeenCalledWith("p1", personId);
    await banAccessAction({}, form({ personId, confirmation: "BANIR" }));
    expect(removal.banAccess).toHaveBeenCalledWith("p1", personId, "BANIR");
    await eraseDataAction({}, form({ personId, confirmation: "LIMPAR" }));
    expect(removal.eraseData).toHaveBeenCalledWith("p1", personId, "LIMPAR");
    await liftBanAction({}, form({ personId }));
    expect(removal.liftBan).toHaveBeenCalledWith("p1", personId);
  });

  it("devolve o aviso da regra e recusa identificador inválido", async () => {
    removal.eraseData.mockRejectedValue(new DomainError("owns_outing", "É dona de um rolê aberto."));
    expect(await eraseDataAction({}, form({ personId, confirmation: "LIMPAR" }))).toEqual({ error: "É dona de um rolê aberto." });
    expect((await dropAccessAction({}, form({ personId: "x" }))).error).toBeDefined();
    expect(removal.dropAccess).toHaveBeenCalledTimes(0);
  });
});
