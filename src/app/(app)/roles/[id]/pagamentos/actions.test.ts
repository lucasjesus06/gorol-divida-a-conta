import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/domain-error";

const auth = vi.hoisted(() => ({ getRenderProfile: vi.fn() }));
const pix = vi.hoisted(() => ({ getPixPayment: vi.fn() }));
const receipts = vi.hoisted(() => ({ sendReceipt: vi.fn(), contestReceiptPayment: vi.fn(), screenReceipt: vi.fn() }));
const payments = vi.hoisted(() => ({ declarePayment: vi.fn(), confirmPayment: vi.fn(), rejectPayment: vi.fn() }));
const transfers = vi.hoisted(() => ({ requestDebtTransfer: vi.fn(), answerDebtTransfer: vi.fn(), cancelDebtTransfer: vi.fn() }));

vi.mock("@/server/auth", () => auth);
vi.mock("@/server/payments", () => payments);
vi.mock("@/server/pix", () => pix);
vi.mock("@/server/payment-receipts", () => receipts);
vi.mock("@/server/debt-transfers", () => transfers);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const actions = await import("./actions");

function form(values: Record<string, string>) {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}

const outingId = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  auth.getRenderProfile.mockResolvedValue({ personId: "p1", displayName: "Maria" });
  payments.declarePayment.mockResolvedValue("pay1");
});

describe("declarePaymentAction", () => {
  it("declara em nome de quem está logado, com o valor em centavos, e devolve o pagamento para o comprovante ir junto", async () => {
    expect(await actions.declarePaymentAction({}, form({ outingId, toId: "p2", amount: "25,50", idempotencyKey: "k" }))).toEqual({ done: true, paymentId: "pay1" });
    expect(payments.declarePayment).toHaveBeenCalledWith("p1", outingId, { toId: "p2", amountCents: 2550, onBehalfOfId: undefined, idempotencyKey: "k" });
  });

  it("leva o pagamento em nome de outra pessoa", async () => {
    await actions.declarePaymentAction({}, form({ outingId, toId: "p2", amount: "10", onBehalfOfId: "p3" }));
    expect(payments.declarePayment).toHaveBeenCalledWith("p1", outingId, expect.objectContaining({ onBehalfOfId: "p3" }));
  });

  it("valor inválido e aviso da regra de negócio voltam como erro, sem gravar", async () => {
    expect((await actions.declarePaymentAction({}, form({ outingId, toId: "p2", amount: "abc" }))).error).toContain("valor válido");
    payments.declarePayment.mockRejectedValue(new DomainError("payment_to_self", "Quem paga e quem recebe precisam ser pessoas diferentes."));
    expect(await actions.declarePaymentAction({}, form({ outingId, toId: "p1", amount: "10" }))).toEqual({
      error: "Quem paga e quem recebe precisam ser pessoas diferentes.",
    });
  });
});

describe("resolvePaymentAction", () => {
  it("confirma ou recusa em nome de quem está logado", async () => {
    await actions.resolvePaymentAction({}, form({ outingId, paymentId: "pay1", decision: "confirm" }));
    await actions.resolvePaymentAction({}, form({ outingId, paymentId: "pay2", decision: "reject" }));
    expect(payments.confirmPayment).toHaveBeenCalledWith("p1", outingId, "pay1");
    expect(payments.rejectPayment).toHaveBeenCalledWith("p1", outingId, "pay2");
  });

  it("devolve o aviso quando não é o credor", async () => {
    payments.confirmPayment.mockRejectedValue(new DomainError("only_creditor_resolves", "Só quem recebeu o pagamento pode confirmar, recusar ou contestar."));
    expect((await actions.resolvePaymentAction({}, form({ outingId, paymentId: "pay1", decision: "confirm" }))).error).toContain("Só quem recebeu");
  });
});

describe("revealPixAction", () => {
  it("devolve a chave e o copia e cola para quem precisa pagar; a tela desenha o QR", async () => {
    pix.getPixPayment.mockResolvedValue({ display: "lucas@exemplo.com", payload: "000201...", receiverName: "Lucas" });
    const result = await actions.revealPixAction({}, form({ outingId, toId: "p2", amountCents: "3000" }));
    expect(pix.getPixPayment).toHaveBeenCalledWith("p1", outingId, "p2", 3000);
    expect(result).toMatchObject({ display: "lucas@exemplo.com", payload: "000201..." });
    expect(result).not.toHaveProperty("qr");
  });

  it("devolve a mensagem da regra quando não pode ver a chave", async () => {
    pix.getPixPayment.mockRejectedValue(new DomainError("pix_not_allowed", "Sem permissão."));
    expect(await actions.revealPixAction({}, form({ outingId, toId: "p2", amountCents: "3000" }))).toEqual({ error: "Sem permissão." });
  });
});

