import { describe, expect, it } from "vitest";
import { assertCanDeleteAccount, deletionBlockers, placeholderPhone, removedNameFor, type DeletionInput } from "./account-deletion";
import { formatCents } from "./money";

const clear: DeletionInput = { ownedActiveOutings: [], openRelations: [], pendingPayments: 0, openBills: 0, isSuperAdmin: false };

describe("removedNameFor", () => {
  it("usa o nome simples e depois numera, sem repetir os que já existem no rolê", () => {
    expect(removedNameFor(["Lucas", "Maria"])).toBe("Pessoa removida");
    expect(removedNameFor(["Pessoa removida"])).toBe("Pessoa removida (2)");
    expect(removedNameFor(["pessoa removida", "Pessoa removida (2)"])).toBe("Pessoa removida (3)");
  });
});

describe("placeholderPhone", () => {
  it("tem o formato que o banco aceita, é sempre o mesmo para a mesma pessoa e muda com o sal", () => {
    const id = "6f1c2a9e-3b7d-4c10-9a55-0d2e8f4b7a61";
    const phone = placeholderPhone(id);
    expect(phone).toMatch(/^\+[1-9][0-9]{7,14}$/);
    expect(phone.startsWith("+9")).toBe(true);
    expect(placeholderPhone(id)).toBe(phone);
    expect(placeholderPhone(id, 1)).not.toBe(phone);
    expect(placeholderPhone("00000000-0000-4000-8000-000000000001")).not.toBe(phone);
  });
});

describe("deletionBlockers", () => {
  it("sem nada em aberto, nada impede", () => {
    expect(deletionBlockers(clear)).toEqual([]);
  });

  it("lista cada motivo com os nomes e os valores", () => {
    const blockers = deletionBlockers({
      ownedActiveOutings: ["Churrasco", "Praia"],
      openRelations: [{ name: "Maria", netCents: -4500 }, { name: "Caio", netCents: 1200 }, { name: "Ana", netCents: 0 }],
      pendingPayments: 2,
      openBills: 1,
      isSuperAdmin: true,
    });
    expect(blockers.map((blocker) => blocker.code)).toEqual(["super_admin", "owns_outing", "open_balance", "pending_payments", "open_bill"]);
    expect(blockers[1]?.message).toBe("Você é dono de Churrasco e Praia: encerre os rolês antes.");
    expect(blockers[2]?.message).toBe(`Ainda há acerto em aberto com Maria (você deve ${formatCents(4500)}) e Caio (tem a receber ${formatCents(1200)}).`);
  });
});

describe("assertCanDeleteAccount", () => {
  it("exige a palavra EXCLUIR, sem se importar com espaços", () => {
    expect(() => assertCanDeleteAccount(clear, "excluir?")).toThrowError(expect.objectContaining({ code: "deletion_not_confirmed" }));
    expect(() => assertCanDeleteAccount(clear, " EXCLUIR ")).not.toThrow();
  });

  it("recusa com o primeiro motivo mesmo confirmando", () => {
    expect(() => assertCanDeleteAccount({ ...clear, pendingPayments: 1 }, "EXCLUIR")).toThrowError(expect.objectContaining({ code: "account_deletion_blocked", message: "Não dá para excluir a conta agora: Há 1 pagamento(s) esperando confirmação." }));
  });
});
