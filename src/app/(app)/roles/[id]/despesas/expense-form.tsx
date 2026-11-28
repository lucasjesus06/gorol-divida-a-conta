"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Avatar, avatarColor } from "@/components/common/Avatar";
import { GrowInView, SegmentBar } from "@/components/dashboard/charts";
import { ConfirmCancel } from "@/components/forms/ConfirmCancel";
import { haptic } from "@/components/motion/haptics";
import { clearPendingToast, markPendingToast } from "@/components/motion/pending-toast";
import { haptics } from "@/components/motion/tokens";
import { ItemInput } from "@/components/items/ItemInput";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { useClearOnLeave } from "@/lib/use-clear-on-leave";
import { requestPayerAction, saveExpenseAction, type ExpenseFormState } from "./actions";
import "./expense-form.css";

/** Only for the live picture of the split: a typed amount as a number (the server parses and checks it). */
const amountOf = (value: FormDataEntryValue | null) => Number(String(value ?? "").replace(/\./g, "").replace(",", ".")) || 0;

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
}: {
  outingId: string;
  /** Where "Cancelar" goes: nothing typed here is saved. */
  cancelHref: string;
  me: string;
  idempotencyKey: string;
  /** Item names this person typed before, offered as suggestions. */
  itemHistory?: string[];
  intent?: "register" | "request";
  targetExpenses?: { id: string; label: string }[];
  people: FormPerson[];
  defaults: ExpenseFormDefaults;
}) {
  const form = useRef<HTMLFormElement>(null);
  const payers = people.filter((person) => person.isPayer);
  const initialPayers = Object.keys(defaults.payers);
  const [multi, setMulti] = useState(initialPayers.length > 1);
  const [method, setMethod] = useState(defaults.method);
  // A new key after every clear: reusing the old one would make the next expense look like a repeat of the last.
  const [key, setKey] = useState(idempotencyKey);
  const clear = () => {
    form.current?.reset();
    setKey(crypto.randomUUID());
    setMulti(initialPayers.length > 1);
    setMethod(defaults.method);
  };
  const track = useClearOnLeave(clear);
  const [state, action, pending] = useActionState<ExpenseFormState, FormData>(track(intent === "request" ? requestPayerAction : saveExpenseAction), {});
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
      onInput={read}
      onChange={read}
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
      <label className="flex flex-col gap-2 text-sm font-medium">
        Descrição
        <ItemInput name="description" required maxLength={120} defaultValue={defaults.description} history={itemHistory} />
      </label>
      <label className="expense-amount">
        <span className="text-sm font-medium">Valor total</span>
        <span className="expense-amount-field">
          <span aria-hidden>R$</span>
          <input name="total" inputMode="decimal" required placeholder="0,00" defaultValue={defaults.total} aria-label="Valor total em reais" />
        </span>
      </label>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Data
        <input name="date" type="date" required defaultValue={defaults.date} className={inputClass} />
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
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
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