describe("sendReceiptAction e contestPaymentAction", () => {
  const paymentId = "22222222-2222-4222-8222-222222222222";
  const fileId = "33333333-3333-4333-8333-333333333333";

  it("confere o texto lido antes de declarar, devolvendo o motivo da recusa", async () => {
    expect(await actions.screenReceiptAction({ text: "texto" })).toEqual({});
    expect(receipts.screenReceipt).toHaveBeenCalledWith("texto");
    receipts.screenReceipt.mockImplementation(() => {
      throw new DomainError("scheduled_pix", "Pix agendado não vale.");
    });
    expect(await actions.screenReceiptAction({ text: "agendado" })).toEqual({ error: "Pix agendado não vale.", code: "scheduled_pix" });
    expect(auth.getRenderProfile).toHaveBeenCalled();
  });

  it("manda o texto lido para conferência em nome de quem está logado", async () => {
    receipts.sendReceipt.mockResolvedValue({ outcome: "review", issues: [{ code: "amount_differs", message: "x" }] });
    expect(await actions.sendReceiptAction({ outingId, paymentId, fileId, text: "texto" })).toEqual({ outcome: "review", issues: [{ code: "amount_differs", message: "x" }] });
    expect(receipts.sendReceipt).toHaveBeenCalledWith("p1", outingId, paymentId, { fileId, text: "texto" });
  });

  it("recusa identificadores inválidos e devolve o aviso da regra de negócio", async () => {
    expect((await actions.sendReceiptAction({ outingId: "x", paymentId, fileId, text: "" })).error).toBeDefined();
    expect(receipts.sendReceipt).not.toHaveBeenCalled();
    receipts.sendReceipt.mockRejectedValue(new DomainError("receipt_already_sent", "Já foi enviado."));
    expect(await actions.sendReceiptAction({ outingId, paymentId, fileId, text: "" })).toEqual({ error: "Já foi enviado." });
  });

  it("contesta com o motivo digitado", async () => {
    expect(await actions.contestPaymentAction({}, form({ outingId, paymentId, reason: "Não caiu" }))).toEqual({ done: true });
    expect(receipts.contestReceiptPayment).toHaveBeenCalledWith("p1", outingId, paymentId, "Não caiu");
    receipts.contestReceiptPayment.mockRejectedValue(new DomainError("contest_window_closed", "O prazo acabou."));
    expect(await actions.contestPaymentAction({}, form({ outingId, paymentId, reason: "x" }))).toEqual({ error: "O prazo acabou." });
  });
});

describe("transferir minha parte", () => {
  const toId = "22222222-2222-4222-8222-222222222222";
  const transferId = "33333333-3333-4333-8333-333333333333";

  it("pede em nome de quem está logado, com o valor em centavos", async () => {
    expect(await actions.requestDebtTransferAction({}, form({ outingId, toId, amount: "25,50" }))).toEqual({ done: true });
    expect(transfers.requestDebtTransfer).toHaveBeenCalledWith("p1", outingId, toId, 2550);
  });

  it("aceita, recusa e cancela em nome de quem está logado", async () => {
    await actions.answerDebtTransferAction({}, form({ outingId, transferId, decision: "accept" }));
    await actions.answerDebtTransferAction({}, form({ outingId, transferId, decision: "decline" }));
    await actions.cancelDebtTransferAction({}, form({ outingId, transferId }));
    expect(transfers.answerDebtTransfer).toHaveBeenNthCalledWith(1, "p1", outingId, transferId, true);
    expect(transfers.answerDebtTransfer).toHaveBeenNthCalledWith(2, "p1", outingId, transferId, false);
    expect(transfers.cancelDebtTransfer).toHaveBeenCalledWith("p1", outingId, transferId);
  });

  it("pessoa ou pedido inválido voltam como erro", async () => {
    expect((await actions.requestDebtTransferAction({}, form({ outingId, toId: "x", amount: "10" }))).error).toContain("no rolê");
    expect((await actions.cancelDebtTransferAction({}, form({ outingId, transferId: "x" }))).error).toContain("cancelado");
  });
});

