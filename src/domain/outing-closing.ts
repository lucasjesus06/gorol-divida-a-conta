import { DomainError } from "./domain-error";
import { formatCents, type Cents } from "./money";

export type Blocker = { code: "open_balance" | "pending_payments" | "guest_account_pending" | "owner_cannot_leave" | "guest_open_balance" | "open_bill" | "undivided_expenses"; message: string };

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}

export type CloseInput = {
  /** Net balance of each participant in the outing: negative owes, positive is owed. */
  balances: { name: string; netCents: Cents }[];
  /** Payments declared and still waiting for the creditor. */
  pendingPayments: number;
  /** People without an account who asked for one and wait for the answer. */
  guestsAwaitingAccount: string[];
  /** Consumption bills still open. */
  openBills: number;
  /** Expenses noted without a division yet. */
  undividedExpenses: number;
};

/** Why the owner cannot close the outing yet; empty when it can be closed. */
export function closeBlockers(input: CloseInput): Blocker[] {
  const blockers: Blocker[] = [];
  const open = input.balances.filter((balance) => balance.netCents !== 0);
  if (open.length > 0) {
    blockers.push({
      code: "open_balance",
      message: `Ainda há saldo em aberto: ${joinNames(open.map((balance) => `${balance.name} (${balance.netCents < 0 ? "deve" : "tem a receber"} ${formatCents(Math.abs(balance.netCents))})`))}.`,
    });
  }
  if (input.pendingPayments > 0) {
    blockers.push({
      code: "pending_payments",
      message: `Há ${input.pendingPayments} pagamento(s) esperando confirmação.`,
    });
  }
  if (input.guestsAwaitingAccount.length > 0) {
    blockers.push({
      code: "guest_account_pending",
      message: `Aguardando a resposta do cadastro de ${joinNames(input.guestsAwaitingAccount)}.`,
    });
  }
  if (input.openBills > 0) {
    blockers.push({ code: "open_bill", message: `Há ${input.openBills} conta(s) por consumo ainda aberta(s).` });
  }
  if (input.undividedExpenses > 0) {
    blockers.push({ code: "undivided_expenses", message: `Faltam dividir ${input.undividedExpenses} ${input.undividedExpenses === 1 ? "despesa" : "despesas"}.` });
  }
  return blockers;
}

export function assertCanClose(input: CloseInput): void {
  const [first] = closeBlockers(input);
  if (first) {
    throw new DomainError("outing_cannot_close", `Não dá para encerrar o rolê: ${first.message}`);
  }
}

export type LeaveInput = {
  isOwner: boolean;
  /** With an account the debts of the outing go on in the long-term relation; a guest has temporary access only. */
  hasAccount: boolean;
  /** What is still open between this person and each of the others, from this person's point of view. */
  openWith: { name: string; netCents: Cents }[];
  pendingPayments: number;
  /** The person has items marked in a consumption bill that is still open. */
  hasOpenBillClaims: boolean;
};

/** What a guest with an open balance reads when trying to leave: an account keeps the debts between the people. */
export const GUEST_CANNOT_LEAVE =
  "No momento, seu acesso é temporário e não permite dívidas de longo prazo. Crie uma conta para poder deixar este rolê e ter as dívidas entre vocês compensadas à medida que se encontram, ou fazer o pagamento depois.";

/**
 * Why a person cannot leave (or be removed from) the outing now. Leaving does not take away any responsibility: with
 * an account, what is open goes on between the people, in the long-term relation, so it does not stop the exit. A guest
 * has no long-term relation, so an open balance keeps them in. A payment waiting for an answer or items marked in an
 * open bill are settled first, by anyone.
 */
export function leaveBlockers(input: LeaveInput): Blocker[] {
  if (input.isOwner) {
    return [{ code: "owner_cannot_leave", message: "O dono não sai do rolê: encerre o rolê quando tudo estiver acertado." }];
  }
  const blockers: Blocker[] = [];
  const open = input.openWith.filter((entry) => entry.netCents !== 0);
  if (open.length > 0 && !input.hasAccount) {
    blockers.push({ code: "guest_open_balance", message: GUEST_CANNOT_LEAVE });
  }
  if (input.pendingPayments > 0) {
    blockers.push({ code: "pending_payments", message: `Há ${input.pendingPayments} pagamento(s) esperando confirmação.` });
  }
  if (input.hasOpenBillClaims) {
    blockers.push({ code: "open_bill", message: "Há itens marcados em uma conta por consumo ainda aberta." });
  }
  return blockers;
}

/** What stays open after leaving, to tell the person before they confirm (from their point of view). */
export function openAfterLeaving(input: Pick<LeaveInput, "openWith">): { name: string; netCents: Cents }[] {
  return input.openWith.filter((entry) => entry.netCents !== 0);
}

export function assertCanLeave(input: LeaveInput, self: boolean): void {
  const [first] = leaveBlockers(input);
  if (first) {
    const prefix = self ? "Você não pode sair do rolê agora" : "Não dá para remover esta pessoa agora";
    throw new DomainError("participant_cannot_leave", `${prefix}: ${first.message}`);
  }
}
