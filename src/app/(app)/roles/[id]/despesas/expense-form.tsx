"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { confirmUploadAction, requestUploadAction } from "@/app/(app)/arquivos/actions";
import { Avatar, avatarColor } from "@/components/common/Avatar";
import { GrowInView, SegmentBar } from "@/components/dashboard/charts";
import { ConfirmCancel } from "@/components/forms/ConfirmCancel";
import { haptic } from "@/components/motion/haptics";
import { clearPendingToast, markPendingToast } from "@/components/motion/pending-toast";
import { haptics } from "@/components/motion/tokens";
import { ItemInput } from "@/components/items/ItemInput";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { noteRefusal, readBillDocument, type BillDraft } from "@/domain/bill-document";
import type { OcrQrOutcome } from "@/domain/ocr-reading";
import { formatCents } from "@/domain/money";
import { readDocument } from "@/lib/ocr/read-document";
import { readQrCode } from "@/lib/ocr/read-qr";
import { readNoteFromQrAction, recordNoteReadingAction } from "@/app/(app)/leituras/actions";
import { ReadingFeedback } from "@/app/(app)/leituras/reading-feedback";
import { takePendingDocument } from "@/lib/pending-document";
import { createSupabaseUploadClient } from "@/lib/supabase/browser";
import { useClearOnLeave } from "@/lib/use-clear-on-leave";
import { useErrorUntilEdited, useKeepTyped } from "@/lib/use-form-feedback";
import { requestPayerAction, saveExpenseAction, type ExpenseFormState } from "./actions";
import "./expense-form.css";

/** Only for the live picture of the split: a typed amount as a number (the server parses and checks it). */
const amountOf = (value: FormDataEntryValue | null) => Number(String(value ?? "").replace(/\./g, "").replace(",", ".")) || 0;

const money = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2).replace(".", ","));

/** The total of what was read: the printed one, or the items with service and discount when no total was found. */
function draftTotal(draft: BillDraft): number | null {
  if (draft.totalCents !== null) return draft.totalCents;
  if (draft.items.length === 0) return null;
  return draft.items.reduce((sum, item) => sum + item.totalCents, 0) + (draft.serviceChargeCents ?? 0) - (draft.discountCents ?? 0);
}

type QrRead = { draft: BillDraft | null; qr: { state: string; outcome: OcrQrOutcome } } | null;

/**
 * The note behind its QR code, from the tax site: the draft when the site showed it, and in any case the state of the
 * note and what the site did (kept to know which states work). Null when there is no QR of a consumer note.
 */
async function noteFromQrCode(file: File): Promise<QrRead> {
  try {
    const qr = await readQrCode(file);
    if (!qr) return null;
    const note = await readNoteFromQrAction({ qr });
    if (!note.state) return null;
    return { draft: note.draft ?? null, qr: { state: note.state, outcome: note.draft ? "found" : (note.unavailable ?? "failed") } };
  } catch {
    // Without the QR the photo is read as before.
    return null;
  }
}

