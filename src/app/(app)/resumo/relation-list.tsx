"use client";

import Link from "next/link";
import { Avatar } from "@/components/common/Avatar";
import { GrowInView } from "@/components/dashboard/charts";
import { formatCents } from "@/domain/money";

type Row = { otherId: string; name: string; net: number; insideOuting: boolean; /** "Pessoa removida": nothing to pay through the app. */ removed: boolean };

/** Person by person, with one bar around zero: you owe to the left, owed to you to the right. */
export function RelationList({ rows }: { rows: Row[] }) {
  const max = Math.max(...rows.map((row) => Math.abs(row.net)), 1);
  return (
    <GrowInView>
      <ul className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <li key={row.otherId}>
            <Link href={`/resumo/${row.otherId}`} className="card-surface flex flex-col gap-2.5 p-4" aria-label={`${row.name}: ${row.net < 0 ? "você deve" : row.net > 0 ? "deve a você" : "em dia"} ${formatCents(Math.abs(row.net))}`}>
              <span className="flex items-center gap-3">
                <Avatar name={row.name} size="sm" className="ring-0" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">{row.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {row.net < 0 ? "Você deve" : row.net > 0 ? "Deve a você" : "Em dia"}
                    {row.removed ? " · não dá para pagar pelo app" : row.insideOuting ? " · dentro do rolê" : ""}
                  </span>
                </span>
                <span className="font-bold tabular-nums">{formatCents(Math.abs(row.net))}</span>
              </span>
              <span aria-hidden className="diverge">
                {row.net < 0 && <i className="diverge-left" style={{ ["--v" as string]: (Math.abs(row.net) / max).toFixed(4), ["--i" as string]: index }} />}
                {row.net > 0 && <i className="diverge-right" style={{ ["--v" as string]: (row.net / max).toFixed(4), ["--i" as string]: index }} />}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </GrowInView>
  );
}
