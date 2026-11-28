import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { bindRequestPerson } from "@/db/client";
import { identityFromClaims, type Identity } from "@/domain/identity";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSuperAdmin } from "./access";
import { hasPixKey } from "./pix";
import { hasAcceptedTerms } from "./terms";
import { loadProfile, type Profile } from "./profiles";

// Each of these is asked by several parts of the same page (the menu, the gate, the page itself),
// so the answer is kept for the request instead of going to the session and the database again.
export const getIdentity = cache(async (): Promise<Identity | null> => {
  await connection();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  return identityFromClaims(data?.claims);
});

export const getProfile = cache((userId: string): Promise<Profile | null> => loadProfile(userId));
const acceptedTerms = cache((personId: string): Promise<boolean> => hasAcceptedTerms(personId));
const hasPix = cache((personId: string): Promise<boolean> => hasPixKey(personId));

export async function requireIdentity(): Promise<Identity> {
  const identity = await getIdentity();
  if (!identity) {
    redirect("/login");
  }
  return identity;
}

export async function requireAccount(): Promise<Extract<Identity, { kind: "account" }>> {
  const identity = await requireIdentity();
  if (identity.kind !== "account") {
    redirect("/login");
  }
  return identity;
}

export async function requireSuperAdmin(): Promise<{ userId: string; personId: string }> {
  const { identity, profile } = await requireReadyAccount();
  if (!(await isSuperAdmin(identity.userId))) {
    notFound();
  }
  return { userId: identity.userId, personId: profile.personId };
}

/** True when the session was started before the admin made the person log in again. */
function sessionIsStale(identity: Identity, profile: Profile): boolean {
  return identity.kind === "account" && identity.issuedAt !== undefined && profile.sessionsValidAfter !== undefined && identity.issuedAt * 1000 < profile.sessionsValidAfter.getTime();
}

/**
 * True when the person may use the app: guests always, accounts only after the profile, the terms
 * and the Pix key are done. Until then the menu is not shown and nothing else is reachable.
 */
export const isOnboarded = cache(async (): Promise<boolean> => {
  const identity = await getIdentity();
  if (!identity) {
    return false;
  }
  if (identity.kind !== "account") {
    return true;
  }
  const profile = await getProfile(identity.userId);
  if (!profile || profile.anonymized || profile.accessRevoked || sessionIsStale(identity, profile)) {
    return false;
  }
  const [terms, pix] = await Promise.all([acceptedTerms(profile.personId), hasPix(profile.personId)]);
  return terms && pix;
});

/** An account with the profile, the terms and the Pix key done; anyone else is sent to finish them first. */
export async function requireReadyAccount(): Promise<{ identity: Extract<Identity, { kind: "account" }>; profile: Profile }> {
  const identity = await requireAccount();
  const profile = await getProfile(identity.userId);
  if (!profile) {
    redirect("/perfil");
  }
  if (profile.anonymized) {
    redirect("/conta-excluida");
  }
  if (profile.accessRevoked) {
    redirect("/acesso-removido");
  }
  if (sessionIsStale(identity, profile)) {
    redirect("/sair");
  }
  const [terms, pix] = await Promise.all([acceptedTerms(profile.personId), hasPix(profile.personId)]);
  if (!terms) {
    redirect("/termos");
  }
  if (!pix) {
    redirect("/configuracoes/pix");
  }
  return { identity, profile };
}

async function currentProfile(): Promise<Profile> {
  const identity = await requireIdentity();
  const profile = await getProfile(identity.userId);
  if (!profile) {
    redirect(identity.kind === "account" ? "/perfil" : "/aguardando");
  }
  if (profile.anonymized) {
    redirect("/conta-excluida");
  }
  if (profile.accessRevoked) {
    redirect("/acesso-removido");
  }
  if (sessionIsStale(identity, profile)) {
    redirect("/sair");
  }
  if (identity.kind === "account") {
    const [terms, pix] = await Promise.all([acceptedTerms(profile.personId), hasPix(profile.personId)]);
    if (!terms) {
      redirect("/termos");
    }
    if (!pix) {
      redirect("/configuracoes/pix");
    }
  }
  await bindRequestPerson(profile.personId);
  return profile;
}

export const getRenderProfile = cache(currentProfile);
