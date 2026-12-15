"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/domain-error";
import { isUuid } from "@/lib/uuid";
import { getRenderProfile } from "@/server/auth";
import { answerClosing, requestClosing } from "@/server/closing-votes";
import { closeOuting, deleteOuting, getRemovalPreview, leaveAsNotParticipant, leaveOuting, removeAsNotParticipant, removeParticipant } from "@/server/outing-lifecycle";
import { formatCents } from "@/domain/money";
import { answerOwnership, cancelOwnershipOffer, offerOwnership } from "@/server/ownership";
import { cancelInvite } from "@/server/invites";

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

/** The owner takes out someone added by mistake: their part goes to the others. */
export async function removeAsNotParticipantAction(outingId: string, targetId: string): Promise<LifecycleState> {
  return guarded(outingId, async (personId) => {
    if (!isUuid(targetId)) {
      throw new DomainError("participant_not_found", "Esta pessoa não está mais no rolê.");
    }
    await removeAsNotParticipant(personId, outingId, targetId);
  });
}

/** What the owner reads before removing someone, ready to show. */
export type RemovalChoices = {
  error?: string;
  /** "Foi adicionado por engano": null when the person took part, with the reason. */
  mistake?: { allowed: boolean; reason: string | null; shareText: string };
  /** "Remover mantendo as contas": the reason it is not possible, or what stays open between the people. */
  keeping?: { allowed: boolean; reason: string | null; staysOpen: string[] };
};

export async function removalChoicesAction(outingId: string, targetId: string): Promise<RemovalChoices> {
  const profile = await getRenderProfile();
  if (!isUuid(outingId) || !isUuid(targetId)) return { error: "Esta pessoa não está mais no rolê." };
  try {
    const preview = await getRemovalPreview(profile.personId, outingId, targetId);
    const [blocker] = preview.keepingAccounts.blockers;
    return {
      mistake: { allowed: preview.mistake.blocker === null, reason: preview.mistake.blocker, shareText: formatCents(preview.mistake.shareCents) },
      keeping: {
        allowed: !blocker,
        reason: blocker ? (blocker.code === "guest_open_balance" ? "Sem conta, com saldo em aberto: só sai depois de acertar as contas ou criar uma conta." : blocker.message) : null,
        staysOpen: preview.keepingAccounts.openWith.map((entry) => (entry.netCents < 0 ? `deve ${formatCents(-entry.netCents)} a ${entry.name}` : `${entry.name} deve ${formatCents(entry.netCents)} a esta pessoa`)),
      },
    };
  } catch (error) {
    if (error instanceof DomainError) return { error: error.message };
    throw error;
  }
}

/** The owner takes out someone who has not come in yet: the invite (or the free name) goes away. */
export async function cancelInviteAction(outingId: string, participantId: string): Promise<LifecycleState> {
  return guarded(outingId, async (personId) => {
    if (!isUuid(participantId)) {
      throw new DomainError("participant_not_found", "Esta pessoa não está mais no rolê.");
    }
    await cancelInvite(personId, outingId, participantId);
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

/** Deletes an outing that has nothing in it, once the owner typed the confirmation, and goes back to the list. */
export async function deleteOutingAction(_prevState: LifecycleState, formData: FormData): Promise<LifecycleState> {
  const outingId = String(formData.get("outingId") ?? "");
  const result = await guarded(outingId, (personId) => deleteOuting(personId, outingId, String(formData.get("confirmation") ?? "")));
  if (!result.error) {
    revalidatePath("/roles");
    redirect("/roles");
  }
  return result;
}
