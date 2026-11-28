"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Avatar } from "@/components/common/Avatar";
import { haptic } from "@/components/motion/haptics";
import { Sheet } from "@/components/motion/Overlay";
import { haptics } from "@/components/motion/tokens";
import { ActionRow } from "@/components/outing/ActionRow";
import { Button } from "@/components/ui/button";
import { maskPhone, phoneDigits } from "@/lib/phone-mask";
import { cn } from "@/lib/utils";
import { addParticipantAction, type AddParticipantState } from "./actions";
import "./outing-people.css";

type ContactsApi = { select(properties: string[], options?: { multiple?: boolean }): Promise<{ name?: string[]; tel?: string[] }[]> };

const subscribe = () => () => {};
const hasContactPicker = () => typeof navigator !== "undefined" && "contacts" in navigator && "ContactsManager" in window;
/** Lowest number of digits of a phone with area code. */
const MIN_PHONE_DIGITS = 10;

/** "Adicionar participantes": who is at the table, then name and phone of each new person. */
export function ParticipantsSheet({ outingId, names, open, onClose }: { outingId: string; names: string[]; open: boolean; onClose: () => void }) {
  const [state, action, pending] = useActionState<AddParticipantState, FormData>(addParticipantAction, {});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [filled, setFilled] = useState(0);
  const [handled, setHandled] = useState<AddParticipantState>(state);
  const [added, setAdded] = useState<string[]>([]);
  const [failures, setFailures] = useState(0);
  const canPickContact = useSyncExternalStore(subscribe, hasContactPicker, () => false);
  const nameField = useRef<HTMLInputElement>(null);
  const fields = useRef<HTMLDivElement>(null);
  const error = handled === state ? state.error : undefined;

  // A new answer from the server: added people go to the end of the table; a refusal shakes the fields.
  if (state !== handled) {
    setHandled(state);
    if (state.added && !state.error) {
      setAdded((list) => [...list, state.added as string]);
      setName("");
      setPhone("");
    }
    if (state.error) setFailures((count) => count + 1);
  }

  useEffect(() => {
    if (state.added && !state.error) {
      haptic(haptics.tap);
      nameField.current?.focus({ preventScroll: true });
    }
    if (state.error) haptic(haptics.error);
  }, [state]);

  useEffect(() => {
    if (!failures || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    fields.current?.animate(
      [{ transform: "none" }, { transform: "translateX(-7px)", offset: 0.2 }, { transform: "translateX(7px)", offset: 0.4 }, { transform: "translateX(-5px)", offset: 0.6 }, { transform: "translateX(4px)", offset: 0.8 }, { transform: "none" }],
      { duration: 450, easing: "ease" },
    );
  }, [failures]);

  async function pickContact() {
    const contacts = (navigator as unknown as { contacts: ContactsApi }).contacts;
    try {
      const [contact] = await contacts.select(["name", "tel"], { multiple: false });
      if (contact) {
        setName(contact.name?.[0] ?? "");
        setPhone(maskPhone(contact.tel?.[0] ?? ""));
        setFilled((count) => count + 1);
        haptic(haptics.select);
      }
    } catch {
      return;
    }
  }

  // The server list already has who was added; the local list only covers the moment before it refreshes.
  const table = [...names, ...added.filter((person) => !names.includes(person))];

  return (
    <Sheet open={open} onClose={onClose} title="Adicionar participantes">
      <p className="text-center text-sm leading-[1.45] text-muted-foreground">Quem você cadastrar aqui entra pelo link do rolê, confirmando o próprio telefone.</p>
      <div>
        <p className="mb-2 text-[13px] font-semibold text-muted-foreground">Na mesa</p>
        <div className="people-chips">
          {table.map((person) => (
            <span key={person} className={cn("people-chip", added.includes(person) && "people-pop")}>
              <Avatar name={person} className="size-6 text-[11px] ring-0" />
              {person}
            </span>
          ))}
        </div>
      </div>
      {canPickContact && (
        <Button type="button" variant="secondary" size="lg" onClick={pickContact}>
          📇 Escolher da agenda
        </Button>
      )}
      <form action={action} className="ov-contents">
        <input type="hidden" name="outingId" value={outingId} />
        <div ref={fields} className="flex flex-col gap-3">
          <label className={cn("people-field", error && "people-field-error")}>
            <span>Nome no rolê</span>
            <input
              ref={nameField}
              key={`name-${filled}`}
              name="name"
              required
              maxLength={80}
              autoComplete="off"
              placeholder="Ex.: Bia"
              value={name}
              className={filled ? "people-filled" : undefined}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className={cn("people-field", error && "people-field-error")}>
            <span>Telefone com DDD</span>
            <input
              key={`phone-${filled}`}
              name="phone"
              type="tel"
              inputMode="tel"
              required
              autoComplete="off"
              placeholder="(11) 98765-4321"
              value={phone}
              className={filled ? "people-filled" : undefined}
              onChange={(event) => setPhone(maskPhone(event.target.value))}
            />
          </label>
        </div>
        <p role="status" aria-live="polite" className={cn("people-message", error && "text-destructive")}>
          {error ?? (state.added ? `${state.added} foi adicionado(a) ao rolê.` : "")}
        </p>
        <div className="people-two">
          <Button type="button" variant="secondary" size="lg" onClick={onClose}>
            Concluir
          </Button>
          <Button type="submit" variant="hero" size="lg" loading={pending} disabled={!name.trim() || phoneDigits(phone) < MIN_PHONE_DIGITS}>
            Adicionar
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/** The "Adicionar participantes" row of the Participantes view, with its sheet. */
export function AddParticipantsRow({ outingId, names }: { outingId: string; names: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ActionRow icon="👥" title="Adicionar participantes" description="Nome e telefone de cada um" onClick={() => setOpen(true)} />
      <ParticipantsSheet outingId={outingId} names={names} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
