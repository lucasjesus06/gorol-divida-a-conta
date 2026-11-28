"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/domain-error";
import { getRenderProfile } from "@/server/auth";
import { createOuting } from "@/server/outings";

/** On success the sheet flies the icon to the new outing and then opens it. */
export type CreateOutingState = { error?: string; outingId?: string };

export async function createOutingAction(_prevState: CreateOutingState, formData: FormData): Promise<CreateOutingState> {
  const profile = await getRenderProfile();

  let outingId: string;
  try {
    outingId = await createOuting(profile, {
      name: String(formData.get("name") ?? ""),
      kind: String(formData.get("kind") ?? ""),
      icon: { emoji: formData.get("iconEmoji") ?? "", color: formData.get("iconColor") ?? "", shine: formData.get("iconShine") ?? "" },
    });
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }

  revalidatePath("/");
  revalidatePath("/roles");
  return { outingId };
}
