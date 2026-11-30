"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { haptic } from "@/components/motion/haptics";
import { haptics } from "@/components/motion/tokens";
import { maskPhone } from "@/lib/phone-mask";
import "./join-form.css";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { chooseNameAction, joinAction, joinWithAccountAction, type JoinState } from "./actions";

/** After confirming the phone, a guest says how they want to be called; the name the owner typed comes filled in. */
function ChooseName({ outingId, suggested }: { outingId: string; suggested: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(chooseNameAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="outingId" value={outingId} />
      <p className="text-sm font-semibold">Pronto, você entrou! Como você quer ser chamado no rolê?</p>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Seu nome no rolê
        <input name="name" required maxLength={60} defaultValue={suggested} autoComplete="given-name" className={inputClass} />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="hero" size="lg" loading={pending}>
        Continuar
      </Button>
    </form>
  );
}

/** The phone is of someone with an account: the place is theirs now, and they log in to see the outing. */
function AccountHolder({ outingId }: { outingId: string }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-[1.45]">
        <b>Vimos que você já tem uma conta no GoRolê.</b> O rolê já está guardado nela. Para ver o rolê, manter as relações de longo prazo e a compensação de dívidas, entre na sua conta.
      </p>
      <Button asChild variant="hero" size="lg">
        <Link href={`/login?next=${encodeURIComponent(`/roles/${outingId}`)}`}>Entrar na minha conta</Link>
      </Button>
    </div>
  );
}

/** Logged in with an account and on the list: one tap and they are in, under their own name. */
export function JoinAsAccount({ token, name }: { token: string; name: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinWithAccountAction, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <p className="text-center text-sm">
        Entrando como <b>{name}</b>
      </p>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="hero" size="lg" loading={pending}>
        Entrar no rolê
      </Button>
    </form>
  );
}

export function JoinForm({ token, participants }: { token: string; participants: { id: string; displayName: string }[] }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinAction, {});
  const [phone, setPhone] = useState("");

  if (state.confirmed?.kind === "guest") {
    return <ChooseName outingId={state.confirmed.outingId} suggested={state.confirmed.name} />;
  }
  if (state.confirmed?.kind === "account") {
    return <AccountHolder outingId={state.confirmed.outingId} />;
  }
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
        Entrar no rolê
      </Button>
    </form>
  );
}
