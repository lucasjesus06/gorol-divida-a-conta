"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { OutingIcon } from "@/components/common/OutingIcon";
import { ChartCard, ChartTooltips, ColumnChart, DotStrip, HeroFigure, money, personLead, RankBars, SegmentBar } from "@/components/dashboard/charts";
import { haptic } from "@/components/motion/haptics";
import { haptics } from "@/components/motion/tokens";
import { dashboardPeriods, periodLabels, type Dashboard, type DashboardPeriod } from "@/domain/dashboard";
import { formatCents } from "@/domain/money";
import type { OutingIcon as OutingIconData } from "@/domain/outing";
import { cn } from "@/lib/utils";
import "@/components/motion/SegmentedNav.css";

const days = (value: number | null) => (value === null ? "sem dados" : value < 1 ? "menos de 1 dia" : `${value.toFixed(1).replace(".", ",")} dias`);
const times = (value: number) => `${value} ${value === 1 ? "rolê" : "rolês"}`;
const CLOCK = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

/** The period control: fixed at the top while scrolling; the gradient slides to the chosen period. */
function PeriodTabs({ period, onChange }: { period: DashboardPeriod; onChange: (period: DashboardPeriod) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{ x: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const element = list.current?.querySelector<HTMLElement>(`[data-key="${period}"]`);
    if (!element) return;
    const measure = () => setIndicator({ x: element.offsetLeft, width: element.offsetWidth });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [period]);

  return (
    <div className="segmented dash-periods">
      <div
        ref={list}
        role="tablist"
        aria-label="Período"
        className="segmented-list"
        onKeyDown={(event) => {
          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
          const index = dashboardPeriods.indexOf(period);
          const next = dashboardPeriods[(index + (event.key === "ArrowRight" ? 1 : dashboardPeriods.length - 1)) % dashboardPeriods.length] as DashboardPeriod;
          list.current?.querySelector<HTMLElement>(`[data-key="${next}"]`)?.focus();
          onChange(next);
        }}
      >
        <span aria-hidden className="segmented-indicator" style={indicator ? { transform: `translateX(${indicator.x}px)`, width: indicator.width } : { opacity: 0 }} />
        {dashboardPeriods.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            data-key={option}
            aria-selected={option === period}
            aria-current={option === period ? "page" : undefined}
            tabIndex={option === period ? 0 : -1}
            className="segmented-item"
            onClick={() => onChange(option)}
          >
            {periodLabels[option]}
          </button>
        ))}
      </div>
    </div>
  );
}

function Comparison({ dashboard }: { dashboard: Dashboard }) {
  const { totalCents, previousCents } = dashboard.spending;
  if (previousCents === null) return null;
  if (previousCents === 0) return <p className="delta">{totalCents === 0 ? "Sem gastos nos dois períodos." : "Sem gastos no período anterior para comparar."}</p>;
  const change = Math.round(((totalCents - previousCents) / previousCents) * 100);
  if (change === 0) return <p className="delta">Igual ao período anterior.</p>;
  return (
    <p className="delta">
      <span className="chip2">
        {change > 0 ? "▲" : "▼"} {Math.abs(change)}%
      </span>
      {change > 0 ? "a mais" : "a menos"} que no período anterior ({formatCents(previousCents)}).
    </p>
  );
}

/**
 * The dashboard: the same numbers the server computes, drawn as charts. Changing the period keeps the board
 * (faded) until the new numbers arrive; then the cards stay, the charts grow again and the big number counts.
 */
