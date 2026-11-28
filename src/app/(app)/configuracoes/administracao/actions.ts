"use server";

import { revalidatePath } from "next/cache";
import { DomainError } from "@/domain/domain-error";
import { banAccess, dropAccess, eraseData, liftBan, previewRemoval, type RemovalPreview } from "@/server/access-removal";
import { approveAccessRequest, createInvite, dismissInvite, rejectAccessRequest, revokeInvite } from "@/server/access";
import { isUuid } from "@/lib/uuid";
import { requireSuperAdmin } from "@/server/auth";

const ADMIN_PATH = "/configuracoes/administracao";

export type AdminActionState = { error?: string; invitePath?: string };

async function decide(work: (personId: string) => Promise<void>): Promise<AdminActionState> {
  const { personId } = await requireSuperAdmin();
  try {
    await work(personId);
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }
  revalidatePath(ADMIN_PATH);
  return {};
}

export async function approveRequestAction(_prevState: AdminActionState, formData: FormData) {
  return decide((personId) => approveAccessRequest(String(formData.get("id") ?? ""), personId));
}

export async function rejectRequestAction(_prevState: AdminActionState, formData: FormData) {
  return decide((personId) =>
    rejectAccessRequest(String(formData.get("id") ?? ""), personId, String(formData.get("note") ?? "")),
  );
}

export async function createInviteAction(): Promise<AdminActionState> {
  const { personId } = await requireSuperAdmin();
  const token = await createInvite(personId);
  revalidatePath(ADMIN_PATH);
  return { invitePath: `/convite/${token}` };
}

export async function revokeInviteAction(_prevState: AdminActionState, formData: FormData) {
  return decide((personId) => revokeInvite(personId, String(formData.get("id") ?? "")));
}

export async function dismissInviteAction(_prevState: AdminActionState, formData: FormData) {
  return decide(() => dismissInvite(String(formData.get("id") ?? "")));
}

function personIdFrom(formData: FormData) {
  const id = String(formData.get("personId") ?? "");
  if (!isUuid(id)) {
    throw new DomainError("person_not_found", "Pessoa não encontrada.");
  }
  return id;
}

export type RemovalPreviewState = { error?: string; preview?: RemovalPreview };

/** What stays open if this person is removed, to show before the admin chooses. */
export async function previewRemovalAction(_prevState: RemovalPreviewState, formData: FormData): Promise<RemovalPreviewState> {
  const { personId } = await requireSuperAdmin();
  try {
    return { preview: await previewRemoval(personId, personIdFrom(formData)) };
  } catch (error) {
    if (error instanceof DomainError) {
      return { error: error.message };
    }
    throw error;
  }
}

export async function dropAccessAction(_prevState: AdminActionState, formData: FormData) {
  return decide((adminId) => dropAccess(adminId, personIdFrom(formData)));
}

export async function banAccessAction(_prevState: AdminActionState, formData: FormData) {
  return decide((adminId) => banAccess(adminId, personIdFrom(formData), String(formData.get("confirmation") ?? "")));
}

export async function liftBanAction(_prevState: AdminActionState, formData: FormData) {
  return decide((adminId) => liftBan(adminId, personIdFrom(formData)));
}

export async function eraseDataAction(_prevState: AdminActionState, formData: FormData) {
  return decide((adminId) => eraseData(adminId, personIdFrom(formData), String(formData.get("confirmation") ?? "")));
}
