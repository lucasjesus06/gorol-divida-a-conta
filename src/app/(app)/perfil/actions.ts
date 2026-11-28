"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/domain-error";
import { normalizeDisplayName } from "@/domain/person";
import { normalizePhone } from "@/domain/phone";
import { normalizePixKey, pixKeyTypes, type PixKeyType } from "@/domain/pix";
import { requireAccount } from "@/server/auth";
import { addPixKey, hasPixKey } from "@/server/pix";
import { saveProfile } from "@/server/profiles";

export type ProfileState = { error?: string };

export async function saveProfileAction(_prevState: ProfileState, formData: FormData): Promise<ProfileState> {
  const identity = await requireAccount();

  try {
    const displayName = normalizeDisplayName(String(formData.get("displayName") ?? ""));
    const phone = normalizePhone(String(formData.get("phone") ?? ""));

    // The Pix key is checked before anything is saved, so a typo does not leave a half-made registration.
    const type = String(formData.get("type") ?? "");
    if (!(pixKeyTypes as readonly string[]).includes(type)) {
      throw new DomainError("invalid_pix_key", "Escolha o tipo da chave Pix.");
    }
    const key = normalizePixKey(type as PixKeyType, String(formData.get("value") ?? ""));

    const profile = await saveProfile(identity.userId, { displayName, phone });
    if (!(await hasPixKey(profile.personId))) {
      await addPixKey(profile.personId, key);
    }
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }

  revalidatePath("/", "layout");
  redirect("/");
}
