import { DomainError } from "./domain-error";

/** keep: the access is taken away and the data stays. erase: the personal data is erased too. restore: the access comes back. */
export const accessRemovalActions = ["keep", "erase", "restore"] as const;
export type AccessRemovalAction = (typeof accessRemovalActions)[number];

/** The word the admin types to confirm. */
export const REMOVE_CONFIRMATION = "REMOVER";

export type RemovalTarget = {
  isSelf: boolean;
  isSuperAdmin: boolean;
  alreadyRevoked: boolean;
  anonymized: boolean;
  /** Names of the open outings the person owns. */
  ownedActiveOutings: string[];
};

/** Who may be removed, and in which way. Erasing is never done for the owner of an open outing: it would leave the outing with nobody to run it. */
export function assertCanRemove(target: RemovalTarget, mode: "keep" | "erase", confirmation: string): void {
  if (confirmation.trim() !== REMOVE_CONFIRMATION) {
    throw new DomainError("removal_not_confirmed", `Digite ${REMOVE_CONFIRMATION} para confirmar.`);
  }
  if (target.isSelf) {
    throw new DomainError("cannot_remove_self", "Você não pode remover o seu próprio acesso por aqui.");
  }
  if (target.isSuperAdmin) {
    throw new DomainError("cannot_remove_super_admin", "Não dá para remover o acesso de outro super administrador.");
  }
  if (target.anonymized) {
    throw new DomainError("already_erased", "Os dados desta pessoa já foram apagados.");
  }
  if (mode === "erase" && target.ownedActiveOutings.length > 0) {
    throw new DomainError("owns_outing", `Esta pessoa é dona de ${target.ownedActiveOutings.join(", ")}: o rolê precisa ser encerrado antes de apagar os dados.`);
  }
}

export function assertCanRestore(target: Pick<RemovalTarget, "alreadyRevoked" | "anonymized">): void {
  if (target.anonymized) {
    throw new DomainError("already_erased", "Os dados desta pessoa foram apagados: não há acesso a restaurar.");
  }
  if (!target.alreadyRevoked) {
    throw new DomainError("not_revoked", "O acesso desta pessoa não está removido.");
  }
}
