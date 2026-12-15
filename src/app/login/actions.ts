"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/domain/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasPendingAccessRequest } from "@/server/access";
import { isBanned } from "@/server/bans";

/**
 * `sentAt` is set when the code was asked for and the person goes on to type it. `missing` tells, before any
 * e-mail is sent, that the address has no access: "pending" when the request still waits for approval.
 */
export type SendCodeState = { email?: string; sentAt?: number; missing?: "pending" | "none"; error?: string };
/** On success the page plays the dive and then goes to `next`; the guards of src/server/auth.ts decide from there. */
export type VerifyCodeState = { error?: string; next?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UNAVAILABLE = "O serviço de login não está respondendo agora. Tente de novo em alguns minutos.";

/** The login service is down or unreachable (paused, network, 5xx), as opposed to a refusal about this person. */
function isOutage(error: { status?: number; name?: string }): boolean {
  return error.name === "AuthRetryableFetchError" || error.status === 0 || (error.status ?? 0) >= 500;
}

export async function sendCode(_prevState: SendCodeState, formData: FormData): Promise<SendCodeState> {
  try {
    return await requestCode(formData);
  } catch {
    // The database or the login service did not answer: the form says so, instead of the page falling over.
    return { error: UNAVAILABLE };
  }
}

async function requestCode(formData: FormData): Promise<SendCodeState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) {
    return { error: "Informe um e-mail válido." };
  }

  if (await isBanned({ email })) {
    return { error: "Este e-mail não pode ter acesso ao GoRolê." };
  }

  // Someone who asked for access and waits for the answer has no account yet: no e-mail would ever come.
  if (await hasPendingAccessRequest(email)) {
    return { email, missing: "pending" };
  }

  const resend = formData.get("resend") === "1";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });

  if (error && isOutage(error)) {
    return { error: UNAVAILABLE };
  }
  if (error?.status === 429) {
    return resend ? { email, sentAt: Date.now(), error: "Aguarde um pouco antes de pedir outro código." } : { error: "Muitas tentativas. Aguarde um pouco e tente de novo." };
  }
  // With sign-up turned off the provider refuses an address that has no account, and that is told here instead of sending nothing.
  if (error && (error.code === "otp_disabled" || /signups not allowed/i.test(error.message))) {
    return { email, missing: "none" };
  }
  return { email, sentAt: Date.now() };
}

export async function verifyCode(_prevState: VerifyCodeState, formData: FormData): Promise<VerifyCodeState> {
  try {
    return await confirmCode(formData);
  } catch {
    return { error: UNAVAILABLE };
  }
}

async function confirmCode(formData: FormData): Promise<VerifyCodeState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const token = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!EMAIL.test(email) || !/^\d{6,10}$/.test(token)) {
    return { error: "Informe o código que chegou no e-mail." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error && isOutage(error)) {
    return { error: UNAVAILABLE };
  }
  if (error) {
    return { error: "Código inválido ou vencido." };
  }

  revalidatePath("/", "layout");
  return { next: safeNextPath(formData.get("next")) };
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
