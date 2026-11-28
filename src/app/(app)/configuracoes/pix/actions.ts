"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DomainError } from "@/domain/domain-error";
import { pixKeyTypes, type PixKeyType } from "@/domain/pix";
import { isUuid } from "@/lib/uuid";
import { requireAccount } from "@/server/auth";
import { addPixKey, hasPixKey, removePixKey, setDefaultPixKey } from "@/server/pix";
import { loadProfile } from "@/server/profiles";

export type PixState = { error?: string };

async function myPersonId() {
  const identity = await requireAccount();
  const profile = await loadProfile(identity.userId);
  if (!profile) {
    redirect("/perfil");
  }
  return profile.personId;
}

async function guarded(work: () => Promise<void>): Promise<PixState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }
  revalidatePath("/", "layout");
  return {};
}

export async function addPixKeyAction(_prevState: PixState, formData: FormData): Promise<PixState> {
  const personId = await myPersonId();
  const type = String(formData.get("type") ?? "");
  if (!(pixKeyTypes as readonly string[]).includes(type)) {
    return { error: "Escolha o tipo da chave Pix." };
  }
  const first = !(await hasPixKey(personId));
  const result = await guarded(() => addPixKey(personId, { type: type as PixKeyType, value: String(formData.get("value") ?? "") }));
  if (result.error) {
    return result;
  }
  // The first key is what the app was waiting for: the person goes on. Later ones stay on the list.
  if (first) {
    redirect("/");
  }
  return {};
}

function keyIdFrom(formData: FormData) {
  const id = String(formData.get("keyId") ?? "");
  if (!isUuid(id)) {
    throw new DomainError("pix_key_not_found", "Chave Pix não encontrada.");
  }
  return id;
}

export async function setDefaultPixKeyAction(_prevState: PixState, formData: FormData): Promise<PixState> {
  const personId = await myPersonId();
  return guarded(() => setDefaultPixKey(personId, keyIdFrom(formData)));
}

export async function removePixKeyAction(_prevState: PixState, formData: FormData): Promise<PixState> {
  const personId = await myPersonId();
  return guarded(() => removePixKey(personId, keyIdFrom(formData)));
}
