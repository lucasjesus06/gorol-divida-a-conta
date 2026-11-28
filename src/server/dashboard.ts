import "server-only";
import { and, inArray, isNotNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { outingParticipants, outings } from "@/db/schema";
import { buildDashboard, type Dashboard, type DashboardPeriod } from "@/domain/dashboard";
import { loadLedger } from "./balances";

/**
 * The numbers of one person, from the outings they are in and nothing else: the reads go through the same
 * access rules as the rest of the app, and only payments the person is part of are analysed.
 */
export async function getDashboard(personId: string, period: DashboardPeriod, now = new Date()): Promise<Dashboard> {
  const ledger = await loadLedger(personId);
  const outingIds = [...ledger.outingNames.keys()];
  const [outingRows, participantRows] =
    outingIds.length === 0
      ? [[], []]
      : await Promise.all([
          getDb().select({ id: outings.id, name: outings.name, createdAt: outings.createdAt, closedAt: outings.closedAt }).from(outings).where(inArray(outings.id, outingIds)),
          getDb()
            .select({ outingId: outingParticipants.outingId, personId: outingParticipants.personId })
            .from(outingParticipants)
            .where(and(inArray(outingParticipants.outingId, outingIds), isNotNull(outingParticipants.confirmedAt))),
        ]);

  const participants = new Map<string, string[]>();
  for (const row of participantRows) {
    participants.set(row.outingId, [...(participants.get(row.outingId) ?? []), row.personId]);
  }

  return buildDashboard({ personId, expenses: ledger.expenses, payments: ledger.payments, outings: outingRows, participants, personNames: ledger.personNames }, period, now);
}
