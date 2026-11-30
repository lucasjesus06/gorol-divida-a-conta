import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { notifications, outingParticipants, people } from "@/db/schema";
import { normalizePhone } from "@/domain/phone";
import { addParticipant } from "@/server/outings";

/**
 * Adds someone to the outing and, when they have an account, takes the invite as accepted, keeping the name the owner
 * typed and sending no notice: what most tests need to start from people who are in the outing.
 */
export async function addAndJoin(ownerId: string, outingId: string, input: { name: string; phone: string }) {
  await addParticipant(ownerId, outingId, input);
  const [person] = await getDb().select({ id: people.id }).from(people).where(eq(people.phone, normalizePhone(input.phone)));
  if (!person) return;
  await getDb()
    .update(outingParticipants)
    .set({ confirmedAt: new Date(), inviteStatus: "accepted" })
    .where(and(eq(outingParticipants.outingId, outingId), eq(outingParticipants.personId, person.id), eq(outingParticipants.inviteStatus, "pending")));
  await getDb().delete(notifications).where(and(eq(notifications.personId, person.id), eq(notifications.kind, "outing_invited")));
}
