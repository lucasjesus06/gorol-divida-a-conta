import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { billItems, expenses } from "@/db/schema";

const MAX_HISTORY = 200;

/**
 * The item names this person typed before, in expenses and in the items of consumption bills, the most used first.
 * Only what they wrote themselves: the suggestion helps them keep their own way of writing, and shows nothing of anyone else.
 */
export async function listItemHistory(personId: string): Promise<string[]> {
  const [fromExpenses, fromBills] = await Promise.all([
    getDb()
      .select({ name: expenses.description, uses: sql<number>`count(*)` })
      .from(expenses)
      .where(and(eq(expenses.registeredBy, personId), eq(expenses.status, "active")))
      .groupBy(expenses.description)
      .orderBy(desc(sql`count(*)`))
      .limit(MAX_HISTORY),
    getDb()
      .select({ name: billItems.description, uses: sql<number>`count(*)` })
      .from(billItems)
      .where(eq(billItems.addedBy, personId))
      .groupBy(billItems.description)
      .orderBy(desc(sql`count(*)`))
      .limit(MAX_HISTORY),
  ]);

  const uses = new Map<string, { name: string; uses: number }>();
  for (const row of [...fromExpenses, ...fromBills]) {
    const key = row.name.trim().toLowerCase();
    const current = uses.get(key);
    uses.set(key, { name: current?.name ?? row.name.trim(), uses: (current?.uses ?? 0) + Number(row.uses) });
  }
  return [...uses.values()]
    .sort((a, b) => b.uses - a.uses)
    .slice(0, MAX_HISTORY)
    .map((entry) => entry.name);
}
