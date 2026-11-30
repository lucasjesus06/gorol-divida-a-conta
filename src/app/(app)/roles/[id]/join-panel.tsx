"use client";

import { useActionState, useEffect, useState, useSyncExternalStore } from "react";
import { Avatar } from "@/components/common/Avatar";
import { haptic } from "@/components/motion/haptics";
import { QrReveal } from "@/components/motion/QrReveal";
import { useToast } from "@/components/motion/Toast";
import { durations, haptics } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  createJoinLinkAction,
  decideJoinRequestAction,
  releaseParticipantAction,
  revokeJoinLinkAction,
  type JoinDecisionState,
  type JoinLinkState,
  type JoinManageState,
} from "./join-actions";
import "./outing-people.css";

const subscribe = () => () => {};
const canShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

/**
 * Generates the outing link: the QR code draws itself, then the address shows once, with copy and share. The link only
 * confirms who the owner already added, so before adding anybody there is no link, no QR code and sharing is off.
 */
export function JoinLinkPanel({
  outingId,
  activeUntil,
  hasPeople,
  onAddPeople,
}: {
  outingId: string;
  activeUntil: string | null;
  /** Somebody besides the owner is on the list. */
  hasPeople: boolean;
  onAddPeople: () => void;
}) {
  const [created, create, creating] = useActionState<JoinLinkState, FormData>(createJoinLinkAction, {});
  const [revoked, revoke, revoking] = useActionState<JoinManageState, FormData>(revokeJoinLinkAction, {});
  const shareAvailable = useSyncExternalStore(subscribe, canShare, () => false);
  const [copied, setCopied] = useState<string | null>(null);
  const error = created.error ?? revoked.error;

  useEffect(() => {
    if (created.url) haptic(haptics.success);
  }, [created]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), durations.copied);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!hasPeople) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-center text-sm leading-[1.45] text-muted-foreground">
          Adicione as pessoas do rolê antes de compartilhar. O link serve para cada uma confirmar o próprio nome e telefone.
        </p>
        <div className="people-two">
          <Button type="button" variant="secondary" size="lg" disabled>
            Compartilhar
          </Button>
          <Button type="button" variant="hero" size="lg" onClick={onAddPeople}>
            Adicionar pessoas
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-center text-sm leading-[1.45] text-muted-foreground">
        {activeUntil && !created.url
          ? `Há um link ativo até ${activeUntil}. Por segurança ele só aparece na hora de gerar; para ver de novo, gere outro.`
          : "Gere um link e compartilhe no grupo do WhatsApp ou mostre o QR code. Ele vale 3 dias."}
      </p>
      <QrReveal text={created.url ?? null} label="QR code para entrar no rolê" />
      {created.url && (
        <>
          <div className="link-row">
            <input readOnly value={created.url} aria-label="Link do rolê" onFocus={(event) => event.currentTarget.select()} />
            <button
              type="button"
              className={cn("link-copy", copied === created.url && "link-copied")}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(created.url as string);
                  setCopied(created.url as string);
                  haptic(haptics.touch);
                } catch {
                  // Without clipboard access the address stays selected in the field, to copy by hand.
                  document.querySelector<HTMLInputElement>(".link-row input")?.select();
                }
              }}
            >
              {copied === created.url ? "✓ Copiado" : "Copiar"}
            </button>
          </div>
          <p className="link-note">Por segurança, o link só aparece agora. Para ver de novo, gere outro.</p>
        </>
      )}
      {error && (
        <p role="alert" className="text-center text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="people-two">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          disabled={!shareAvailable || !created.url}
          onClick={() => created.url && navigator.share({ title: "Entre no rolê", url: created.url })}
        >
          Compartilhar
        </Button>
        <form action={create} className="contents">
          <input type="hidden" name="outingId" value={outingId} />
          <Button type="submit" variant="hero" size="lg" loading={creating}>
            {activeUntil || created.url ? "Gerar novo link" : "Gerar link"}
          </Button>
        </form>
      </div>
      {activeUntil && (
        <form action={revoke}>
          <input type="hidden" name="outingId" value={outingId} />
          <Button type="submit" variant="ghost" className="h-11 w-full" loading={revoking}>
            Revogar o link ativo
          </Button>
        </form>
      )}
    </div>
  );
}

/** A request to join; the list it is in sends the decision and tells the result. */
export function JoinRequestItem({
  outingId,
  request,
  fresh,
  decide,
  deciding,
}: {
  outingId: string;
  request: { id: string; name: string };
  /** Arrived after the page was open: it pops in. */
  fresh?: boolean;
  decide: (formData: FormData) => void;
  /** This card's decision is on its way: the card slides away. */
  deciding: boolean;
}) {
  return (
    <li className={cn("join-request", fresh && "join-request-new", deciding && "join-request-out")}>
      <Avatar name={request.name} className="size-7 text-xs ring-0" />
      <span className="join-request-info">
        <b>{request.name} pediu para entrar</b>
        <span>Telefone conferido</span>
      </span>
      <form action={decide} className="flex gap-1.5">
        <input type="hidden" name="outingId" value={outingId} />
        <input type="hidden" name="requestId" value={request.id} />
        <Button type="submit" name="decision" value="reject" variant="secondary" className="h-[34px] rounded-[14px] px-3 text-[12.5px]" disabled={deciding}>
          Recusar
        </Button>
        <Button type="submit" name="decision" value="approve" variant="hero" className="h-[34px] rounded-[14px] px-3 text-[12.5px]" disabled={deciding}>
          Aprovar
        </Button>
      </form>
    </li>
  );
}

/** The decision on requests, kept by the list so the result is told even after the card is gone. */
export function useJoinDecision(names: Map<string, string>) {
  const [state, action, pending] = useActionState<JoinDecisionState, FormData>(decideJoinRequestAction, {});
  const [deciding, setDeciding] = useState<{ id: string; name?: string } | null>(null);
  const toast = useToast();
  const approved = Boolean(state.approved);

  useEffect(() => {
    if (state.notice) toast({ text: state.notice, person: approved ? deciding?.name : undefined, vibrate: approved ? haptics.success : haptics.tap });
    if (state.error) toast({ text: state.error, vibrate: haptics.error });
    // The toast follows each answer of the server, not the card being decided.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, toast]);

  const decide = (formData: FormData) => {
    const id = String(formData.get("requestId"));
    setDeciding({ id, name: names.get(id) });
    action(formData);
  };
  return { decide, decidingId: pending && !state.error ? (deciding?.id ?? null) : null };
}

export function ReleaseButton({ outingId, participantId }: { outingId: string; participantId: string }) {
  const [state, action, pending] = useActionState<JoinManageState, FormData>(releaseParticipantAction, {});
  return (
    <form action={action} className="ml-auto flex flex-col items-end gap-1">
      <input type="hidden" name="outingId" value={outingId} />
      <input type="hidden" name="participantId" value={participantId} />
      <Button type="submit" variant="ghost" size="sm" loading={pending}>
        Liberar nome
      </Button>
      {state.error && (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
