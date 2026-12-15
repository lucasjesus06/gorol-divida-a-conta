import { DomainError } from "./domain-error";

const TIME_ZONE = "America/Sao_Paulo";
const DAY_MS = 86_400_000;

/** The calendar day (yyyy-mm-dd) of an instant in the app's time zone. */
function dayOf(date: Date): string {
  return date.toLocaleDateString("sv-SE", { timeZone: TIME_ZONE });
}

/**
 * An expense is something already paid, so it cannot be dated later than tomorrow: today covers the late hours and the
 * time zone, and tomorrow covers someone who is a little ahead. A date further on is almost always a typo in the year.
 */
export function assertExpenseDateAllowed(occurredAt: Date, now: Date = new Date()): void {
  const latest = dayOf(new Date(now.getTime() + DAY_MS));
  if (dayOf(occurredAt) > latest) {
    throw new DomainError("expense_date_in_future", "A data da despesa não pode ser depois de amanhã. Confira o dia e o ano.");
  }
}
