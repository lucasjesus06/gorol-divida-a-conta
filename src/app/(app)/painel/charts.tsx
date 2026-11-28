import type { Bucket, RankedPerson } from "@/domain/dashboard";
import { formatCents } from "@/domain/money";

/** Bars drawn with plain boxes: a chart this simple does not need a library. */
export function BarChart({ buckets, format = formatCents, label }: { buckets: Bucket[]; format?: (cents: number) => string; label: string }) {
  const max = Math.max(...buckets.map((bucket) => bucket.cents), 0);
  if (max === 0) {
    return <p className="text-sm text-muted-foreground">Sem dados neste período.</p>;
  }
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="sr-only">{label}</figcaption>
      <ul className="flex h-40 items-end gap-1.5" aria-label={label}>
        {buckets.map((bucket) => (
          <li key={bucket.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${bucket.label}: ${format(bucket.cents)}`}>
            <span className="w-full rounded-t-md bg-primary" style={{ height: `${Math.max((bucket.cents / max) * 100, bucket.cents > 0 ? 3 : 0)}%` }} aria-hidden />
            <span className="sr-only">
              {bucket.label}: {format(bucket.cents)}
            </span>
          </li>
        ))}
      </ul>
      <ul className="flex gap-1.5 text-[10px] text-muted-foreground" aria-hidden>
        {buckets.map((bucket) => (
          <li key={bucket.label} className="min-w-0 flex-1 truncate text-center">
            {bucket.label}
          </li>
        ))}
      </ul>
    </figure>
  );
}

export function RankList({ people, format, empty }: { people: RankedPerson[]; format: (value: number) => string; empty: string }) {
  if (people.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }
  const max = Math.max(...people.map((person) => person.value));
  return (
    <ol className="flex flex-col gap-3">
      {people.map((person, index) => (
        <li key={person.personId} className="flex flex-col gap-1 text-sm">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate font-medium">
              {index + 1}. {person.name}
            </span>
            <span className="shrink-0 text-muted-foreground">{format(person.value)}</span>
          </span>
          <span className="h-1.5 rounded-full bg-muted" aria-hidden>
            <span className="block h-full rounded-full bg-primary" style={{ width: `${(person.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}
