import { DomainError } from "./domain-error";

/**
 * drop: the person has to log in again. ban: no access and no new registration with the same e-mail or phone.
 * unban: the ban is lifted. erase: the personal data is erased and the person has to ask for access again.
 * keep and restore are what the first version of the panel recorded; they stay valid so the history can be read.
 */
export const accessRemovalActions = ["drop", "ban", "unban", "erase", "keep", "restore"] as const;
export type AccessRemovalAction = (typeof accessRemovalActions)[number];

export const accessBanKinds = ["email", "phone"] as const;
export type AccessBanKind = (typeof accessBanKinds)[number];

/** The words the admin types for the two actions that cannot be undone with one click. */
export const BAN_CONFIRMATION = "BANIR";
export const ERASE_CONFIRMATION = "LIMPAR";

export type RemovalTarget = {
  isSelf: boolean;
  isSuperAdmin: boolean;
  /** Banned: the access was taken away. */
  banned: boolean;
  anonymized: boolean;
  /** Names of the open outings the person owns and that nobody with an account could take over. */
  outingsWithoutSuccessor: string[];
};

function assertWho(target: RemovalTarget) {
  if (target.isSelf) {
    throw new DomainError("cannot_remove_self", "Você não pode fazer isso com a sua própria conta.");
  }
  if (target.isSuperAdmin) {
    throw new DomainError("cannot_remove_super_admin", "Não dá para fazer isso com outro super administrador.");
  }
  if (target.anonymized) {
    throw new DomainError("already_erased", "Os dados desta pessoa já foram apagados.");
  }
}

function assertWord(typed: string, word: string) {
  if (typed.trim() !== word) {
    throw new DomainError("removal_not_confirmed", `Digite ${word} para confirmar.`);
  }
}

/** Make the person log in again: for someone who can still use the app. */
export function assertCanDrop(target: RemovalTarget): void {
  assertWho(target);
  if (target.banned) {
    throw new DomainError("already_banned", "Esta pessoa está banida e não consegue entrar.");
  }
}

export function assertCanBan(target: RemovalTarget, confirmation: string): void {
  assertWord(confirmation, BAN_CONFIRMATION);
  assertWho(target);
}

/** Erasing hands the open outings of the person to the next member; with nobody to take one over it is refused. */
export function assertCanErase(target: RemovalTarget, confirmation: string): void {
  assertWord(confirmation, ERASE_CONFIRMATION);
  assertWho(target);
  if (target.outingsWithoutSuccessor.length > 0) {
    throw new DomainError("owns_outing", `Esta pessoa é dona de ${target.outingsWithoutSuccessor.join(", ")} e não há outra pessoa com conta para assumir: encerre o rolê antes de limpar os dados.`);
  }
}
