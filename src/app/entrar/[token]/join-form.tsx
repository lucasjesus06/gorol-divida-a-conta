"use client";

import { useActionState, useState } from "react";
import { haptic } from "@/components/motion/haptics";
import { haptics } from "@/components/motion/tokens";
import { maskPhone } from "@/lib/phone-mask";
import "./join-form.css";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { joinAction, type JoinState } from "./actions";

export function JoinForm({ token, participants }: { token: string; participants: { id: string; displayName: string }[] }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinAction, {});
  const [phone, setPhone] = useState("");

  if (participants.length === 0) {
    return <p className="text-sm">Todos os nomes deste rolê já foram escolhidos. Fale com quem organiza.</p>;
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <fieldset className="flex flex-col gap-2 text-sm font-medium">
        <legend className="mb-2">Quem é você?</legend>
        <div className="join-names">
          {participants.map((participant) => (
            <label key={participant.id} className="join-name motion-press">
              <input type="radio" name="participantId" value={participant.id} required onChange={() => haptic(haptics.select)} />
              <span>{participant.displayName}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Confirme o seu telefone com DDD
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="(11) 98765-4321" value={phone} onChange={(event) => setPhone(maskPhone(event.target.value))} className={inputClass} />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="hero" size="lg" loading={pending}>
        Pedir para entrar
      </Button>
    </form>
  );
}
