"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/domain-error";
import { getRenderProfile } from "@/server/auth";
import { createOuting } from "@/server/outings";

export type NoteOutingResult = { outingId: string } | { error: string };

/** Opens a one-off outing for a note that has no outing to go to yet. The note itself is read on the bill screen. */
export async function createOutingForNoteAction(name: string): Promise<NoteOutingResult> {
  const profile = await getRenderProfile();
  try {
    const outingId = await createOuting(profile, { name, kind: "event" });
    revalidatePath("/");
    revalidatePath("/roles");
    return { outingId };
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }
}
