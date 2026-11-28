import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { dashboardPeriods, parsePeriod, periodLabels, type Dashboard } from "@/domain/dashboard";
import { formatCents } from "@/domain/money";
import { cn } from "@/lib/utils";
import { getRenderProfile } from "@/server/auth";
import { getDashboard } from "@/server/dashboard";
import { BarChart, RankList } from "./charts";

export const metadata: Metadata = {
  title: "Painel · GoRolê",
};

const days = (value: number | null) => (value === null ? "sem dados" : value < 1 ? "menos de 1 dia" : `${value.toFixed(1).replace(".", ",")} dias`);
const times = (value: number) => `${value} ${value === 1 ? "rolê" : "rolês"}`;

function Card({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
  return (
    <section className="card-surface flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-base font-bold">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="text-xl font-extrabold tracking-tight">{value}</span>
    </div>
  );
}

function comparison(dashboard: Dashboard) {
  const { totalCents, previousCents } = dashboard.spending;
  if (previousCents === null) return null;
  if (previousCents === 0) return totalCents === 0 ? "Sem gastos nos dois períodos." : "Sem gastos no período anterior para comparar.";
  const change = Math.round(((totalCents - previousCents) / previousCents) * 100);
  return change === 0 ? "Igual ao período anterior." : `${Math.abs(change)}% ${change > 0 ? "a mais" : "a menos"} que no período anterior (${formatCents(previousCents)}).`;
}

function BestDays({ dashboard }: { dashboard: Dashboard }) {
  const { bestDays } = dashboard;
  if (!bestDays.enoughData) {
    return <p className="text-sm text-muted-foreground">Ainda há poucos pagamentos recebidos neste período para mostrar um padrão. Quando houver, aparece aqui em que época do mês o dinheiro chega mais rápido.</p>;
  }
  return (
    <div className="flex flex-col gap-3 text-sm">
      {bestDays.fastest && (
        <p>
          Você costuma receber <span className="font-semibold">mais rápido</span> quando o rolê é nos <span className="font-semibold text-primary-glow">{bestDays.fastest.toLowerCase()}</span> do mês.
        </p>
      )}
      {bestDays.richest && (
        <p>
          É nos <span className="font-semibold text-primary-glow">{bestDays.richest.toLowerCase()}</span> que <span className="font-semibold">mais dinheiro entra</span>: um bom momento para marcar e cobrar.
        </p>
      )}
      <ul className="flex flex-col gap-1.5 text-muted-foreground">
        {bestDays.windows.map((window) => (
          <li key={window.label} className="flex justify-between gap-3">
            <span>{window.label}</span>
            <span>
              {formatCents(window.receivedCents)} · {window.payments} pgto · {days(window.averageDays)}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">Baseado nos pagamentos que você recebeu, contando os dias desde a última despesa que você pagou no mesmo rolê.</p>
    </div>
  );
}

async function DashboardContent({ searchParams }: Pick<PageProps<"/painel">, "searchParams">) {
  const period = parsePeriod((await searchParams).periodo);
  const profile = await getRenderProfile();
  const dashboard = await getDashboard(profile.personId, period);
  const compared = comparison(dashboard);
  const empty = dashboard.expenses.count === 0 && dashboard.outings.count === 0;

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Período" className="flex gap-2 overflow-x-auto pb-1">
        {dashboardPeriods.map((option) => (
          <Link
            key={option}
            href={`/painel?periodo=${option}`}
            aria-current={option === period ? "true" : undefined}
            className={cn("shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors", option === period ? "border-primary bg-primary/15" : "border-border text-muted-foreground hover:bg-accent")}
          >
            {periodLabels[option]}
          </Link>
        ))}
      </nav>

      {empty && <p className="card-surface p-5 text-sm text-muted-foreground">Ainda não há rolês nem despesas neste período. Quando houver, os números aparecem aqui.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Gastos no período" hint="A sua parte nas despesas.">
          <Figure label="Total" value={formatCents(dashboard.spending.totalCents)} />
          {compared && <p className="text-xs text-muted-foreground">{compared}</p>}
          <BarChart buckets={dashboard.spending.buckets} label="Gastos por período" />
        </Card>

        <Card title="Despesas">
          <div className="grid grid-cols-2 gap-3">
            <Figure label="Quantidade" value={String(dashboard.expenses.count)} />
            <Figure label="Média" value={formatCents(dashboard.expenses.averageCents)} />
            <Figure label="Você pagou" value={formatCents(dashboard.expenses.paidCents)} />
            <Figure label="Sua parte" value={formatCents(dashboard.expenses.shareCents)} />
          </div>
          {dashboard.expenses.paidCents > dashboard.expenses.shareCents && (
            <p className="text-xs text-muted-foreground">Você adiantou {formatCents(dashboard.expenses.paidCents - dashboard.expenses.shareCents)} pelos outros.</p>
          )}
          {dashboard.expenses.biggest.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-sm">
              {dashboard.expenses.biggest.map((item, index) => (
                <li key={`${item.description}-${index}`} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {item.description} <span className="text-muted-foreground">· {item.outingName}</span>
                  </span>
                  <span className="shrink-0 font-medium">{formatCents(item.cents)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Rolês no período" hint="Rolês que tiveram atividade no período.">
          <div className="grid grid-cols-3 gap-3">
            <Figure label="Total" value={String(dashboard.outings.count)} />
            <Figure label="Abertos" value={String(dashboard.outings.active)} />
            <Figure label="Encerrados" value={String(dashboard.outings.closed)} />
          </div>
          <p className="text-xs text-muted-foreground">Gasto médio por rolê: {formatCents(dashboard.outings.averageCents)}.</p>
          <BarChart buckets={dashboard.outings.buckets} format={(count) => times(count)} label="Rolês criados por período" />
          {dashboard.outings.costliest.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-sm">
              <li className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Mais caros</li>
              {dashboard.outings.costliest.map((outing) => (
                <li key={outing.name} className="flex justify-between gap-3">
                  <span className="truncate">{outing.name}</span>
                  <span className="shrink-0 font-medium">{formatCents(outing.cents)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Com quem você mais divide gastos" hint="Total das despesas em que vocês dois estavam.">
          <RankList people={dashboard.topSpending} format={formatCents} empty="Nenhuma despesa dividida neste período." />
        </Card>

        <Card title="Com quem você mais se encontra" hint="Pessoas que estiveram em mais rolês com você.">
          <RankList people={dashboard.topEncounters} format={times} empty="Nenhum rolê com outras pessoas neste período." />
        </Card>

        <Card title="Quando você gasta mais" hint="A sua parte, por dia da semana.">
          <BarChart buckets={dashboard.weekdays} label="Gastos por dia da semana" />
        </Card>

        <Card title="Pagamentos">
          <div className="grid grid-cols-2 gap-3">
            <Figure label="Recebeu" value={formatCents(dashboard.payments.receivedCents)} />
            <Figure label="Pagou" value={formatCents(dashboard.payments.paidCents)} />
            <Figure label="Te pagam em" value={days(dashboard.payments.averageDaysToReceive)} />
            <Figure label="Você paga em" value={days(dashboard.payments.averageDaysToPay)} />
          </div>
        </Card>

        <Card title="Melhores dias para rolê" hint="Pelo fluxo dos pagamentos ao longo do mês.">
          <BestDays dashboard={dashboard} />
        </Card>
      </div>
    </div>
  );
}

export default function DashboardPage(props: PageProps<"/painel">) {
  return (
    <>
      <PageHeader title="Painel" description="Seus números: gastos, rolês, com quem você divide e quando o dinheiro chega." />
      <Suspense fallback={<ListSkeleton />}>
        <DashboardContent searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
