"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/domain-error";
import { isUuid } from "@/lib/uuid";
import { getRenderProfile } from "@/server/auth";
import { acceptInvite, declineInvite } from "@/server/invites";

export type InviteState = { error?: string };

async function answer(outingId: string, work: (personId: string) => Promise<void>): Promise<InviteState> {
  const profile = await getRenderProfile();
  if (!isUuid(outingId)) return { error: "Este convite foi cancelado por quem organiza o rolê." };
  try {
    await work(profile.personId);
  } catch (error) {
    if (error instanceof DomainError) return { error: error.message };
    throw error;
  }
  revalidatePath("/");
  return {};
}

/** Accepting goes straight into the outing. */
export async function acceptInviteAction(outingId: string): Promise<InviteState> {
  const result = await answer(outingId, (personId) => acceptInvite(personId, outingId));
  if (!result.error) redirect(`/roles/${outingId}`);
  return result;
}

export async function declineInviteAction(outingId: string): Promise<InviteState> {
  return answer(outingId, (personId) => declineInvite(personId, outingId));
}
