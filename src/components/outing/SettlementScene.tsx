"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { avatarColor } from "@/components/common/Avatar";
import { GlowEdge, ProcessingAurora } from "@/components/motion/Aurora";
import { haptic } from "@/components/motion/haptics";
import { ShimmerText } from "@/components/motion/ShimmerText";
import { clamp, curves, durations, easeOutCubic, haptics } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import { formatCents } from "@/domain/money";
import { sceneMoney } from "./scene-format";
import { cn } from "@/lib/utils";
import "./SettlementScene.css";

export type ScenePerson = { personId: string; name: string; owedCents: number; netCents: number };
export type SceneExpense = { id: string; description: string; totalCents: number; payerName: string };
export type SceneTransfer = { fromId: string; from: string; toId: string; to: string; amountCents: number };

type Phase = "" | "sum" | "split" | "bal" | "done";

/** The ring: r = 88 in a 200 box, stroke 10. */
const CIRC = 2 * Math.PI * 88;
/** The gap opened between slices. */
const SLICE_GAP = 14;
/** At this many people the ring is not cut into slices. */
const MAX_SLICES = 11;
/** Chips shown falling into the ring; the rest fall together as "+N". */
const MAX_CHIPS = 6;

function countTo(element: HTMLElement | null, from: number, to: number, duration: number, format: (value: number) => string) {
  if (!element) return;
  const start = performance.now();
  const step = (now: number) => {
    const progress = clamp((now - start) / duration, 0, 1);
    element.textContent = format(from + (to - from) * easeOutCubic(progress));
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const listNames = (names: string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`);

/** "Você recebe R$ 60,00 de Ana e Marina" / "Você paga R$ 30,00 para Bia" / in balance. */
function youLine(me: string, transfers: SceneTransfer[]) {
  const receiving = transfers.filter((transfer) => transfer.toId === me);
  const paying = transfers.filter((transfer) => transfer.fromId === me);
  if (receiving.length) {
    return { verb: "recebe", amount: receiving.reduce((sum, transfer) => sum + transfer.amountCents, 0), others: `de ${listNames(receiving.map((transfer) => transfer.from))}` };
  }
  if (paying.length) {
    return { verb: "paga", amount: paying.reduce((sum, transfer) => sum + transfer.amountCents, 0), others: `para ${listNames(paying.map((transfer) => transfer.to))}` };
  }
  return null;
}

/**
 * "Fechar as contas": the expenses fall into a ring that fills up, the ring splits into each person's part,
 * each one's balance shows and it closes into the route with fewer Pix. Everything is what the server already
 * calculated; the scene only stages it. "Pular" goes straight to the result.
 */
export function SettlementScene({
  open,
  me,
  people,
  expenses,
  transfers,
  manualCount,
  route,
  explanation,
  onDone,
  onClose,
}: {
  open: boolean;
  me: string;
  people: ScenePerson[];
  expenses: SceneExpense[];
  transfers: SceneTransfer[];
  /** How many Pix the manual route would take. */
  manualCount: number;
  route: "inteligente" | "manual";
  explanation: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("");
  const [status, setStatus] = useState("Somando as despesas…");
  const [result, setResult] = useState(false);
  const [rowsIn, setRowsIn] = useState(0);
  const [rowsBalance, setRowsBalance] = useState(0);
  const [slicesOpen, setSlicesOpen] = useState(0);
  const [filled, setFilled] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [center, setCenter] = useState("Total do rolê");
  const total = useRef<HTMLElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const run = useRef(0);

  const totalCents = expenses.reduce((sum, expense) => sum + expense.totalCents, 0);
  const owedTotal = people.reduce((sum, person) => sum + person.owedCents, 0);
  const slices = people.length <= MAX_SLICES && owedTotal > 0;
  const equal = people.every((person) => person.owedCents === people[0]?.owedCents);
  const shown = expenses.slice(0, MAX_CHIPS);
  const rest = expenses.slice(MAX_CHIPS);
  const chipList = rest.length ? [...shown.map((expense) => ({ key: expense.id, label: `${sceneMoney(expense.totalCents)}`, by: expense.payerName, cents: expense.totalCents, text: expense.description })), { key: "rest", label: `+${rest.length}`, by: "despesas", cents: rest.reduce((sum, expense) => sum + expense.totalCents, 0), text: "" }] : shown.map((expense) => ({ key: expense.id, label: sceneMoney(expense.totalCents), by: expense.payerName, cents: expense.totalCents, text: expense.description }));
  // "em vez de" only when the smart route really saves a Pix; one transfer is just that.
  const pixLine =
    transfers.length === 1 ? "Um único Pix" : route === "manual" || transfers.length >= manualCount ? `${transfers.length} Pix` : `${transfers.length} Pix em vez de ${manualCount}`;
  const you = youLine(me, transfers);

  function finish() {
    setPhase("done");
    setFilled(totalCents);
    setRowsIn(people.length);
    setRowsBalance(people.length);
    setStatus(pixLine);
    if (total.current) total.current.textContent = sceneMoney(equal ? (people[0]?.owedCents ?? 0) : totalCents);
  }

  function skip() {
    run.current += 1;
    chips.current?.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    finish();
    setResult(true);
  }

  useEffect(() => {
    if (!open) return;
    const id = ++run.current;
    const alive = () => id === run.current;
    const timers: number[] = [];
    const wait = (ms: number) => new Promise<void>((resolve) => timers.push(window.setTimeout(resolve, ms)));
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    async function play() {
      haptic(haptics.start);
      setPhase("sum");
      if (reduce) {
        finish();
        setResult(true);
        return;
      }
      await wait(650);
      if (!alive()) return;
      const chipElements = [...(chips.current?.children ?? [])] as HTMLElement[];
      chipElements.forEach((chip, index) =>
        chip.animate([{ opacity: 0, transform: "translateY(12px) scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 500, delay: index * 90, easing: "cubic-bezier(.34,1.4,.64,1)", fill: "forwards" }),
      );
      await wait(700);
      let sum = 0;
      for (const [index, chip] of chipElements.entries()) {
        if (!alive()) return;
        const target = ring.current?.getBoundingClientRect();
        const from = chip.getBoundingClientRect();
        if (target) {
          const dx = target.left + target.width / 2 - (from.left + from.width / 2);
          const dy = target.top + target.height / 2 - (from.top + from.height / 2);
          const amount = chipList[index]?.cents ?? 0;
          chip
            .animate([{ transform: "none", opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: 0 }], { duration: durations.fall, easing: curves.fall, fill: "forwards" })
            .finished.then(() => {
              if (!alive()) return;
              const previous = sum;
              sum += amount;
              countTo(total.current, previous, sum, 450, sceneMoney);
              setFilled(sum);
              setPulse((count) => count + 1);
              haptic(haptics.select);
            })
            .catch(() => undefined);
        }
        await wait(380);
      }
      await wait(1000);
      if (!alive()) return;

      setStatus(`Dividindo por ${people.length}…`);
      setPhase("split");
      people.forEach((_, index) => timers.push(window.setTimeout(() => alive() && setSlicesOpen(index + 1), 60 + index * 60)));
      if (equal) {
        setCenter("cada um consumiu");
        countTo(total.current, totalCents, people[0]?.owedCents ?? 0, 700, sceneMoney);
      } else {
        setCenter(`dividido entre ${people.length}`);
      }
      people.forEach((_, index) => timers.push(window.setTimeout(() => alive() && setRowsIn(index + 1), 250 + index * 80)));
      await wait(1700);
      if (!alive()) return;

      setStatus(route === "manual" ? "Calculando quem paga quem…" : "Calculando a rota com menos Pix…");
      setPhase("bal");
      people.forEach((_, index) => timers.push(window.setTimeout(() => alive() && setRowsBalance(index + 1), index * 110)));
      await wait(1500);
      if (!alive()) return;

      finish();
      haptic(haptics.success);
      await wait(1100);
      if (!alive()) return;
      setResult(true);
    }
    void play();
    return () => {
      run.current += 1;
      timers.forEach((timer) => window.clearTimeout(timer));
    };
    // The scene plays once each time it opens, with the data it opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (phase === "done" && result) onDone();
  }, [phase, result, onDone]);

  if (!open || typeof document === "undefined") return null;

  let offset = 0;
  const segments = people.map((person) => {
    const length = owedTotal ? (person.owedCents / owedTotal) * CIRC : 0;
    const segment = { person, length, rotate: (offset / CIRC) * 360 };
    offset += length;
    return segment;
  });

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Fechar as contas" className={cn("scene", result && "scene-result")} data-phase={phase}>
      <ProcessingAurora shown className="scene-aurora" />
      <div className="scene-status" aria-live="polite">
        <ShimmerText text={status} done={phase === "done"} className={cn(phase === "done" && "scene-status-done")} />
      </div>
      <div className="scene-stage">
        <div ref={ring} className={cn("scene-ring", pulse > 0 && `scene-pulse-${pulse % 2}`)}>
          <svg className="scene-ring-svg" viewBox="0 0 200 200" aria-hidden>
            <defs>
              <linearGradient id="scene-progress" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="oklch(0.66 0.22 290)" />
                <stop offset=".6" stopColor="oklch(0.52 0.27 285)" />
                <stop offset="1" stopColor="oklch(0.85 0.15 175)" />
              </linearGradient>
            </defs>
            <circle className="scene-track" cx="100" cy="100" r="88" />
            <circle
              className="scene-progress"
              cx="100"
              cy="100"
              r="88"
              style={{ strokeDashoffset: CIRC * (1 - (totalCents ? filled / totalCents : 0)), opacity: phase === "split" || phase === "bal" ? (slices ? 0 : 1) : 1 }}
            />
            {slices &&
              segments.map(({ person, length, rotate }, index) => (
                <circle
                  key={person.personId}
                  className="scene-slice"
                  cx="100"
                  cy="100"
                  r="88"
                  style={{
                    stroke: avatarColor(person.name),
                    strokeDasharray: `${index < slicesOpen ? Math.max(length - SLICE_GAP, 1) : length} ${CIRC}`,
                    transform: `rotate(${rotate}deg)`,
                    opacity: phase === "split" ? 1 : phase === "bal" ? (person.netCents > 0 ? 1 : 0.35) : 0,
                  }}
                />
              ))}
          </svg>
          <div className="scene-center">
            <small>{center}</small>
            <b ref={total}>R$ 0</b>
          </div>
          <svg className="scene-check" viewBox="0 0 66 66" aria-hidden>
            <path d="M14 33 L27 46 L52 19" />
          </svg>
        </div>
        <div ref={chips} className="scene-chips" aria-hidden>
          {chipList.map((chip) => (
            <span key={chip.key} className="scene-chip" style={{ opacity: 0 }} title={chip.text}>
              {chip.label} <span>· {chip.by}</span>
            </span>
          ))}
        </div>
        <ul className="scene-people">
          {people.map((person, index) => {
            const balance = index < rowsBalance;
            const receives = person.netCents > 0;
            return (
              <li key={person.personId} className={cn("scene-person", index < rowsIn && "scene-person-in", balance && (receives ? "scene-person-credit" : person.netCents < 0 ? "scene-person-debt" : ""))}>
                <span className="scene-bar" style={{ ["--c" as string]: avatarColor(person.name) }} />
                <span className="scene-mini" style={{ ["--c" as string]: avatarColor(person.name) }}>
                  {person.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="scene-name">{person.personId === me ? "Você" : person.name}</span>
                <span key={balance ? "balance" : "share"} className="scene-value">
                  {balance
                    ? person.netCents > 0
                      ? `recebe ${formatCents(person.netCents)}`
                      : person.netCents < 0
                        ? `paga ${formatCents(-person.netCents)}`
                        : "em dia"
                    : formatCents(person.owedCents)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      {!result && (
        <button type="button" className="scene-skip" onClick={skip}>
          Pular
        </button>
      )}
      <div className={cn("scene-sheet", result && "scene-sheet-on")}>
        <span aria-hidden className="scene-grab" />
        <div className="scene-sheet-top">
          <b>Acertos</b>
          <span className="scene-pill">{pixLine}</span>
        </div>
        <p>{explanation}</p>
        <ul className="flex flex-col gap-2">
          {transfers.map((transfer) => (
            <li key={`${transfer.fromId}-${transfer.toId}`} className={cn("scene-transfer", (transfer.fromId === me || transfer.toId === me) && "scene-transfer-me")}>
              <span className="scene-mini" style={{ ["--c" as string]: avatarColor(transfer.from) }}>
                {transfer.from.slice(0, 1).toUpperCase()}
              </span>
              <span aria-hidden className="scene-flow" style={{ ["--c1" as string]: avatarColor(transfer.from), ["--c2" as string]: avatarColor(transfer.to) }} />
              <span className="scene-mini" style={{ ["--c" as string]: avatarColor(transfer.to) }}>
                {transfer.to.slice(0, 1).toUpperCase()}
              </span>
              <span className="scene-who">
                {transfer.fromId === me ? "Você" : transfer.from} paga {transfer.toId === me ? "você" : transfer.to}
              </span>
              <strong>{formatCents(transfer.amountCents)}</strong>
            </li>
          ))}
        </ul>
        {you && (
          <p className="scene-you">
            Você {you.verb} <b>{formatCents(you.amount)}</b> {you.others}
          </p>
        )}
        <Button type="button" variant="hero" size="lg" onClick={onClose}>
          Ver acertos
        </Button>
      </div>
      <GlowEdge shown={phase === "done"} />
    </div>,
    document.body,
  );
}
