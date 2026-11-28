import { DomainError } from "./domain-error";
import { formatCents, type Cents } from "./money";

/** What the person's name becomes in everything that stays after they delete the account. */
export const REMOVED_NAME = "Pessoa removida";

/** The word the person types to confirm. */
export const DELETE_CONFIRMATION = "EXCLUIR";

/** The first free name for a removed person in an outing: "Pessoa removida", then "Pessoa removida (2)", and so on. */
export function removedNameFor(taken: string[]): string {
  const lowered = new Set(taken.map((name) => name.toLowerCase()));
  if (!lowered.has(REMOVED_NAME.toLowerCase())) return REMOVED_NAME;
  for (let number = 2; ; number += 1) {
    const candidate = `${REMOVED_NAME} (${number})`;
    if (!lowered.has(candidate.toLowerCase())) return candidate;
  }
}

/**
 * A phone number nobody can dial, in the format the database accepts, taken from the person's id.
 * The number is required and unique, so a removed person keeps one; `salt` makes another if the first is taken.
 */
export function placeholderPhone(personId: string, salt = 0): string {
  const hex = personId.replace(/-/g, "").slice(0, 12);
  const digits = ((BigInt(`0x${hex}`) + BigInt(salt)) % 10n ** 13n).toString().padStart(13, "0");
  return `+9${digits}`;
}

export type DeletionBlocker = { code: "owns_outing" | "open_balance" | "pending_payments" | "open_bill" | "super_admin"; message: string };

export type DeletionInput = {
  /** Open outings the person owns: they have to close them first. */
  ownedActiveOutings: string[];
  /** Everyone the person still owes or is owed by, with the net: negative is what they owe. */
  openRelations: { name: string; netCents: Cents }[];
  pendingPayments: number;
  /** Bills still open that the person opened or marked items in. */
  openBills: number;
  isSuperAdmin: boolean;
};

function names(list: string[]): string {
  return list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} e ${list[list.length - 1]}`;
}

/** Why the account cannot be deleted now. Nobody is left holding a debt or a credit that depended on this person. */
export function deletionBlockers(input: DeletionInput): DeletionBlocker[] {
  const blockers: DeletionBlocker[] = [];
  if (input.isSuperAdmin) {
    blockers.push({ code: "super_admin", message: "Esta conta é de super administrador: remova a administração antes de excluir." });
  }
  if (input.ownedActiveOutings.length > 0) {
    blockers.push({ code: "owns_outing", message: `Você é dono de ${names(input.ownedActiveOutings)}: encerre ${input.ownedActiveOutings.length === 1 ? "o rolê" : "os rolês"} antes.` });
  }
  const open = input.openRelations.filter((relation) => relation.netCents !== 0);
  if (open.length > 0) {
    blockers.push({
      code: "open_balance",
      message: `Ainda há acerto em aberto com ${names(open.map((relation) => `${relation.name} (${relation.netCents < 0 ? "você deve" : "tem a receber"} ${formatCents(Math.abs(relation.netCents))})`))}.`,
    });
  }
  if (input.pendingPayments > 0) {
    blockers.push({ code: "pending_payments", message: `Há ${input.pendingPayments} pagamento(s) esperando confirmação.` });
  }
  if (input.openBills > 0) {
    blockers.push({ code: "open_bill", message: `Há ${input.openBills} conta(s) por consumo aberta(s) em que você abriu ou marcou itens.` });
  }
  return blockers;
}

export function assertCanDeleteAccount(input: DeletionInput, confirmation: string): void {
  if (confirmation.trim() !== DELETE_CONFIRMATION) {
    throw new DomainError("deletion_not_confirmed", `Digite ${DELETE_CONFIRMATION} para confirmar.`);
  }
  const [first] = deletionBlockers(input);
  if (first) {
    throw new DomainError("account_deletion_blocked", `Não dá para excluir a conta agora: ${first.message}`);
  }
}
