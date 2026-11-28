"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { clearArrival, markArrival } from "@/components/motion/arrival";
import { CheckBox } from "@/components/motion/CheckBox";
import { haptic } from "@/components/motion/haptics";
import { haptics } from "@/components/motion/tokens";
import { acceptTermsAction, type TermsState } from "./actions";

export function TermsForm() {
  const [state, action, pending] = useActionState<TermsState, FormData>(acceptTermsAction, {});
  const [terms, setTerms] = useState(false);
  const [reminders, setReminders] = useState(false);

  // Accepting leaves the page with its own animation; a refusal keeps the person here.
  useEffect(() => {
    if (state.error) {
      clearArrival();
      haptic(haptics.error);
    }
  }, [state]);

  return (
    <form action={action} onSubmit={() => markArrival("terms")} className="flex flex-col gap-3">
      <CheckBox
        name="terms"
        required
        checked={terms}
        onChange={(event) => {
          setTerms(event.target.checked);
          if (event.target.checked) haptic(haptics.touch);
        }}
      >
        Li e aceito os termos de uso e o aviso de privacidade.
      </CheckBox>
      <CheckBox
        name="reminders"
        required
        checked={reminders}
        onChange={(event) => {
          setReminders(event.target.checked);
          if (event.target.checked) haptic(haptics.touch);
        }}
      >
        Aceito receber lembretes de pagamento quando eu devo dinheiro a alguém. Posso retirar isso depois em Configurações, Privacidade.
      </CheckBox>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="hero" size="lg" loading={pending} disabled={!terms || !reminders}>
        Aceitar e continuar
      </Button>
    </form>
  );
}
