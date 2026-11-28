"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/common/Avatar";
import { haptic } from "@/components/motion/haptics";
import { easeOutCubic, haptics } from "@/components/motion/tokens";
import { formatCents } from "@/domain/money";
import { cn } from "@/lib/utils";
import "./dashboard.css";

/** The top of an axis, rounded up to 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8 or 10 × 10ᵏ. */
export function niceMax(value: number) {
  if (value <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  for (const step of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (step * power >= value) return step * power;
  return 10 * power;
}
/** "R$ 1.284": whole reais, for marks and axes. */
export const money = (cents: number) => `R$ ${Math.round(cents / 100).toLocaleString("pt-BR")}`;
const tick = (cents: number, isMoney: boolean) => {
  if (!isMoney) return String(cents);
  const reais = cents / 100;
  return reais >= 10000 ? `R$ ${Math.round(reais / 1000)} mil` : `R$ ${reais.toLocaleString("pt-BR")}`;
};

/** A card appears (and its charts grow) when it enters the screen; on a new period it stays and the charts grow again. */
export function useInView<T extends HTMLElement>(threshold = 0.18) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold]);
  return { ref, inView };
}

/** Marks its content as visible once it enters the screen, so the charts inside it grow. */
export function GrowInView({ children, className }: { children: ReactNode; className?: string }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  return (
    <div ref={ref} className={cn(className, inView && "vis")}>
      {children}
    </div>
  );
}

export type Twin = { heads: string[]; rows: string[][] };

