"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/domain-error";
import { getRenderProfile } from "@/server/auth";
import { markReleaseNoteSeen } from "@/server/release-notes";

/** The person closed "Novidades": it is recorded for them, so it does not show again on any device. */
export async function markReleaseNoteSeenAction(id: string): Promise<{ error?: string }> {
  const profile = await getRenderProfile();
  try {
    await markReleaseNoteSeen(profile.personId, id);
  } catch (error) {
    if (error instanceof DomainError) return { error: error.message };
    throw error;
  }
  revalidatePath("/");
  return {};
}
