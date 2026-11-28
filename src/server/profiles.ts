import "server-only";
import { and, eq } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { files, people } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";
import { normalizeNickname } from "@/domain/person";

export type Profile = { personId: string; displayName: string; /** The person asked to delete the account: nothing else of the app is theirs to use. */ anonymized?: boolean; /** A super admin removed the access. */ accessRevoked?: boolean; /** Sessions older than this are no longer valid. */ sessionsValidAfter?: Date };

async function findProfile(userId: string): Promise<Profile | null> {
  const [profile] = await getDb()
    .select({ personId: people.id, displayName: people.displayName, anonymizedAt: people.anonymizedAt, accessRevokedAt: people.accessRevokedAt, sessionsValidAfter: people.sessionsValidAfter })
    .from(people)
    .where(eq(people.userId, userId))
    .limit(1);
  return profile ? { personId: profile.personId, displayName: profile.displayName, ...(profile.anonymizedAt ? { anonymized: true } : {}), ...(profile.accessRevokedAt ? { accessRevoked: true } : {}), ...(profile.sessionsValidAfter ? { sessionsValidAfter: profile.sessionsValidAfter } : {}) } : null;
}

async function loadProfileImpl(userId: string): Promise<Profile | null> {
  return findProfile(userId);
}

async function saveProfileImpl(userId: string, input: { displayName: string; phone: string }): Promise<Profile> {
  const existing = await findProfile(userId);
  if (existing) {
    return existing;
  }

  return getDb().transaction(async (tx) => {
    const [byPhone] = await tx
      .select({ id: people.id, userId: people.userId })
      .from(people)
      .where(eq(people.phone, input.phone))
      .for("update");

    if (byPhone?.userId) {
      throw new DomainError("phone_already_linked", "Este telefone já está vinculado a outra conta.");
    }

    if (byPhone) {
      await tx.update(people).set({ userId, displayName: input.displayName }).where(eq(people.id, byPhone.id));
      return { personId: byPhone.id, displayName: input.displayName };
    }

    const [created] = await tx
      .insert(people)
      .values({ userId, displayName: input.displayName, phone: input.phone })
      .returning({ personId: people.id, displayName: people.displayName });
    return created;
  });
}

export function loadProfile(...args: Parameters<typeof loadProfileImpl>) {
  return asService(() => loadProfileImpl(...args));
}

export function saveProfile(...args: Parameters<typeof saveProfileImpl>) {
  return asService(() => saveProfileImpl(...args));
}

export type ProfileDetails = { personId: string; displayName: string; nickname: string | null; phone: string };

/** What the person sees about themselves; the phone is shown only to them. */
export async function getMyProfileDetails(personId: string): Promise<ProfileDetails> {
  const [row] = await asService(() =>
    getDb().select({ displayName: people.displayName, nickname: people.nickname, phone: people.phone }).from(people).where(eq(people.id, personId)),
  );
  if (!row) {
    throw new DomainError("person_not_found", "Pessoa não encontrada.");
  }
  return { personId, ...row };
}

/** Empty text goes back to using the first name. */
export async function saveNickname(personId: string, value: string): Promise<void> {
  const nickname = normalizeNickname(value);
  await asService(() => getDb().update(people).set({ nickname }).where(eq(people.id, personId)));
}

/** What the optional part of the registration still lacks, to suggest completing it. */
export async function getProfileCompletion(personId: string): Promise<{ hasPhoto: boolean; hasNickname: boolean }> {
  const [[person], photo] = await Promise.all([
    asService(() => getDb().select({ nickname: people.nickname }).from(people).where(eq(people.id, personId))),
    asService(() =>
      getDb()
        .select({ id: files.id })
        .from(files)
        .where(and(eq(files.ownerId, personId), eq(files.kind, "profile_photo"), eq(files.status, "ready")))
        .limit(1),
    ),
  ]);
  return { hasPhoto: photo.length > 0, hasNickname: (person?.nickname ?? "") !== "" };
}