/** The accessible twin of a chart: the same numbers in a table. */
export function ChartTable({ heads, rows }: Twin) {
  return (
    <table className="dtable">
      <thead>
        <tr>
          {heads.map((head) => (
            <th key={head}>{head}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.join("|")}>
            {row.map((cell, index) => (
              <td key={index}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A dashboard card: arrives on scroll (the first three one after the other), with "Tabela"/"Gráfico" when it has a twin. */
export function ChartCard({ title, hint, index, first, chart, twin, children }: { title: string; hint?: string; index: number; first: boolean; chart?: ReactNode; twin?: Twin; children?: ReactNode }) {
  const { ref, inView } = useInView<HTMLElement>();
  const [table, setTable] = useState(false);
  const [fading, setFading] = useState(false);

  function toggle() {
    setFading(true);
    window.setTimeout(() => {
      setTable((current) => !current);
      setFading(false);
    }, 180);
  }

  return (
    <section ref={ref} className={cn("dcard", !first && "stay", inView && "vis")} style={{ transitionDelay: first ? `${Math.min(index, 2) * 70 + 260}ms` : "0ms" }}>
      <div className="dc-top">
        <div>
          <h2 className="dc-title">{title}</h2>
          {hint && <p className="dc-hint">{hint}</p>}
        </div>
        {twin && (
          <button type="button" className="tbl-btn" aria-pressed={table} onClick={toggle}>
            {table ? "Gráfico" : "Tabela"}
          </button>
        )}
      </div>
      {children}
      {chart && <div className={cn("swap-area", fading && "fading")}>{table && twin ? <ChartTable {...twin} /> : chart}</div>}
    </section>
  );
}

export type Column = { label: string; cents: number };

/**
 * Columns: one axis with the grid at 0, half and top; the emphasized column (the current bucket, or the
 * strongest day) in the "you" color with its value on top; empty buckets as a stub in the grid color.
 */
export function ColumnChart({ buckets, emphasis, isMoney = true, height, mini = false, format = formatCents }: { buckets: Column[]; emphasis: number; isMoney?: boolean; height?: number; mini?: boolean; format?: (value: number) => string }) {
  const max = niceMax(Math.max(...buckets.map((bucket) => bucket.cents), 0));
  const every = buckets.length > 14 ? 4 : buckets.length > 8 ? 3 : 1;
  const ticks = mini ? [max] : [max, max / 2];
  return (
    <div className={cn("cchart", mini && "cmini")} style={height ? { ["--h" as string]: `${height}px` } : undefined}>
      <div className="plot">
        {ticks.map((value) => (
          <div key={value} className="gl" style={{ ["--y" as string]: `${(value / max) * 100}%` }}>
            <em>{tick(value, isMoney)}</em>
          </div>
        ))}
        <div className="gl" style={{ ["--y" as string]: "0%" }}>
          <em>{mini ? "" : tick(0, isMoney)}</em>
        </div>
        <div className="cols">
          {buckets.map((bucket, index) => {
            const ratio = bucket.cents / max;
            const hot = index === emphasis;
            return (
              <div
                key={`${bucket.label}-${index}`}
                className="col"
                tabIndex={0}
                role="img"
                aria-label={`${bucket.label}: ${format(bucket.cents)}`}
                data-v={format(bucket.cents)}
                data-l={bucket.label}
                style={{ ["--v" as string]: ratio.toFixed(4), ["--i" as string]: index }}
              >
                <i className={cn("bar", bucket.cents === 0 ? "zero" : hot ? "cur" : emphasis < 0 && "full")} />
                {hot && !mini && bucket.cents > 0 && (
                  <b className="cap" style={{ ["--v" as string]: ratio.toFixed(4), ["--i" as string]: index }}>
                    {isMoney ? money(bucket.cents) : bucket.cents}
                  </b>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {!mini && (
        <div className="xl" aria-hidden>
          {buckets.map((bucket, index) => (
            <span key={`${bucket.label}-${index}`}>{index % every === 0 || index === buckets.length - 1 ? bucket.label : ""}</span>
          ))}
        </div>
      )}
    </div>
  );
}

export type RankRow = { key: string; name: string; value: number; color?: string; lead?: ReactNode; meta?: string };

/** Ranked horizontal bars (10 px, rounded end), growing from the left one after the other. */
export function RankBars({ rows, format, sub = false }: { rows: RankRow[]; format: (value: number) => string; /** Two lines: name and value, the bar below. */ sub?: boolean }) {
  const max = Math.max(...rows.map((row) => row.value), 1);
  return (
    <div className="hbars">
      {rows.map((row, index) => (
        <div key={row.key} className={cn("hrow", sub && "sub")} tabIndex={0} role="img" aria-label={`${row.name}: ${format(row.value)}`} data-v={format(row.value)} data-l={row.name}>
          <span className="hn">
            {row.lead}
            <span>
              {row.name}
              {row.meta && <span className="meta"> · {row.meta}</span>}
            </span>
          </span>
          {sub && <b>{format(row.value)}</b>}
          <span className="htrack">
            <i style={{ ["--v" as string]: (row.value / max).toFixed(4), ["--i" as string]: index, ...(row.color ? { ["--c" as string]: row.color } : {}) }} />
          </span>
          {!sub && <b>{format(row.value)}</b>}
        </div>
      ))}
    </div>
  );
}

export const personLead = (name: string) => <Avatar name={name} className="size-[26px] text-[11px] ring-0" />;

/** One dot per outing with the person, popping in row by row. */
export function DotStrip({ rows, format }: { rows: RankRow[]; format: (value: number) => string }) {
  return (
    <div className="hbars">
      {rows.map((row, rowIndex) => (
        <div key={row.key} className="hrow" tabIndex={0} role="img" aria-label={`${row.name}: ${format(row.value)}`} data-v={format(row.value)} data-l={row.name}>
          <span className="hn">
            {row.lead}
            <span>{row.name}</span>
          </span>
          <span className="dots" aria-hidden>
            {Array.from({ length: row.value }, (_, index) => (
              <i key={index} style={{ ["--i" as string]: index, ["--r" as string]: rowIndex }} />
            ))}
          </span>
          <b>{row.value}</b>
        </div>
      ))}
    </div>
  );
}

/** A thin two-part bar (8 px, 2 px apart, rounded), its width growing in .9 s. */
export function SegmentBar({ parts, label }: { parts: { value: number; color: string }[]; label: string }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0) || 1;
  return (
    <div className="seg8" role="img" aria-label={label}>
      {parts
        .filter((part) => part.value > 0)
        .map((part, index) => (
          <i key={index} style={{ ["--w" as string]: `${(part.value / total) * 100}%`, background: part.color }} />
        ))}
    </div>
  );
}

/** The big number: counts from the previous period's value to the new one (900 ms); cents in small. */
export function HeroFigure({ cents }: { cents: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const origin = from.current;
    from.current = cents;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = requestAnimationFrame(() => setShown(cents));
      return () => cancelAnimationFrame(frame);
    }
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / 900);
      setShown(Math.round(origin + (cents - origin) * easeOutCubic(progress)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [cents]);
  const [whole, decimals] = formatCents(shown).split(",");
  return (
    <div className="hero-num" aria-label={formatCents(cents)}>
      {whole}
      <small>,{decimals}</small>
    </div>
  );
}

/**
 * The tip over a mark: value on top, label below; on hover with the mouse, on focus with the keyboard, on tap
 * with a finger. It stays inside the screen edges and hides on scroll.
 */
export function ChartTooltips({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ value: string; label: string; x: number; y: number } | null>(null);
  const hot = useRef<HTMLElement | null>(null);

  function show(element: HTMLElement) {
    const box = root.current?.getBoundingClientRect();
    if (!box) return;
    const mark = element.querySelector<HTMLElement>(".bar, .htrack i, .bd-col i") ?? element;
    const markBox = mark.getBoundingClientRect();
    const own = element.getBoundingClientRect();
    const x = markBox.left + markBox.width / 2 - box.left;
    hot.current?.classList.remove("hot");
    element.classList.add("hot");
    hot.current = element;
    setTip({ value: element.dataset.v ?? "", label: element.dataset.l ?? "", x: Math.min(Math.max(x, 70), box.width - 70), y: Math.min(markBox.top, own.top + 8) - box.top });
  }
  function hide() {
    hot.current?.classList.remove("hot");
    hot.current = null;
    setTip(null);
  }
  const markOf = (target: EventTarget | null) => (target instanceof HTMLElement ? target.closest<HTMLElement>("[data-v]") : null);

  useEffect(() => {
    window.addEventListener("scroll", hide, { passive: true });
    return () => window.removeEventListener("scroll", hide);
  }, []);

  return (
    <div
      ref={root}
      className="dash"
      onPointerOver={(event) => {
        const mark = markOf(event.target);
        if (mark && event.pointerType === "mouse") show(mark);
      }}
      onPointerOut={(event) => {
        const mark = markOf(event.target);
        if (mark && !mark.contains(event.relatedTarget as Node | null)) hide();
      }}
      onPointerUp={(event) => {
        const mark = markOf(event.target);
        if (mark && event.pointerType !== "mouse") {
          show(mark);
          haptic(haptics.release);
        }
      }}
      onFocus={(event) => {
        const mark = markOf(event.target);
        if (mark) show(mark);
      }}
      onBlur={hide}
    >
      {children}
      <div role="tooltip" className={cn("d-tip", tip && "on")} style={tip ? { left: tip.x, top: Math.max(tip.y, 20) } : undefined}>
        <strong>{tip?.value}</strong>
        <span>{tip?.label}</span>
      </div>
    </div>
  );
}
