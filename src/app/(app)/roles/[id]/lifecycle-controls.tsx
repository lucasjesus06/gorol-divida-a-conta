"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { answerClosingAction, answerOwnershipAction, cancelOwnershipAction, closeOutingAction, leaveOutingAction, offerOwnershipAction, removeParticipantAction, requestClosingAction, type LifecycleState } from "./lifecycle-actions";

/** A button that asks "are you sure?" before running the action, and shows the rule's message when it refuses. */
function ConfirmAction({
  label,
  confirmLabel,
  question,
  variant = "secondary",
  size,
  disabled,
  run,
}: {
  label: string;
  confirmLabel: string;
  question: string;
  variant?: "secondary" | "ghost" | "default";
  size?: "sm";
  disabled?: boolean;
  run: () => Promise<LifecycleState>;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await run();
      if (result.error) {
        setError(result.error);
        setAsking(false);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {asking ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm">{question}</p>
          <div className="flex gap-2">
            <Button type="button" size={size} disabled={pending} onClick={confirm}>
              {confirmLabel}
            </Button>
            <Button type="button" size={size} variant="ghost" disabled={pending} onClick={() => setAsking(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" size={size} variant={variant} disabled={disabled} onClick={() => setAsking(true)}>
          {label}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function CloseOutingButton({ outingId, blocked }: { outingId: string; blocked: boolean }) {
  return (
    <ConfirmAction
      label="Encerrar rolê"
      confirmLabel="Sim, encerrar"
      question="Depois de encerrado, ninguém lança mais nada neste rolê. Confirma?"
      disabled={blocked}
      run={() => closeOutingAction(outingId)}
    />
  );
}

export function RemoveParticipantButton({ outingId, personId, name }: { outingId: string; personId: string; name: string }) {
  return (
    <ConfirmAction
      label="Remover"
      confirmLabel="Sim, remover"
      question={`Tirar ${name} do rolê? Ele deixa de ver o rolê, mas o nome continua nas despesas antigas.`}
      variant="ghost"
      size="sm"
      run={() => removeParticipantAction(outingId, personId)}
    />
  );
}

export function LeaveOutingButton({ outingId }: { outingId: string }) {
  return (
    <ConfirmAction
      label="Sair do rolê"
      confirmLabel="Sim, sair"
      question="Você deixa de ver este rolê. Só dá para sair quando não há nada em aberto com ninguém. Confirma?"
      run={() => leaveOutingAction(outingId)}
    />
  );
}

export function RequestClosingButton({ outingId, days }: { outingId: string; days: number }) {
  return (
    <ConfirmAction
      label="Pedir encerramento"
      confirmLabel="Sim, pedir"
      question={`Quem tem a receber será avisado e decide em até ${days} dias; quem não responder aceita. A dívida entre as pessoas continua. Confirma?`}
      run={() => requestClosingAction(outingId)}
    />
  );
}

export function ClosingVoteAnswer({ outingId }: { outingId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function answer(accept: boolean) {
    setError(null);
    startTransition(async () => {
      const result = await answerClosingAction(outingId, accept);
      if (result.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Button type="button" disabled={pending} onClick={() => answer(true)}>
          Aceito encerrar
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={() => answer(false)}>
          Não aceito
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function OfferOwnershipButton({ outingId, personId, name }: { outingId: string; personId: string; name: string }) {
  return (
    <ConfirmAction
      label="Passar o rolê"
      confirmLabel="Sim, oferecer"
      question={`Oferecer o rolê para ${name}? A pessoa precisa aceitar; até lá, você continua como dono. Quem assume cobra, encerra e decide o rolê.`}
      variant="ghost"
      size="sm"
      run={() => offerOwnershipAction(outingId, personId)}
    />
  );
}

/** The open offer of the outing: the chosen person answers it, and the owner can take it back. */
export function OwnershipOffer({ outingId, transferId, fromName, toName, forMe }: { outingId: string; transferId: string; fromName: string; toName: string; forMe: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(work: () => Promise<LifecycleState>) {
    setError(null);
    startTransition(async () => {
      const result = await work();
      if (result.error) setError(result.error);
    });
  }

  return (
    <div className="card-surface flex flex-col gap-3 p-5">
      {forMe ? (
        <>
          <p className="text-sm">
            <span className="font-semibold">{fromName}</span> quer passar este rolê para você. Quem é dono cobra, encerra e decide o rolê. Aceita?
          </p>
          <div className="flex gap-2">
            <Button type="button" disabled={pending} onClick={() => run(() => answerOwnershipAction(outingId, transferId, true))}>
              Aceitar
            </Button>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => answerOwnershipAction(outingId, transferId, false))}>
              Recusar
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm">
            Você ofereceu o rolê para <span className="font-semibold">{toName}</span> e espera a resposta. Até lá, você continua como dono.
          </p>
          <Button type="button" variant="secondary" className="self-start" disabled={pending} onClick={() => run(() => cancelOwnershipAction(outingId, transferId))}>
            Cancelar oferta
          </Button>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
