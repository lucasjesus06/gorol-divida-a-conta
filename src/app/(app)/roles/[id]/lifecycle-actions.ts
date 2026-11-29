"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/domain-error";
import { isUuid } from "@/lib/uuid";
import { getRenderProfile } from "@/server/auth";
import { answerClosing, requestClosing } from "@/server/closing-votes";
import { closeOuting, leaveAsNotParticipant, leaveOuting, removeParticipant } from "@/server/outing-lifecycle";
import { answerOwnership, cancelOwnershipOffer, offerOwnership } from "@/server/ownership";

export type LifecycleState = { error?: string };

async function guarded(outingId: string, work: (personId: string) => Promise<void>): Promise<LifecycleState> {
  const profile = await getRenderProfile();
  if (!isUuid(outingId)) {
    return { error: "Rolê não encontrado." };
  }
  try {
    await work(profile.personId);
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }
  revalidatePath(`/roles/${outingId}`);
  return {};
}

export async function closeOutingAction(outingId: string): Promise<LifecycleState> {
  return guarded(outingId, (personId) => closeOuting(personId, outingId));
}

export async function removeParticipantAction(outingId: string, targetId: string): Promise<LifecycleState> {
  return guarded(outingId, async (personId) => {
    if (!isUuid(targetId)) {
      throw new DomainError("participant_not_found", "Esta pessoa não está mais no rolê.");
    }
    await removeParticipant(personId, outingId, targetId);
  });
}

export async function leaveOutingAction(outingId: string): Promise<LifecycleState> {
  const result = await guarded(outingId, (personId) => leaveOuting(personId, outingId));
  if (!result.error) {
    revalidatePath("/roles");
    redirect("/roles");
  }
  return result;
}

/** "Não reconheço este rolê": leaves and the others take on the person's part. */
export async function leaveAsNotParticipantAction(outingId: string): Promise<LifecycleState> {
  const result = await guarded(outingId, (personId) => leaveAsNotParticipant(personId, outingId));
  if (!result.error) {
    revalidatePath("/roles");
    redirect("/roles");
  }
  return result;
}

export async function requestClosingAction(outingId: string): Promise<LifecycleState> {
  return guarded(outingId, async (personId) => {
    await requestClosing(personId, outingId);
  });
}

export async function answerClosingAction(outingId: string, accept: boolean): Promise<LifecycleState> {
  return guarded(outingId, (personId) => answerClosing(personId, outingId, accept));
}

function personOrOfferId(value: string) {
  if (!isUuid(value)) {
    throw new DomainError("offer_not_found", "Esta oferta não existe mais.");
  }
  return value;
}

export async function offerOwnershipAction(outingId: string, toId: string): Promise<LifecycleState> {
  return guarded(outingId, (personId) => offerOwnership(personId, outingId, personOrOfferId(toId)));
}

export async function cancelOwnershipAction(outingId: string, transferId: string): Promise<LifecycleState> {
  return guarded(outingId, (personId) => cancelOwnershipOffer(personId, outingId, personOrOfferId(transferId)));
}

export async function answerOwnershipAction(outingId: string, transferId: string, accept: boolean): Promise<LifecycleState> {
  return guarded(outingId, (personId) => answerOwnership(personId, outingId, personOrOfferId(transferId), accept));
}
