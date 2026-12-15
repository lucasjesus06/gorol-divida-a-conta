"use client";

import { useActionState, useState, useTransition } from "react";
import { ActionDialog } from "@/components/motion/ActionDialog";
import { haptic } from "@/components/motion/haptics";
import { Dialog } from "@/components/motion/Overlay";
import { haptics } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import { DELETE_OUTING_CONFIRMATION } from "@/domain/outing-deletion";
import {
  answerClosingAction,
  answerOwnershipAction,
  cancelInviteAction,
  cancelOwnershipAction,
  closeOutingAction,
  deleteOutingAction,
  leaveAsNotParticipantAction,
  leaveOutingAction,
  offerOwnershipAction,
  removalChoicesAction,
  removeAsNotParticipantAction,
  removeParticipantAction,
  requestClosingAction,
  type LifecycleState,
  type RemovalChoices,
} from "./lifecycle-actions";

/** A button that asks "are you sure?" in a dialog before running the action, and shows the rule's message when it refuses. */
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
      setAsking(false);
      if (result.error) {
        setError(result.error);
        haptic(haptics.error);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" size={size} variant={variant} disabled={disabled} aria-haspopup="dialog" onClick={() => setAsking(true)}>
        {label}
      </Button>
      <Dialog open={asking} onClose={() => !pending && setAsking(false)} title={label} destructive>
        <p className="text-sm leading-[1.45] text-muted-foreground">{question}</p>
        <div className="mt-2.5 grid w-full grid-cols-2 gap-2.5">
          <Button type="button" variant="secondary" className="h-12 text-[15px]" disabled={pending} onClick={() => setAsking(false)}>
            Cancelar
          </Button>
          <Button type="button" variant="hero" className="h-12 text-[15px]" loading={pending} onClick={confirm}>
            {confirmLabel}
          </Button>
        </div>
      </Dialog>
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

/**
 * Taking someone out, like removing a member of a group: the owner chooses between "adicionado por engano" (their part
 * goes to the others) and "remover mantendo as contas" (what is open goes on between the people). The choices are read
 * when the dialog opens.
 */
export function RemoveParticipantButton({ outingId, personId, name }: { outingId: string; personId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<RemovalChoices | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function ask() {
    haptic(haptics.touch);
    setOpen(true);
    setChoices(null);
    setError(null);
    startTransition(async () => setChoices(await removalChoicesAction(outingId, personId)));
  }

  function remove(run: () => Promise<LifecycleState>) {
    setError(null);
    startTransition(async () => {
      const result = await run();
      if (result.error) {
        setError(result.error);
        haptic(haptics.error);
        return;
      }
      setOpen(false);
    });
  }

  const mistake = choices?.mistake;
  const keeping = choices?.keeping;
  return (
    <div className="flex flex-col gap-2">
      <Button type="button" size="sm" variant="ghost" aria-haspopup="dialog" onClick={ask}>
        Remover
      </Button>
      <Dialog open={open} onClose={() => !pending && setOpen(false)} title={`Tirar ${name} do rolê?`} destructive>
        {!choices ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : choices.error ? (
          <p role="alert" className="text-sm text-destructive">
            {choices.error}
          </p>
        ) : (
          <div className="flex w-full flex-col gap-3 text-left">
            {mistake?.allowed && (
              <div className="flex flex-col gap-2 rounded-2xl border border-border p-3">
                <p className="text-sm leading-[1.45] text-muted-foreground">
                  <b className="text-foreground">Foi adicionado por engano.</b> A parte dele ({mistake.shareText}) é dividida entre os outros, e todos são avisados.
                </p>
                <Button type="button" variant="secondary" disabled={pending} onClick={() => remove(() => removeAsNotParticipantAction(outingId, personId))}>
                  Remover por engano
                </Button>
              </div>
            )}
            <div className="flex flex-col gap-2 rounded-2xl border border-border p-3">
              <p className="text-sm leading-[1.45] text-muted-foreground">
                <b className="text-foreground">Remover mantendo as contas.</b>{" "}
                {keeping?.allowed
                  ? keeping.staysOpen.length > 0
                    ? `O que está em aberto continua entre as pessoas: ${keeping.staysOpen.join("; ")}.`
                    : "Não há nada em aberto com esta pessoa."
                  : keeping?.reason}
              </p>
              {keeping?.allowed && (
                <Button type="button" variant="hero" loading={pending} onClick={() => remove(() => removeParticipantAction(outingId, personId))}>
                  Remover
                </Button>
              )}
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="button" variant="ghost" className="h-11 w-full" disabled={pending} onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </Dialog>
    </div>
  );
}

/** Takes out someone who has not come in yet: an invite waiting or declined, or a guest who never used the link. */
export function CancelInviteButton({ outingId, participantId, name, invited }: { outingId: string; participantId: string; name: string; invited: boolean }) {
  return (
    <ConfirmAction
      label={invited ? "Cancelar convite" : "Remover"}
      confirmLabel={invited ? "Sim, cancelar" : "Sim, remover"}
      question={invited ? `Cancelar o convite de ${name}? Se a pessoa tentar aceitar depois, verá que foi cancelado.` : `Tirar ${name} da lista? O nome some do link do rolê.`}
      variant="ghost"
      size="sm"
      run={() => cancelInviteAction(outingId, participantId)}
    />
  );
}

/** Leaving does not take away any responsibility: what is still open goes on between the people, and the question says so. */
export function LeaveOutingButton({ outingId, staysOpen }: { outingId: string; /** "você deve R$ 30,00 a Maria", one per person. */ staysOpen: string[] }) {
  return (
    <ConfirmAction
      label="Sair do rolê"
      confirmLabel="Sim, sair"
      question={
        staysOpen.length === 0
          ? "Você deixa de participar deste rolê. Confirma?"
          : `Sair não acerta as contas: ${staysOpen.join("; ")}. Isso continua entre vocês e aparece no seu Resumo. Confirma?`
      }
      run={() => leaveOutingAction(outingId)}
    />
  );
}

/** "Não reconheço este rolê / fui adicionado por engano": only for someone who left no trace in the outing. */
export function NotRecognizedButton({ outingId, shareText }: { outingId: string; shareText: string }) {
  return (
    <ConfirmAction
      label="Não reconheço este rolê"
      confirmLabel="Sim, sair"
      question={`Se você sair dizendo que não participou, sua parte (${shareText}) será dividida entre os outros, e todos serão avisados. Confirma?`}
      run={() => leaveAsNotParticipantAction(outingId)}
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

/** Only offered while the outing has nothing in it (no expense, payment or other person). Deleting cannot be undone, so the owner types the word. */
export function DeleteOutingButton({ outingId }: { outingId: string }) {
  const [state, action, pending] = useActionState<LifecycleState, FormData>(deleteOutingAction, {});
  return (
    <ActionDialog label="Excluir rolê" title="Excluir o rolê?" description="O rolê é apagado de vez, sem como desfazer. Como não tem despesa, pagamento nem outras pessoas, nada de ninguém se perde." variant="ghost">
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="outingId" value={outingId} />
        <label className="flex flex-col gap-2 text-sm font-medium">
          Para confirmar, digite {DELETE_OUTING_CONFIRMATION}
          <input name="confirmation" required autoComplete="off" autoCapitalize="characters" className={inputClass} />
        </label>
        {state.error && (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}
        <Button type="submit" variant="destructive" loading={pending}>
          Excluir de vez
        </Button>
      </form>
    </ActionDialog>
  );
}
