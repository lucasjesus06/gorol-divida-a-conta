import "server-only";
import { eq } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { people } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";
import { pendingReleaseNote, releaseNoteById, type ReleaseNote } from "@/domain/release-notes";

/** The "Novidades" this person still has to see, if any. */
export async function getPendingReleaseNote(personId: string): Promise<ReleaseNote | null> {
  const [person] = await asService(() =>
    getDb().select({ lastSeen: people.lastSeenRelease, accountSince: people.accountApprovedAt }).from(people).where(eq(people.id, personId)),
  );
  if (!person) return null;
  return pendingReleaseNote(person.lastSeen, person.accountSince);
}

/** The person closed the note: it does not show again, on any device. Only notes the app knows are recorded. */
export async function markReleaseNoteSeen(personId: string, id: string): Promise<void> {
  if (!releaseNoteById(id)) {
    throw new DomainError("release_note_not_found", "Novidade não encontrada.");
  }
  await asService(() => getDb().update(people).set({ lastSeenRelease: id }).where(eq(people.id, personId)));
}
