"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { haptic } from "@/components/motion/haptics";
import { Sheet } from "@/components/motion/Overlay";
import { QrReveal } from "@/components/motion/QrReveal";
import { durations, haptics } from "@/components/motion/tokens";
import { useResultToast } from "@/components/motion/use-result-toast";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { formatCents } from "@/domain/money";
import { cn } from "@/lib/utils";
import {
  answerDebtTransferAction,
  cancelDebtTransferAction,
  contestPaymentAction,
  declarePaymentAction,
  requestDebtTransferAction,
  resolvePaymentAction,
  revealPixAction,
  type PaymentFormState,
  type PixRevealState,
} from "./actions";
import { ReceiptSender } from "./receipt-sender";

type Person = { personId: string; name: string };

export function DeclarePaymentForm({
  outingId,
  people,
  me,
  idempotencyKey,
  defaults,
  partner,
}: {
  outingId: string;
  people: Person[];
  me: string;
  idempotencyKey: string;
  defaults?: { toId?: string; amount?: string };
  /** Someone who shares the same money with the payer: paying their part too is offered, never imposed. */
  partner?: Person;
}) {
  const [state, action, pending] = useActionState<PaymentFormState, FormData>(declarePaymentAction, {});
  const [onBehalf, setOnBehalf] = useState(false);
  const [behalfOf, setBehalfOf] = useState("");
  const others = people.filter((person) => person.personId !== me);

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="outingId" value={outingId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <label className="flex flex-col gap-2 text-sm font-medium">
        Para quem você pagou
        <select name="toId" required defaultValue={defaults?.toId ?? ""} className={inputClass}>
          <option value="" disabled>
            Escolha
          </option>
          {others.map((person) => (
            <option key={person.personId} value={person.personId}>
              {person.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Valor (R$)
        <input name="amount" inputMode="decimal" required defaultValue={defaults?.amount ?? ""} className={inputClass} />
      </label>
      {partner && !onBehalf && (
        <button
          type="button"
          onClick={() => {
            setOnBehalf(true);
            setBehalfOf(partner.personId);
          }}
          className="self-start text-sm font-semibold text-primary-glow hover:underline"
        >
          Pagar também a parte de {partner.name}
        </button>
      )}
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input type="checkbox" checked={onBehalf} onChange={(event) => setOnBehalf(event.target.checked)} />
        Estou pagando em nome de outra pessoa
      </label>
      {onBehalf && (
        <label className="flex flex-col gap-2 text-sm font-medium">
          Em nome de quem
          <select name="onBehalfOfId" required value={behalfOf} onChange={(event) => setBehalfOf(event.target.value)} className={inputClass}>
            <option value="" disabled>
              Escolha
            </option>
            {others.map((person) => (
              <option key={person.personId} value={person.personId}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state.done && !state.error && (
        <p role="status" className="text-sm text-muted-foreground">
          Pagamento declarado. Quem recebeu vai confirmar.
        </p>
      )}
      <Button type="submit" disabled={pending}>
        Declarar pagamento
      </Button>
    </form>
  );
}

export function ResolvePayment({ outingId, paymentId }: { outingId: string; paymentId: string }) {
  const [state, action, pending] = useActionState<PaymentFormState, FormData>(resolvePaymentAction, {});

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="outingId" value={outingId} />
      <input type="hidden" name="paymentId" value={paymentId} />
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" name="decision" value="confirm" className="flex-1" disabled={pending}>
          Recebi
        </Button>
        <Button type="submit" name="decision" value="reject" variant="secondary" disabled={pending}>
          Não recebi
        </Button>
      </div>
    </form>
  );
}

/** The amount as the declare form reads it ("12,34"). */
const amountText = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** The creditor's Pix for this amount: asked for as soon as it shows, with the key, the QR code and copy. */
function PixDetails({ outingId, toId, amountCents }: { outingId: string; toId: string; amountCents: number }) {
  const [state, reveal, pending] = useActionState<PixRevealState, FormData>(revealPixAction, {});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const form = new FormData();
    form.set("outingId", outingId);
    form.set("toId", toId);
    form.set("amountCents", String(amountCents));
    startTransition(() => reveal(form));
  }, [outingId, toId, amountCents, reveal]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), durations.copied);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      haptic(haptics.touch);
    } catch {
      setCopied(false);
    }
  }

  if (state.error) {
    return (
      <p role="alert" className="text-center text-sm text-destructive">
        {state.error}
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 text-sm" aria-busy={pending}>
      <QrReveal text={state.payload ?? null} label="QR Code do Pix" />
      {state.display && (
        <p className="text-center text-muted-foreground">
          Chave: <span className="font-semibold text-foreground">{state.display}</span>
        </p>
      )}
      <Button type="button" className="w-full" variant={copied ? "mint" : "default"} disabled={!state.payload} onClick={() => copy(state.payload as string)}>
        {copied ? "✓ Copiado" : "Copiar Pix copia e cola"}
      </Button>
    </div>
  );
}

type Transfer = { fromId: string; from: string; toId: string; to: string; amountCents: number };
type Payee = { toId: string; toName: string; amountCents: number };

/** Paying one person: their Pix, then the receipt, a "paid without receipt" or another amount. */
function PaySheet({
  outingId,
  payee,
  idempotencyKey,
  people,
  me,
  partner,
  canAttach,
  onAttach,
  onClose,
}: {
  outingId: string;
  /** Someone who left the outing cannot send files there: they declare the payment and the creditor confirms. */
  canAttach: boolean;
  payee: Payee;
  idempotencyKey: string;
  people: Person[];
  me: string;
  partner?: Person;
  onAttach: (file: File) => void;
  onClose: () => void;
}) {
  const [declared, declare, declaring] = useActionState<PaymentFormState, FormData>(declarePaymentAction, {});
  const [otherAmount, setOtherAmount] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useResultToast(declared, (state) => (state.done ? `Pagamento declarado. ${payee.toName} vai confirmar.` : null));
  const [handled, setHandled] = useState(declared);
  if (declared !== handled) {
    setHandled(declared);
    if (declared.done) onClose();
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-center text-4xl font-extrabold tracking-tight">{formatCents(payee.amountCents)}</p>
      <PixDetails outingId={outingId} toId={payee.toId} amountCents={payee.amountCents} />
      {canAttach && (
        <>
          <p className="text-center text-sm leading-[1.45] text-muted-foreground">Pagou pelo app do banco? Anexe o comprovante: conferimos e já fica confirmado.</p>
          <input
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="sr-only"
            tabIndex={-1}
            aria-label="Anexar comprovante"
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = "";
              if (chosen) onAttach(chosen);
            }}
          />
          <Button type="button" variant="hero" size="lg" onClick={() => file.current?.click()}>
            Anexar comprovante
          </Button>
        </>
      )}
      <form action={declare} className="contents">
        <input type="hidden" name="outingId" value={outingId} />
        <input type="hidden" name="toId" value={payee.toId} />
        <input type="hidden" name="amount" value={amountText(payee.amountCents)} />
        <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
        <Button type="submit" variant="secondary" className="h-12" loading={declaring}>
          Já paguei, sem comprovante
        </Button>
      </form>
      {otherAmount ? (
        <div className="card-surface p-4">
          <DeclarePaymentForm outingId={outingId} people={people} me={me} idempotencyKey={`${idempotencyKey}-outro`} defaults={{ toId: payee.toId, amount: amountText(payee.amountCents) }} partner={partner} />
        </div>
      ) : (
        <Button type="button" variant="ghost" className="h-11" onClick={() => setOtherAmount(true)}>
          Paguei outro valor
        </Button>
      )}
    </div>
  );
}

/**
 * Who pays whom in the outing. The rows where the person pays stand out; a tap opens that creditor's Pix and the
 * receipt. It stays on the screen while the list changes, so the receipt screen keeps showing its outcome even
 * when the payment confirmed takes the row away.
 */
export function TransferList({
  outingId,
  outingName,
  me,
  transfers,
  canPay,
  declaredTo,
  people,
  partner,
  initialPayee,
  canAttach = true,
}: {
  outingId: string;
  outingName: string;
  me: string;
  transfers: Transfer[];
  /** False for someone who left the outing: they cannot send files there. */
  canAttach?: boolean;
  /** Payments are declared only while the outing is open. */
  canPay: boolean;
  /** What the person declared to each creditor and is still waiting for confirmation, in cents. */
  declaredTo: Record<string, number>;
  people: Person[];
  partner?: Person;
  /** Opened from elsewhere (the summary of a person) to pay someone. */
  initialPayee: Payee | null;
}) {
  const [payee, setPayee] = useState<Payee | null>(initialPayee);
  const [open, setOpen] = useState(initialPayee !== null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => (initialPayee ? crypto.randomUUID() : ""));
  /** Each receipt chosen opens its own sending screen, even the same file again. */
  const [receipt, setReceipt] = useState<{ file: File; payee: Payee; key: string; attempt: number } | null>(null);

  function pay(transfer: Transfer) {
    haptic(haptics.tap);
    setPayee({ toId: transfer.toId, toName: transfer.to, amountCents: transfer.amountCents });
    setIdempotencyKey(crypto.randomUUID());
    setOpen(true);
  }

  async function declareFor(target: Payee, key: string) {
    const form = new FormData();
    form.set("outingId", outingId);
    form.set("toId", target.toId);
    form.set("amount", amountText(target.amountCents));
    form.set("idempotencyKey", key);
    return declarePaymentAction({}, form);
  }

  return (
    <>
      {transfers.length === 0 ? (
        <p className="card-surface p-5 text-sm text-muted-foreground">Nada a acertar neste rolê.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {transfers.map((transfer) => {
            const mine = transfer.fromId === me && canPay;
            const waiting = transfer.fromId === me ? declaredTo[transfer.toId] : undefined;
            const content = (
              <>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left text-sm">
                  <span>
                    <span className="font-semibold">{transfer.fromId === me ? "Você" : transfer.from}</span> paga{" "}
                    <span className="font-semibold">{transfer.toId === me ? "você" : transfer.to}</span>
                  </span>
                  {waiting ? <span className="text-xs text-muted-foreground">{formatCents(waiting)} declarado, aguardando confirmação</span> : null}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <strong className="text-[15px] font-extrabold">{formatCents(transfer.amountCents)}</strong>
                  {mine && (
                    <span aria-hidden className="text-primary-glow">
                      ›
                    </span>
                  )}
                </span>
              </>
            );
            return (
              <li key={`${transfer.fromId}-${transfer.toId}`}>
                {mine ? (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`Pagar ${transfer.to}: ${formatCents(transfer.amountCents)}`}
                    onClick={() => pay(transfer)}
                    className="motion-press flex w-full items-center gap-3 rounded-[20px] border border-primary-glow/70 bg-primary/15 p-4 shadow-glow-sm"
                  >
                    {content}
                  </button>
                ) : (
                  <div className={cn("flex items-center gap-3 rounded-[20px] border border-border bg-card/70 p-4", transfer.toId === me && "border-mint/50")}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={payee ? `Pagar ${payee.toName}` : "Pagar"}>
        {payee && (
          <PaySheet
            outingId={outingId}
            payee={payee}
            idempotencyKey={idempotencyKey}
            people={people}
            me={me}
            partner={partner}
            canAttach={canAttach}
            onClose={() => setOpen(false)}
            onAttach={(file) => {
              setOpen(false);
              setReceipt((last) => ({ file, payee, key: idempotencyKey, attempt: (last?.attempt ?? 0) + 1 }));
            }}
          />
        )}
      </Sheet>
      {receipt && (
        <ReceiptSender
          key={receipt.attempt}
          outingId={outingId}
          declare={() => declareFor(receipt.payee, receipt.key)}
          creditorName={receipt.payee.toName}
          amountCents={receipt.payee.amountCents}
          outingName={outingName}
          initialFile={receipt.file}
          canSend={false}
        />
      )}
    </>
  );
}

export function ContestPayment({ outingId, paymentId, until }: { outingId: string; paymentId: string; until: string }) {
  const [state, action, pending] = useActionState<PaymentFormState, FormData>(contestPaymentAction, {});

  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">O dinheiro não chegou? Você pode contestar até {until}</summary>
      <form action={action} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="outingId" value={outingId} />
        <input type="hidden" name="paymentId" value={paymentId} />
        <label className="flex flex-col gap-2 font-medium">
          O que aconteceu
          <input name="reason" required maxLength={300} placeholder="O dinheiro não caiu na minha conta" className={inputClass} />
        </label>
        {state.error && (
          <p role="alert" className="text-destructive">
            {state.error}
          </p>
        )}
        <Button type="submit" variant="secondary" size="sm" className="self-start" disabled={pending}>
          Contestar o pagamento
        </Button>
      </form>
    </details>
  );
}

/**
 * "Transferir minha parte": asks someone of the outing to take over part (or all) of what the person owes there.
 * The other person accepts or refuses; until then the debt stays where it is.
 */
export function DebtTransferButton({ outingId, people, me, owedCents }: { outingId: string; people: Person[]; me: string; owedCents: number }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<PaymentFormState, FormData>(requestDebtTransferAction, {});
  const others = people.filter((person) => person.personId !== me);
  useResultToast(state, (result) => (result.done ? "Pedido enviado. A pessoa vai responder." : null));
  const [handled, setHandled] = useState(state);
  if (state !== handled) {
    setHandled(state);
    if (state.done) setOpen(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className="self-start"
        aria-haspopup="dialog"
        onClick={() => {
          haptic(haptics.touch);
          setOpen(true);
        }}
      >
        Transferir minha parte
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Transferir minha parte">
        <p className="text-center text-sm leading-[1.45] text-muted-foreground">
          Peça para alguém do rolê assumir parte do que você deve (até {formatCents(owedCents)}). Quem você deve passa a cobrar essa pessoa; o acerto entre vocês dois é por fora.
        </p>
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="outingId" value={outingId} />
          <label className="flex flex-col gap-2 text-sm font-medium">
            Quem assume
            <select name="toId" required defaultValue="" className={inputClass}>
              <option value="" disabled>
                Escolha
              </option>
              {others.map((person) => (
                <option key={person.personId} value={person.personId}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium">
            Valor (R$)
            <input name="amount" inputMode="decimal" required defaultValue={amountText(owedCents)} className={inputClass} />
          </label>
          {state.error && (
            <p role="alert" className="text-sm text-destructive">
              {state.error}
            </p>
          )}
          <Button type="submit" variant="hero" size="lg" loading={pending}>
            Enviar pedido
          </Button>
        </form>
      </Sheet>
    </>
  );
}

type PendingTransfer = { id: string; fromId: string; fromName: string; toId: string; toName: string; amountCents: number };

/** A request to take over part of a debt: the one asked accepts or refuses; the one who asked may cancel. */
export function DebtTransferRequest({ outingId, transfer, me }: { outingId: string; transfer: PendingTransfer; me: string }) {
  const incoming = transfer.toId === me;
  const [state, action, pending] = useActionState<PaymentFormState, FormData>(incoming ? answerDebtTransferAction : cancelDebtTransferAction, {});
  useResultToast(state, () => null);

  return (
    <li className={cn("card-surface flex flex-col gap-3 p-4", incoming && "border-primary-glow/70")}>
      <p className="text-sm">
        {incoming ? (
          <>
            <b>{transfer.fromName}</b> pediu para você assumir <b>{formatCents(transfer.amountCents)}</b> da parte dele. Quem ele deve passa a cobrar você.
          </>
        ) : (
          <>
            Você pediu para <b>{transfer.toName}</b> assumir <b>{formatCents(transfer.amountCents)}</b> da sua parte · aguardando resposta
          </>
        )}
      </p>
      <form action={action} className="flex gap-2">
        <input type="hidden" name="outingId" value={outingId} />
        <input type="hidden" name="transferId" value={transfer.id} />
        {incoming ? (
          <>
            <Button type="submit" name="decision" value="accept" className="flex-1" disabled={pending}>
              Aceitar
            </Button>
            <Button type="submit" name="decision" value="decline" variant="secondary" disabled={pending}>
              Recusar
            </Button>
          </>
        ) : (
          <Button type="submit" variant="ghost" size="sm" disabled={pending}>
            Cancelar pedido
          </Button>
        )}
      </form>
    </li>
  );
}

