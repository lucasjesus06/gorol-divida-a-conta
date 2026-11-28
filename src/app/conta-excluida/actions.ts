"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/domain-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { finishDeletion } from "@/server/account";
import { getProfile, requireAccount } from "@/server/auth";

export type FinishDeletionState = { error?: string };

/** Repeats the part of the deletion that did not finish: closing the login. */
export async function finishDeletionAction(): Promise<FinishDeletionState> {
  const identity = await requireAccount();
  const profile = await getProfile(identity.userId);
  if (!profile?.anonymized) {
    redirect("/");
  }
  try {
    await finishDeletion(profile.personId);
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }
  await (await createSupabaseServerClient()).auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login?conta=excluida");
}
