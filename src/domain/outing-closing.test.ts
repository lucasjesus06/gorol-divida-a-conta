import { describe, expect, it } from "vitest";
import { GUEST_CANNOT_LEAVE, assertCanClose, assertCanLeave, closeBlockers, leaveBlockers, openAfterLeaving } from "./outing-closing";

const clear = { balances: [{ name: "Lucas", netCents: 0 }, { name: "Maria", netCents: 0 }], pendingPayments: 0, guestsAwaitingAccount: [], openBills: 0, undividedExpenses: 0 };

describe("closeBlockers", () => {
  it("despesa ainda sem divisão impede encerrar e diz quantas faltam", () => {
    expect(closeBlockers({ ...clear, undividedExpenses: 1 })).toEqual([{ code: "undivided_expenses", message: "Faltam dividir 1 despesa." }]);
    expect(closeBlockers({ ...clear, undividedExpenses: 3 })[0]?.message).toBe("Faltam dividir 3 despesas.");
  });

  it("rolê com tudo zerado pode encerrar", () => {
    expect(closeBlockers(clear)).toEqual([]);
    expect(() => assertCanClose(clear)).not.toThrow();
  });

  it("aponta quem ainda deve ou tem a receber, com o valor", () => {
    const [blocker] = closeBlockers({ ...clear, balances: [{ name: "Lucas", netCents: 3000 }, { name: "Maria", netCents: -1000 }, { name: "Caio", netCents: -2000 }] });
    expect(blocker.code).toBe("open_balance");
    expect(blocker.message).toContain("Lucas (tem a receber R$");
    expect(blocker.message).toContain("Maria (deve");
    expect(blocker.message).toContain(" e Caio");
  });

  it("pagamento esperando, cadastro pendente de convidado e conta aberta também bloqueiam", () => {
    const codes = closeBlockers({ ...clear, pendingPayments: 2, guestsAwaitingAccount: ["Edu"], openBills: 1 }).map((blocker) => blocker.code);
    expect(codes).toEqual(["pending_payments", "guest_account_pending", "open_bill"]);
    expect(() => assertCanClose({ ...clear, pendingPayments: 1 })).toThrow("Não dá para encerrar o rolê");
  });
});

describe("leaveBlockers", () => {
  const free = { isOwner: false, hasAccount: true, openWith: [{ name: "Lucas", netCents: 0 }], pendingPayments: 0, hasOpenBillClaims: false };

  it("quem não deve nem tem a receber de ninguém sai livre", () => {
    expect(leaveBlockers(free)).toEqual([]);
  });

  it("o dono nunca sai", () => {
    expect(leaveBlockers({ ...free, isOwner: true })[0].code).toBe("owner_cannot_leave");
  });

  it("com conta, sair não tira a responsabilidade: a dívida continua entre as pessoas e não impede a saída", () => {
    const input = { ...free, openWith: [{ name: "Lucas", netCents: 0 }, { name: "Caio", netCents: -1500 }] };
    expect(leaveBlockers(input)).toEqual([]);
    expect(openAfterLeaving(input)).toEqual([{ name: "Caio", netCents: -1500 }]);
  });

  it("convidado com saldo em aberto não sai: o acesso temporário não guarda dívida de longo prazo", () => {
    expect(leaveBlockers({ ...free, hasAccount: false, openWith: [{ name: "Caio", netCents: -1500 }] })).toEqual([{ code: "guest_open_balance", message: GUEST_CANNOT_LEAVE }]);
    expect(leaveBlockers({ ...free, hasAccount: false, openWith: [{ name: "Caio", netCents: 500 }] })[0].code).toBe("guest_open_balance");
    expect(leaveBlockers({ ...free, hasAccount: false })).toEqual([]);
  });

  it("pagamento esperando e itens em conta aberta bloqueiam", () => {
    expect(leaveBlockers({ ...free, pendingPayments: 1, hasOpenBillClaims: true }).map((blocker) => blocker.code)).toEqual(["pending_payments", "open_bill"]);
  });

  it("a mensagem muda entre sair sozinho e ser removido", () => {
    const input = { ...free, pendingPayments: 1 };
    expect(() => assertCanLeave(input, true)).toThrow("Você não pode sair");
    expect(() => assertCanLeave(input, false)).toThrow("Não dá para remover");
  });
});
