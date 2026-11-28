import type { Expense } from "./expense";
import type { Payment } from "./payment";

export const dashboardPeriods = ["30d", "3m", "12m", "year", "all"] as const;
export type DashboardPeriod = (typeof dashboardPeriods)[number];

export const periodLabels: Record<DashboardPeriod, string> = {
  "30d": "30 dias",
  "3m": "3 meses",
  "12m": "12 meses",
  year: "Este ano",
  all: "Tudo",
};

export function parsePeriod(value: unknown): DashboardPeriod {
  return dashboardPeriods.find((period) => period === value) ?? "3m";
}

const TIME_ZONE = "America/Sao_Paulo";
const DAY_MS = 86_400_000;
const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" });
const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** The calendar day of an instant in the app's time zone, so that a night expense does not land on the next day. */
function localDay(date: Date) {
  const found = Object.fromEntries(parts.formatToParts(date).map((part) => [part.type, part.value]));
  return { year: Number(found.year), month: Number(found.month), day: Number(found.day), weekday: WEEKDAY_INDEX[found.weekday] ?? 0 };
}

export type DashboardInput = {
  personId: string;
  expenses: Expense[];
  payments: Payment[];
  outings: { id: string; name: string; createdAt: Date; closedAt: Date | null }[];
  /** Confirmed participants of each outing the person is in, the person included. */
  participants: Map<string, string[]>;
  personNames: Map<string, string>;
};

export type Bucket = { label: string; cents: number };
export type RankedPerson = { personId: string; name: string; value: number };
export type WindowStat = { label: string; receivedCents: number; payments: number; averageDays: number | null };

export type Dashboard = {
  period: DashboardPeriod;
  spending: { buckets: Bucket[]; totalCents: number; previousCents: number | null };
  expenses: {
    count: number;
    averageCents: number;
    shareCents: number;
    paidCents: number;
    biggest: { description: string; outingName: string; cents: number }[];
  };
  outings: { count: number; active: number; closed: number; buckets: Bucket[]; averageCents: number; costliest: { outingId: string; name: string; cents: number }[] };
  /** People the person splits the most money with: the total of the expenses they were both in. */
  topSpending: RankedPerson[];
  /** People who were in the most outings with the person. */
  topEncounters: RankedPerson[];
  weekdays: Bucket[];
  payments: { receivedCents: number; paidCents: number; averageDaysToReceive: number | null; averageDaysToPay: number | null };
  bestDays: { windows: WindowStat[]; fastest: string | null; richest: string | null; enoughData: boolean };
};

function periodStart(period: DashboardPeriod, now: Date, earliest: Date | null): Date {
  const day = localDay(now);
  switch (period) {
    case "30d":
      return new Date(now.getTime() - 30 * DAY_MS);
    case "3m":
      return new Date(now.getTime() - 91 * DAY_MS);
    case "12m":
      return new Date(now.getTime() - 365 * DAY_MS);
    case "year":
      return new Date(Date.UTC(day.year, 0, 1, 3));
    case "all":
      return earliest ?? now;
  }
}

function bucketKey(date: Date, weekly: boolean, start: Date) {
  if (weekly) {
    return `s${Math.floor((date.getTime() - start.getTime()) / (7 * DAY_MS))}`;
  }
  const { year, month } = localDay(date);
  return `${year}-${String(month).padStart(2, "0")}`;
}

function monthLabel(key: string) {
  const [year, month] = key.split("-");
  return `${MONTHS[Number(month) - 1]}/${year.slice(2)}`;
}

