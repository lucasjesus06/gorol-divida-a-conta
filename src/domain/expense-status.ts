export const expenseStatuses = ["active", "superseded", "voided"] as const;
export const expenseSplitMethods = ["equal", "exact", "itemized", "pending"] as const;
/** A payer request always carries a division: "pending" is only for an expense the owner or a payer notes first. */
export const payerRequestSplitMethods = ["equal", "exact", "itemized"] as const;
export type ExpenseSplitMethod = (typeof expenseSplitMethods)[number];