/** What was read from the note: a single amount, or the items, which stay only as a reference for checking. */
function NoteSummary({ draft }: { draft: BillDraft }) {
  const total = draftTotal(draft);
  return (
    <div className="card-surface flex flex-col gap-2 p-4 text-sm" role="status">
      {draft.kind === "invoice" ? (
        <>
          <p className="font-semibold">
            Nota com {draft.items.length} {draft.items.length === 1 ? "item" : "itens"}
          </p>
          <ul className="flex flex-col gap-1 text-muted-foreground">
            {draft.items.map((item, index) => (
              <li key={`${item.description}-${index}`} className="flex justify-between gap-3">
                <span className="truncate">
                  {item.quantity !== "1" ? `${item.quantity} × ` : ""}
                  {item.description}
                </span>
                <span>{formatCents(item.totalCents)}</span>
              </li>
            ))}
            {draft.serviceChargeCents !== null && (
              <li className="flex justify-between gap-3">
                <span>Serviço</span>
                <span>{formatCents(draft.serviceChargeCents)}</span>
              </li>
            )}
            {draft.discountCents !== null && (
              <li className="flex justify-between gap-3">
                <span>Desconto</span>
                <span>−{formatCents(draft.discountCents)}</span>
              </li>
            )}
          </ul>
          <p className="text-xs text-muted-foreground">Os itens ficam só para conferir: a despesa é o total, dividido como qualquer outra.</p>
        </>
      ) : (
        <p className="font-semibold">{total !== null ? `Valor único: ${formatCents(total)}` : "Não deu para ler o valor. Preencha abaixo."}</p>
      )}
      {draft.warnings.map((warning) => (
        <p key={warning} className="text-destructive">
          {warning}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">Confira os campos abaixo. A foto vai junto como evidência da despesa.</p>
    </div>
  );
}

export type FormPerson = { personId: string; name: string; isPayer: boolean };

export type ExpenseFormDefaults = {
  expenseId?: string;
  description: string;
  total: string;
  date: string;
  method: "equal" | "exact" | "pending";
  payers: Record<string, string>;
  shares: Record<string, string>;
};

export function ExpenseForm({
  outingId,
  me,
  people,
  defaults,
  idempotencyKey,
  intent = "register",
  targetExpenses = [],
  cancelHref,
  itemHistory = [],
  waiting = 0,
  autoRead = false,
}: {
  outingId: string;
  /** A note was chosen before the form opened (the expense button or a share): it is read as soon as the form opens. */
  autoRead?: boolean;
  /** Where "Cancelar" goes: nothing typed here is saved. */
  cancelHref: string;
  me: string;
  idempotencyKey: string;
  /** Item names this person typed before, offered as suggestions. */
  itemHistory?: string[];
  /** People added to the outing who have not entered yet: they cannot be in an expense until they do. */
  waiting?: number;
  intent?: "register" | "request";
  targetExpenses?: { id: string; label: string }[];
  people: FormPerson[];
  defaults: ExpenseFormDefaults;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  // The photo of the note, what was read from it, and the fields filled in again from that.
  const [note, setNote] = useState<File | null>(null);
  const [draft, setDraft] = useState<BillDraft | null>(null);
  const [reading, setReading] = useState<number | null>(null);
  /** Why the last document read is not a note; it is not attached, and the fields stay as they were. */
  const [noteError, setNoteError] = useState<string | null>(null);
  /** The stored reading of the note in use, to keep the amount saved next to it and ask whether it was right. */
  const [readingId, setReadingId] = useState<string | null>(null);
  const readAttempt = useRef(0);
  const [fieldsKey, setFieldsKey] = useState(0);
  const payers = people.filter((person) => person.isPayer);
  const initialPayers = Object.keys(defaults.payers);
  const [multi, setMulti] = useState(initialPayers.length > 1);
  const [method, setMethod] = useState(defaults.method);
  // A new key after every clear: reusing the old one would make the next expense look like a repeat of the last.
  const [key, setKey] = useState(idempotencyKey);
  const keep = useKeepTyped(form);
  const clear = () => {
    keep.reset();
    setKey(crypto.randomUUID());
    setMulti(initialPayers.length > 1);
    setMethod(defaults.method);
    setNote(null);
    setDraft(null);
    setFieldsKey((current) => current + 1);
  };
  const track = useClearOnLeave(clear);

  /** Saves the photo of the note on the expense. If it fails the expense still exists, and the photo can be added there. */
  async function attach(expenseId: string, file: File) {
    try {
      const ticket = await requestUploadAction({ kind: "expense_evidence", outingId, subjectId: expenseId, mimeType: file.type, sizeBytes: file.size, name: file.name });
      if ("error" in ticket) return;
      const { error } = await createSupabaseUploadClient().storage.from(ticket.bucket).uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: file.type });
      if (!error) await confirmUploadAction(ticket.fileId, `/roles/${outingId}`);
    } catch {
      // The expense is already saved; the photo can be attached on its page.
    }
  }

  const save = async (previous: ExpenseFormState, formData: FormData): Promise<ExpenseFormState> => {
    if (note) formData.set("keepOpen", "1");
    const result = await saveExpenseAction(previous, formData);
    if (result.expenseId && note) {
      await attach(result.expenseId, note);
      router.push(`/roles/${outingId}`);
    }
    return result;
  };
  const [state, action, pending] = useActionState<ExpenseFormState, FormData>(track(intent === "request" ? requestPayerAction : save), {});
  const feedback = useErrorUntilEdited(state);

  async function readNote(file: File) {
    const attempt = ++readAttempt.current;
    setReading(0);
    setReadingId(null);
    // First the QR code of the note: when the tax site shows it, the note is exact and the photo is not read.
    const started = performance.now();
    const qrRead = file.type === "application/pdf" ? null : await noteFromQrCode(file);
    const fromTaxSite = qrRead?.draft ?? null;
    let text = "";
    let measure: Awaited<ReturnType<typeof readDocument>>["measure"] | null = fromTaxSite
      ? { source: "qr_sefaz", width: null, height: null, sizeBytes: file.size, durationMs: Math.round(performance.now() - started), textLength: 0 }
      : null;
    if (!fromTaxSite) {
      try {
        ({ text, measure } = await readDocument(file, setReading));
      } catch {
        // A file that cannot be read is refused just below, like any other document that is not a note.
        text = "";
      }
    }
    const drafted = fromTaxSite ?? readBillDocument(text);
    const refusal = fromTaxSite ? null : noteRefusal(text, drafted);
    setReading(null);
    setNoteError(refusal);
    if (measure) {
      // How the reader did is kept (numbers only), so the amount saved and the answer below can be compared with it.
      void recordNoteReadingAction({
        measure,
        result: { refused: refusal !== null, noteKind: drafted.kind, suggestedTotalCents: draftTotal(drafted), itemsCount: drafted.items.length, warningsCount: drafted.warnings.length, qr: qrRead?.qr ?? null },
      }).then((recorded) => {
        // Another note may have been read meanwhile: only the latest one is followed.
        if (!refusal && recorded.readingId && attempt === readAttempt.current) setReadingId(recorded.readingId);
      });
    }
    if (refusal) {
      haptic(haptics.error);
      return;
    }
    setNote(file);
    setDraft(drafted);
    setFieldsKey((current) => current + 1);
  }

  const started = useRef(false);
  useEffect(() => {
    if (autoRead && !started.current) {
      started.current = true;
      void takePendingDocument().then((file) => (file ? readNote(file) : undefined));
    }
    // The waiting note is read once, when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // What the form shows live (the split bar); the values that count are the ones the server receives.
  const [snapshot, setSnapshot] = useState<FormData | null>(null);
  const read = () => form.current && setSnapshot(new FormData(form.current));
  const sharesShown = people.map((person) => ({
    person,
    weight: method === "equal" ? (snapshot ? (snapshot.get(`equal_${person.personId}`) ? 1 : 0) : Object.keys(defaults.shares).length > 0 ? (person.personId in defaults.shares ? 1 : 0) : 1) : amountOf(snapshot ? snapshot.get(`share_${person.personId}`) : (defaults.shares[person.personId] ?? "")),
  }));

  useEffect(() => {
    if (state.error) {
      clearPendingToast();
      haptic(haptics.error);
    }
  }, [state]);

  return (
    <form
      ref={form}
      action={action}
      className="motion-stagger flex flex-col gap-5"
      onInput={() => {
        read();
        feedback.edited();
      }}
      onChange={read}
      onReset={keep.onReset}
      onSubmit={() => markPendingToast(intent === "request" ? "Pedido enviado ao dono do rolê." : defaults.expenseId ? "Correção salva." : "Despesa registrada.")}
    >
      <input type="hidden" name="outingId" value={outingId} />
      <input type="hidden" name="idempotencyKey" value={key} />
      {defaults.expenseId && <input type="hidden" name="expenseId" value={defaults.expenseId} />}

      {intent === "request" && targetExpenses.length > 0 && (
        <label className="flex flex-col gap-2 text-sm font-medium">
          Esta despesa já foi registrada?
          <select name="targetExpenseId" defaultValue="" className={inputClass}>
            <option value="">Não, é uma despesa nova</option>
            {targetExpenses.map((expense) => (
              <option key={expense.id} value={expense.id}>
                Sim: {expense.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {intent === "register" && !defaults.expenseId && (
        <div className="flex flex-col gap-3">
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="sr-only"
            tabIndex={-1}
            aria-label="Ler notinha"
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = "";
              if (chosen) void readNote(chosen);
            }}
          />
          <Button type="button" variant="secondary" className="self-start" disabled={reading !== null} onClick={() => picker.current?.click()}>
            {reading === null ? (note ? "📸 Ler outra notinha" : "📸 Ler notinha") : `Lendo a notinha…${reading > 0 ? ` ${reading}%` : ""}`}
          </Button>
          {noteError && (
            <p role="alert" className="text-sm text-destructive">
              {noteError}
            </p>
          )}
          {draft && <NoteSummary draft={draft} />}
          {draft && readingId && (
            <>
              <input type="hidden" name="ocrReadingId" value={readingId} />
              <ReadingFeedback key={readingId} readingId={readingId} />
            </>
          )}
        </div>
      )}
      <label className="flex flex-col gap-2 text-sm font-medium">
        Descrição
        <ItemInput key={fieldsKey} name="description" required maxLength={120} defaultValue={draft?.description ?? defaults.description} history={itemHistory} />
      </label>
      <label className="expense-amount">
        <span className="text-sm font-medium">Valor total</span>
        <span className="expense-amount-field">
          <span aria-hidden>R$</span>
          <input key={fieldsKey} name="total" inputMode="decimal" required placeholder="0,00" defaultValue={draft ? money(draftTotal(draft)) || defaults.total : defaults.total} aria-label="Valor total em reais" />
        </span>
      </label>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Data
        <input key={fieldsKey} name="date" type="date" required defaultValue={draft?.date ?? defaults.date} className={inputClass} />
      </label>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">Quem pagou</legend>
        <input type="hidden" name="payerMode" value={multi ? "multi" : "single"} />
        {multi ? (
          payers.map((person) => (
            <label key={person.personId} className="flex items-center gap-3 text-sm">
              <Avatar name={person.name} size="sm" className="ring-0" />
              <span className="w-24 truncate">{person.name}</span>
              <input
                name={`payer_${person.personId}`}
                inputMode="decimal"
                placeholder="0,00"
                defaultValue={defaults.payers[person.personId] ?? ""}
                className={inputClass}
              />
            </label>
          ))
        ) : (
          <div role="radiogroup" aria-label="Quem pagou" className="expense-chips">
            {payers.map((person) => (
              <label key={person.personId} className="expense-chip motion-press">
                <input
                  type="radio"
                  name="payerSingle"
                  value={person.personId}
                  defaultChecked={person.personId === (initialPayers[0] ?? (payers.some((payer) => payer.personId === me) ? me : payers[0]?.personId))}
                  onChange={() => haptic(haptics.select)}
                />
                <Avatar name={person.name} className="size-7 text-xs ring-0" />
                {person.name}
              </label>
            ))}
          </div>
        )}
        {payers.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" checked={multi} onChange={(event) => setMulti(event.target.checked)} />
            Mais de uma pessoa pagou
          </label>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">Como dividir</legend>
        {waiting > 0 && (
          <p className="text-xs text-muted-foreground">
            {waiting === 1 ? "1 pessoa ainda não entrou no rolê e não aparece" : `${waiting} pessoas ainda não entraram no rolê e não aparecem`} aqui. Quem entra depois pode ser incluído corrigindo a despesa.
          </p>
        )}
        <div className="flex gap-2">
          {(
            [
              ["equal", "Por igual"],
              ["exact", "Valores informados"],
              ...(intent === "request" ? [] : ([["pending", "Definir depois"]] as const)),
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="motion-press flex flex-1 cursor-pointer items-center gap-2 rounded-[18px] border border-input p-3 text-sm font-semibold has-[:checked]:border-primary-glow has-[:checked]:bg-primary/15 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-glow"
            >
              <input type="radio" name="method" value={value} checked={method === value} onChange={() => setMethod(value)} />
              {label}
            </label>
          ))}
        </div>
        {method === "pending" ? (
          <p className="text-sm text-muted-foreground">A despesa fica anotada, sem entrar em saldo nem em cobrança. Depois, abra a despesa e escolha quem participou. O rolê só encerra quando todas estiverem divididas.</p>
        ) : method === "equal" ? (
          <div className="expense-chips" role="group" aria-label="Quem participa">
            {people.map((person) => (
              <label key={person.personId} className="expense-chip motion-press">
                <input
                  type="checkbox"
                  name={`equal_${person.personId}`}
                  defaultChecked={Object.keys(defaults.shares).length > 0 ? person.personId in defaults.shares : true}
                  onChange={() => haptic(haptics.select)}
                />
                <Avatar name={person.name} className="size-7 text-xs ring-0" />
                {person.name}
              </label>
            ))}
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {people.map((person) => (
              <li key={person.personId}>
                <label className="flex items-center gap-3 text-sm">
                  <Avatar name={person.name} size="sm" className="ring-0" />
                  <span className="w-24 truncate">{person.name}</span>
                  <input name={`share_${person.personId}`} inputMode="decimal" placeholder="0,00" defaultValue={defaults.shares[person.personId] ?? ""} className={inputClass} />
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      {method !== "pending" && sharesShown.some((share) => share.weight > 0) && (
        <GrowInView className="flex flex-col gap-2">
          <SegmentBar label="Como fica a divisão" parts={sharesShown.map((share) => ({ value: share.weight, color: avatarColor(share.person.name) }))} />
          <p className="text-xs text-muted-foreground">Cada cor é a parte de uma pessoa; os valores exatos saem na despesa.</p>
        </GrowInView>
      )}
      {feedback.error && (
        <p role="alert" className="text-sm text-destructive">
          {feedback.error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="hero" size="lg" className="flex-1" loading={pending}>
          {intent === "request" ? "Enviar pedido ao dono" : defaults.expenseId ? "Salvar correção" : "Registrar despesa"}
        </Button>
        <ConfirmCancel href={cancelHref} onDiscard={clear} />
      </div>
    </form>
  );
}