/** The bars of a chart: every bucket from the start to now, including the empty ones, so that gaps show. */
function timeline(start: Date, now: Date, weekly: boolean, values: Map<string, number>): Bucket[] {
  const keys: string[] = [];
  if (weekly) {
    for (let index = 0; start.getTime() + index * 7 * DAY_MS <= now.getTime(); index++) keys.push(`s${index}`);
    return keys.map((key, index) => ({ label: `Sem ${index + 1}`, cents: values.get(key) ?? 0 }));
  }
  const first = localDay(start);
  const last = localDay(now);
  for (let year = first.year, month = first.month; year < last.year || (year === last.year && month <= last.month); ) {
    keys.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return keys.slice(-24).map((key) => ({ label: monthLabel(key), cents: values.get(key) ?? 0 }));
}

function average(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function topBy(values: Map<string, number>, names: Map<string, string>, limit: number): RankedPerson[] {
  return [...values]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([personId, value]) => ({ personId, name: names.get(personId) ?? "Pessoa removida", value }));
}

const WINDOWS = [
  { label: "Dias 1 a 10", from: 1, to: 10 },
  { label: "Dias 11 a 20", from: 11, to: 20 },
  { label: "Dias 21 a 31", from: 21, to: 31 },
] as const;
/** Fewer payments than this say nothing about a pattern. */
const MIN_PAYMENTS_FOR_PATTERN = 4;

/**
 * Days between the last expense the person paid in an outing and a payment that settled with them there: how long
 * the money took to arrive (or, from the debtor's side, to be sent). Payments with no such expense are left out.
 */
function daysAfterExpense(payment: Payment, paidByPerson: Map<string, Date[]>, anchor: string): number | null {
  const dates = paidByPerson.get(`${payment.outingId}:${anchor}`) ?? [];
  const before = dates.filter((date) => date.getTime() <= payment.declaredAt.getTime());
  if (before.length === 0) return null;
  const latest = Math.max(...before.map((date) => date.getTime()));
  return (payment.declaredAt.getTime() - latest) / DAY_MS;
}

export function buildDashboard(input: DashboardInput, period: DashboardPeriod, now: Date): Dashboard {
  const me = input.personId;
  const mine = input.expenses.filter((expense) => expense.status === "active" && expense.shares.has(me));
  const earliest = mine.length === 0 ? null : new Date(Math.min(...mine.map((expense) => expense.occurredAt.getTime())));
  const start = periodStart(period, now, earliest);
  const length = now.getTime() - start.getTime();
  const previousStart = new Date(start.getTime() - length);
  const weekly = period === "30d";
  const inside = (date: Date) => date.getTime() >= start.getTime() && date.getTime() <= now.getTime();

  const current = mine.filter((expense) => inside(expense.occurredAt));
  const share = (expense: Expense) => expense.shares.get(me) ?? 0;
  const outingName = new Map(input.outings.map((outing) => [outing.id, outing.name]));

  // spending
  const byBucket = new Map<string, number>();
  const byWeekday = new Map<number, number>();
  for (const expense of current) {
    const key = bucketKey(expense.occurredAt, weekly, start);
    byBucket.set(key, (byBucket.get(key) ?? 0) + share(expense));
    const weekday = localDay(expense.occurredAt).weekday;
    byWeekday.set(weekday, (byWeekday.get(weekday) ?? 0) + share(expense));
  }
  const totalCents = current.reduce((sum, expense) => sum + share(expense), 0);
  const previousCents =
    period === "all" ? null : mine.filter((expense) => expense.occurredAt.getTime() >= previousStart.getTime() && expense.occurredAt.getTime() < start.getTime()).reduce((sum, expense) => sum + share(expense), 0);

  // expenses
  const paidCents = current.reduce((sum, expense) => sum + expense.payers.filter((payer) => payer.participantId === me).reduce((inner, payer) => inner + payer.amountCents, 0), 0);
  const biggest = [...current]
    .sort((a, b) => share(b) - share(a))
    .slice(0, 5)
    .map((expense) => ({ description: expense.description, outingName: outingName.get(expense.outingId) ?? "", cents: share(expense) }));

  // outings
  const outingsInPeriod = input.outings.filter((outing) => outing.createdAt.getTime() <= now.getTime() && (outing.closedAt === null || outing.closedAt.getTime() >= start.getTime()));
  const created = input.outings.filter((outing) => inside(outing.createdAt));
  const byOuting = new Map<string, number>();
  for (const expense of current) byOuting.set(expense.outingId, (byOuting.get(expense.outingId) ?? 0) + share(expense));
  const createdBuckets = new Map<string, number>();
  for (const outing of created) {
    const key = bucketKey(outing.createdAt, weekly, start);
    createdBuckets.set(key, (createdBuckets.get(key) ?? 0) + 1);
  }

  // people
  const togetherCents = new Map<string, number>();
  for (const expense of current) {
    for (const other of expense.shares.keys()) {
      if (other !== me) togetherCents.set(other, (togetherCents.get(other) ?? 0) + expense.totalCents);
    }
  }
  const encounters = new Map<string, number>();
  for (const outing of outingsInPeriod) {
    for (const other of new Set(input.participants.get(outing.id) ?? [])) {
      if (other !== me) encounters.set(other, (encounters.get(other) ?? 0) + 1);
    }
  }

  // payments: only the ones the person is in, since the others are not theirs to analyse
  const live = (payment: Payment) => payment.status === "confirmed" || payment.status === "declared";
  const received = input.payments.filter((payment) => payment.toId === me && live(payment) && inside(payment.declaredAt));
  const sent = input.payments.filter((payment) => payment.fromId === me && live(payment) && inside(payment.declaredAt));
  const paidExpenses = new Map<string, Date[]>();
  for (const expense of input.expenses) {
    if (expense.status !== "active") continue;
    for (const payer of expense.payers) {
      const key = `${expense.outingId}:${payer.participantId}`;
      paidExpenses.set(key, [...(paidExpenses.get(key) ?? []), expense.occurredAt]);
    }
  }
  const receiveDelays = received.map((payment) => daysAfterExpense(payment, paidExpenses, me));
  const sendDelays = sent.map((payment) => daysAfterExpense(payment, paidExpenses, payment.toId));

  const windows: WindowStat[] = WINDOWS.map((window) => {
    const inWindow = received.filter((payment) => {
      const { day } = localDay(payment.declaredAt);
      return day >= window.from && day <= window.to;
    });
    const delays = inWindow.map((payment) => daysAfterExpense(payment, paidExpenses, me)).filter((value): value is number => value !== null);
    return { label: window.label, receivedCents: inWindow.reduce((sum, payment) => sum + payment.amountCents, 0), payments: inWindow.length, averageDays: average(delays) };
  });
  const enoughData = received.length >= MIN_PAYMENTS_FOR_PATTERN;
  const withDelay = windows.filter((window) => window.averageDays !== null && window.payments >= 2);
  const fastest = enoughData && withDelay.length > 0 ? withDelay.reduce((best, window) => (window.averageDays! < best.averageDays! ? window : best)).label : null;
  const richest = enoughData ? windows.reduce((best, window) => (window.receivedCents > best.receivedCents ? window : best)).label : null;

  return {
    period,
    spending: { buckets: timeline(start, now, weekly, byBucket), totalCents, previousCents },
    expenses: { count: current.length, averageCents: current.length === 0 ? 0 : Math.round(totalCents / current.length), shareCents: totalCents, paidCents, biggest },
    outings: {
      count: outingsInPeriod.length,
      active: outingsInPeriod.filter((outing) => outing.closedAt === null).length,
      closed: outingsInPeriod.filter((outing) => outing.closedAt !== null).length,
      buckets: timeline(start, now, weekly, createdBuckets),
      averageCents: byOuting.size === 0 ? 0 : Math.round(totalCents / byOuting.size),
      costliest: [...byOuting].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, cents]) => ({ outingId: id, name: outingName.get(id) ?? "", cents })),
    },
    topSpending: topBy(togetherCents, input.personNames, 5),
    topEncounters: topBy(encounters, input.personNames, 5),
    weekdays: WEEKDAYS.map((label, index) => ({ label, cents: byWeekday.get(index) ?? 0 })),
    payments: {
      receivedCents: received.reduce((sum, payment) => sum + payment.amountCents, 0),
      paidCents: sent.reduce((sum, payment) => sum + payment.amountCents, 0),
      averageDaysToReceive: average(receiveDelays.filter((value): value is number => value !== null)),
      averageDaysToPay: average(sendDelays.filter((value): value is number => value !== null)),
    },
    bestDays: { windows, fastest, richest, enoughData },
  };
}