export function DashboardView({ dashboard, icons }: { dashboard: Dashboard; icons: Record<string, OutingIconData> }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [shownPeriod, setShownPeriod] = useState(dashboard.period);
  const [first, setFirst] = useState(true);
  if (shownPeriod !== dashboard.period) {
    setShownPeriod(dashboard.period);
    setFirst(false);
  }

  function changePeriod(next: DashboardPeriod) {
    if (next === dashboard.period) return;
    haptic(haptics.select);
    startTransition(() => router.push(`/painel?periodo=${next}`, { scroll: false }));
  }

  const { spending, expenses, outings, weekdays, payments, bestDays } = dashboard;
  const weekly = dashboard.period === "30d" || dashboard.period === "3m";
  const strongestDay = weekdays.reduce((best, day, index) => (day.cents > (weekdays[best]?.cents ?? 0) ? index : best), 0);
  const empty = expenses.count === 0 && outings.count === 0;
  const maxWindow = Math.max(...bestDays.windows.map((window) => window.receivedCents), 1);
  const key = dashboard.period;
  let card = 0;

  return (
    <ChartTooltips>
      <PeriodTabs period={dashboard.period} onChange={changePeriod} />
      {empty && <p className="card-surface mb-3 p-5 text-sm text-muted-foreground">Ainda não há rolês nem despesas neste período. Quando houver, os números aparecem aqui.</p>}
      <div className={cn("dash-body", pending && "dash-refetch")} aria-busy={pending || undefined}>
        <ChartCard
          key={`spend-${key}`}
          index={card++}
          first={first}
          title="Gastos no período"
          hint="A sua parte nas despesas."
          chart={<ColumnChart buckets={spending.buckets} emphasis={spending.buckets.length - 1} />}
          twin={{ heads: [weekly ? "Semana" : "Mês", "Sua parte"], rows: spending.buckets.map((bucket) => [bucket.label, formatCents(bucket.cents)]) }}
        >
          <HeroFigure cents={spending.totalCents} />
          <Comparison dashboard={dashboard} />
        </ChartCard>

        <ChartCard key={`expenses-${key}`} index={card++} first={first} title="Despesas">
          <div className="tiles">
            <div className="tile">
              <span>Quantidade</span>
              <b>{expenses.count}</b>
            </div>
            <div className="tile">
              <span>Média</span>
              <b>{formatCents(expenses.averageCents)}</b>
            </div>
          </div>
          <RankBars
            format={money}
            rows={[
              { key: "paid", name: "Você pagou", value: expenses.paidCents },
              { key: "share", name: "Sua parte", value: expenses.shareCents, color: "var(--graph-ctx)" },
            ]}
          />
          {expenses.paidCents > expenses.shareCents && (
            <p className="note">
              Você adiantou <b>{formatCents(expenses.paidCents - expenses.shareCents)}</b> pelos outros.
            </p>
          )}
          {expenses.biggest.length > 0 && (
            <>
              <h3 className="sec2">Maiores</h3>
              <RankBars sub format={money} rows={expenses.biggest.map((item, index) => ({ key: `${item.description}-${index}`, name: item.description, meta: item.outingName, value: item.cents }))} />
            </>
          )}
        </ChartCard>

        <ChartCard key={`outings-${key}`} index={card++} first={first} title="Rolês no período" hint="Rolês que tiveram atividade no período.">
          <div className="tiles three">
            <div className="tile">
              <span>Total</span>
              <b>{outings.count}</b>
            </div>
            <div className="tile">
              <span>Abertos</span>
              <b>{outings.active}</b>
            </div>
            <div className="tile">
              <span>Encerrados</span>
              <b>{outings.closed}</b>
            </div>
          </div>
          <SegmentBar
            label={`${outings.active} abertos e ${outings.closed} encerrados`}
            parts={[
              { value: outings.active, color: "var(--graph-you)" },
              { value: outings.closed, color: "var(--graph-ctx)" },
            ]}
          />
          <div className="legend" aria-hidden>
            <span>
              <i style={{ ["--c" as string]: "var(--graph-you)" }} />
              Abertos
            </span>
            <span>
              <i style={{ ["--c" as string]: "var(--graph-ctx)" }} />
              Encerrados
            </span>
          </div>
          <p className="note">
            Gasto médio por rolê: <b>{formatCents(outings.averageCents)}</b>.
          </p>
          <h3 className="sec2">Rolês criados por período</h3>
          <ColumnChart buckets={outings.buckets} emphasis={-1} isMoney={false} mini format={times} />
          {outings.costliest.length > 0 && (
            <>
              <h3 className="sec2">Mais caros</h3>
              <RankBars
                sub
                format={money}
                rows={outings.costliest.map((outing) => ({
                  key: outing.outingId,
                  name: outing.name,
                  value: outing.cents,
                  lead: icons[outing.outingId] ? <OutingIcon icon={icons[outing.outingId] as OutingIconData} name={outing.name} size={26} /> : undefined,
                }))}
              />
            </>
          )}
        </ChartCard>

        <ChartCard
          key={`split-${key}`}
          index={card++}
          first={first}
          title="Com quem você mais divide gastos"
          hint="Total das despesas em que vocês dois estavam."
          chart={
            dashboard.topSpending.length ? (
              <RankBars format={money} rows={dashboard.topSpending.map((person) => ({ key: person.personId, name: person.name, value: person.value, lead: personLead(person.name) }))} />
            ) : (
              <p className="note">Nenhuma despesa dividida neste período.</p>
            )
          }
          twin={{ heads: ["Pessoa", "Despesas em comum"], rows: dashboard.topSpending.map((person) => [person.name, formatCents(person.value)]) }}
        />

        <ChartCard
          key={`meet-${key}`}
          index={card++}
          first={first}
          title="Com quem você mais se encontra"
          hint="Cada ponto é um rolê com a pessoa."
          chart={
            dashboard.topEncounters.length ? (
              <DotStrip format={times} rows={dashboard.topEncounters.map((person) => ({ key: person.personId, name: person.name, value: person.value, lead: personLead(person.name) }))} />
            ) : (
              <p className="note">Nenhum rolê com outras pessoas neste período.</p>
            )
          }
          twin={{ heads: ["Pessoa", "Rolês juntos"], rows: dashboard.topEncounters.map((person) => [person.name, String(person.value)]) }}
        />

        <ChartCard
          key={`week-${key}`}
          index={card++}
          first={first}
          title="Quando você gasta mais"
          hint="A sua parte, por dia da semana."
          chart={<ColumnChart buckets={weekdays} emphasis={weekdays.some((day) => day.cents > 0) ? strongestDay : -2} height={110} />}
          twin={{ heads: ["Dia", "Sua parte"], rows: weekdays.map((day) => [day.label, formatCents(day.cents)]) }}
        />

        <ChartCard key={`payments-${key}`} index={card++} first={first} title="Pagamentos">
          <RankBars
            format={money}
            rows={[
              { key: "received", name: "Recebeu", value: payments.receivedCents, color: "var(--graph-in)" },
              { key: "paid", name: "Pagou", value: payments.paidCents },
            ]}
          />
          <div className="tiles">
            <div className="tile">
              <span className="ti">{CLOCK}Te pagam em</span>
              <b>{days(payments.averageDaysToReceive)}</b>
            </div>
            <div className="tile">
              <span className="ti">{CLOCK}Você paga em</span>
              <b>{days(payments.averageDaysToPay)}</b>
            </div>
          </div>
        </ChartCard>

        <ChartCard
          key={`best-${key}`}
          index={card++}
          first={first}
          title="Melhores dias para rolê"
          hint="Pelo fluxo dos pagamentos ao longo do mês."
          chart={
            bestDays.enoughData ? (
              <>
                <div className="bd">
                  {bestDays.windows.map((window, index) => (
                    <div key={window.label} className="bdc" tabIndex={0} role="img" aria-label={`${window.label}: ${money(window.receivedCents)}`} data-v={money(window.receivedCents)} data-l={`${window.label} · ${window.payments} pagamentos · ${days(window.averageDays)}`}>
                      <div className="bd-badges">
                        {window.label === bestDays.fastest && <span className="badge">⚡ mais rápido</span>}
                        {window.label === bestDays.richest && <span className="badge">💰 mais dinheiro</span>}
                      </div>
                      <div className="bd-col">
                        <i className={cn((window.label === bestDays.fastest || window.label === bestDays.richest) && "peak")} style={{ ["--v" as string]: (window.receivedCents / maxWindow).toFixed(4), ["--i" as string]: index }} />
                      </div>
                      <b>{window.label}</b>
                      <span>
                        {money(window.receivedCents)} · {window.payments} pgto
                        <br />
                        chega em {days(window.averageDays)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="ruler" aria-hidden>
                  {[10, 10, 11].map((count, index) => (
                    <div key={index}>
                      {Array.from({ length: count }, (_, dot) => (
                        <i key={dot} />
                      ))}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="ghost" aria-hidden>
                <i style={{ ["--v" as string]: "55%" }} />
                <i style={{ ["--v" as string]: "30%" }} />
                <i style={{ ["--v" as string]: "75%" }} />
              </div>
            )
          }
          twin={bestDays.enoughData ? { heads: ["Janela", "Recebido", "Pgtos", "Chega em"], rows: bestDays.windows.map((window) => [window.label, formatCents(window.receivedCents), String(window.payments), days(window.averageDays)]) } : undefined}
        >
          {bestDays.enoughData ? (
            <p className="note">
              {bestDays.fastest && (
                <>
                  Você costuma receber <b>mais rápido</b> quando o rolê é nos <b>{bestDays.fastest.toLowerCase()}</b> do mês.{" "}
                </>
              )}
              {bestDays.richest && (
                <>
                  É nos <b>{bestDays.richest.toLowerCase()}</b> que <b>mais dinheiro entra</b>: um bom momento para marcar e cobrar.
                </>
              )}
            </p>
          ) : (
            <p className="note">Ainda há poucos pagamentos recebidos neste período para mostrar um padrão. Quando houver, aparece aqui em que época do mês o dinheiro chega mais rápido.</p>
          )}
        </ChartCard>
      </div>
      {bestDays.enoughData && <p className="note mt-3 text-[11.5px]">Baseado nos pagamentos que você recebeu, contando os dias desde a última despesa que você pagou no mesmo rolê.</p>}
    </ChartTooltips>
  );
}
