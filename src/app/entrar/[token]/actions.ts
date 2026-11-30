"use server";

import { redirect } from "next/navigation";
import { DomainError } from "@/domain/domain-error";
import { isUuid } from "@/lib/uuid";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getIdentity, getProfile } from "@/server/auth";
import { chooseOutingName, confirmByLink, joinWithAccount, type LinkConfirmation } from "@/server/join";

export type JoinState = { error?: string; confirmed?: LinkConfirmation };

async function guestUserId() {
  const identity = await getIdentity();
  if (identity?.kind === "account") {
    throw new DomainError("already_account", "Você já está logado com uma conta: entre pelo botão desta tela.");
  }
  if (identity) {
    return identity.userId;
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) {
    throw new Error(`Não foi possível criar a sessão de convidado: ${error?.message ?? "sem resposta"}`);
  }
  return data.user.id;
}

/** Picks the name and confirms the phone: a guest is in at once; an account holder is asked to log in. */
export async function joinAction(_prevState: JoinState, formData: FormData): Promise<JoinState> {
  try {
    const userId = await guestUserId();
    const confirmed = await confirmByLink(String(formData.get("token") ?? ""), userId, {
      participantId: String(formData.get("participantId") ?? ""),
      phone: String(formData.get("phone") ?? ""),
    });
    return { confirmed };
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }
}

/** The guest who just came in says how they want to be called, and goes to the outing. */
export async function chooseNameAction(_prevState: JoinState, formData: FormData): Promise<JoinState> {
  const outingId = String(formData.get("outingId") ?? "");
  try {
    const identity = await getIdentity();
    if (!identity || identity.kind !== "guest" || !isUuid(outingId)) {
      throw new DomainError("outing_not_found", "Rolê não encontrado.");
    }
    await chooseOutingName(identity.userId, outingId, String(formData.get("name") ?? ""));
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }
  redirect(`/roles/${outingId}`);
}

/** Someone logged in with an account enters through the link: the invite is accepted. */
export async function joinWithAccountAction(_prevState: JoinState, formData: FormData): Promise<JoinState> {
  let outingId: string;
  try {
    const identity = await getIdentity();
    const profile = identity?.kind === "account" ? await getProfile(identity.userId) : null;
    if (!profile) {
      throw new DomainError("not_on_list", "Entre na sua conta para continuar.");
    }
    ({ outingId } = await joinWithAccount(String(formData.get("token") ?? ""), profile.personId));
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }
  redirect(`/roles/${outingId}`);
}
