import { DomainError } from "./domain-error";

export const ownershipTransferStatuses = ["pending", "accepted", "declined", "cancelled"] as const;
export type OwnershipTransferStatus = (typeof ownershipTransferStatuses)[number];

export type OfferInput = {
  /** The person offering is the current owner of the outing. */
  isOwner: boolean;
  outingActive: boolean;
  isSelf: boolean;
  /** The chosen person is confirmed in the outing and has not left it. */
  targetInOuting: boolean;
  targetHasAccount: boolean;
  /** Another offer of this outing still waits for an answer. */
  hasPendingOffer: boolean;
};

/** Handing an outing over is for its owner, to someone with an account who is in it, one offer at a time. */
export function assertCanOffer(input: OfferInput): void {
  if (!input.isOwner) {
    throw new DomainError("not_owner", "Só o dono do rolê pode passá-lo para outra pessoa.");
  }
  if (!input.outingActive) {
    throw new DomainError("outing_closed", "Este rolê já foi encerrado.");
  }
  if (input.isSelf) {
    throw new DomainError("cannot_offer_to_self", "Escolha outra pessoa.");
  }
  if (!input.targetInOuting) {
    throw new DomainError("person_not_in_outing", "A pessoa precisa estar no rolê.");
  }
  if (!input.targetHasAccount) {
    throw new DomainError("target_without_account", "Só uma pessoa com conta pode virar dona do rolê.");
  }
  if (input.hasPendingOffer) {
    throw new DomainError("offer_already_pending", "Já existe uma oferta esperando resposta. Cancele-a para fazer outra.");
  }
}

/** The offer can still be accepted only while both sides are what they were when it was made. */
export function assertCanAccept(input: { ownerStillOwner: boolean; targetStillInOuting: boolean; outingActive: boolean }): void {
  if (!input.outingActive) {
    throw new DomainError("outing_closed", "Este rolê já foi encerrado.");
  }
  if (!input.ownerStillOwner || !input.targetStillInOuting) {
    throw new DomainError("offer_outdated", "Esta oferta não vale mais: o rolê ou as pessoas mudaram.");
  }
}
