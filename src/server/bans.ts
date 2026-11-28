import "server-only";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { accessBans, people } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";

type Contact = { email?: string; phone?: string };

async function activeBansFor(contact: Contact) {
  const conditions = [
    ...(contact.email ? [and(eq(accessBans.kind, "email"), eq(accessBans.value, contact.email.trim().toLowerCase()))] : []),
    ...(contact.phone ? [and(eq(accessBans.kind, "phone"), eq(accessBans.value, contact.phone))] : []),
  ];
  if (conditions.length === 0) return [];
  return asService(() => getDb().select({ id: accessBans.id }).from(accessBans).where(and(isNull(accessBans.liftedAt), or(...conditions))));
}

/** Whether this e-mail or phone was banned: a banned contact cannot register, ask for access or log in. */
export async function isBanned(contact: Contact): Promise<boolean> {
  return (await activeBansFor(contact)).length > 0;
}

export async function assertNotBanned(contact: Contact): Promise<void> {
  if (await isBanned(contact)) {
    throw new DomainError("contact_banned", "Este contato não pode ter acesso ao GoRolê.");
  }
}

/** Bans the e-mail and the phone of a person, so that neither can be used to come back. Repeating it changes nothing. */
export async function addBans(personId: string, createdBy: string, contact: Contact): Promise<void> {
  const rows = [
    ...(contact.email ? [{ kind: "email" as const, value: contact.email.trim().toLowerCase() }] : []),
    ...(contact.phone ? [{ kind: "phone" as const, value: contact.phone }] : []),
  ];
  if (rows.length === 0) return;
  await asService(() =>
    getDb()
      .insert(accessBans)
      .values(rows.map((row) => ({ ...row, personId, createdBy })))
      .onConflictDoNothing(),
  );
}

/** Lifts every ban of the person. Returns how many were lifted. */
export async function liftBans(personId: string, liftedBy: string): Promise<number> {
  const lifted = await asService(() =>
    getDb()
      .update(accessBans)
      .set({ liftedAt: sql`now()`, liftedBy })
      .where(and(eq(accessBans.personId, personId), isNull(accessBans.liftedAt)))
      .returning({ id: accessBans.id }),
  );
  return lifted.length;
}

export type BannedPerson = { personId: string; name: string; contacts: { kind: "email" | "phone"; value: string }[]; since: Date };

/** The people with an active ban, with the contacts that stay blocked. */
export async function listBannedPeople(): Promise<BannedPerson[]> {
  const rows = await asService(() =>
    getDb()
      .select({ personId: accessBans.personId, name: people.displayName, kind: accessBans.kind, value: accessBans.value, createdAt: accessBans.createdAt })
      .from(accessBans)
      .innerJoin(people, eq(people.id, accessBans.personId))
      .where(isNull(accessBans.liftedAt))
      .orderBy(asc(accessBans.createdAt)),
  );
  const grouped = new Map<string, BannedPerson>();
  for (const row of rows) {
    const entry = grouped.get(row.personId) ?? { personId: row.personId, name: row.name, contacts: [], since: row.createdAt };
    entry.contacts.push({ kind: row.kind, value: row.value });
    grouped.set(row.personId, entry);
  }
  return [...grouped.values()];
}

