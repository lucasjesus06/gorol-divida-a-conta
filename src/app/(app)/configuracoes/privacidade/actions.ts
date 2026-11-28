"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/domain-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteAccount } from "@/server/account";
import { getRenderProfile } from "@/server/auth";
import { restoreRemindersConsent, withdrawRemindersConsent } from "@/server/terms";

export async function withdrawRemindersAction() {
  const profile = await getRenderProfile();
  await withdrawRemindersConsent(profile.personId);
  revalidatePath("/configuracoes/privacidade");
}

export async function restoreRemindersAction() {
  const profile = await getRenderProfile();
  await restoreRemindersConsent(profile.personId);
  revalidatePath("/configuracoes/privacidade");
}

export type DeleteAccountState = { error?: string };

/** Deletes the account of whoever is logged in, once they typed the word. The person is then taken to the login. */
export async function deleteAccountAction(_prevState: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> {
  const profile = await getRenderProfile();
  try {
    await deleteAccount(profile.personId, String(formData.get("confirmation") ?? ""));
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
