"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { Avatar } from "@/components/common/Avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { inputClass } from "@/components/ui/field-styles";
import {
  approveRequestAction,
  banAccessAction,
  createInviteAction,
  dismissInviteAction,
  dropAccessAction,
  eraseDataAction,
  liftBanAction,
  previewRemovalAction,
  rejectRequestAction,
  revokeInviteAction,
  type AdminActionState,
  type RemovalPreviewState,
} from "./actions";

export type PendingRequest = {
  id: string;
  name: string;
  email: string;
  phone: string;
};

export function RequestCard({ request }: { request: PendingRequest }) {
  const [approved, approve, approving] = useActionState<AdminActionState, FormData>(approveRequestAction, {});
  const [rejected, reject, rejecting] = useActionState<AdminActionState, FormData>(rejectRequestAction, {});
  const error = approved.error ?? rejected.error;
  const leaving = (approving || rejecting) && !error;

  return (
    <li className={cn("card-surface flex flex-col gap-3 p-4", leaving && "motion-leave")}>
      <div className="flex items-center gap-3">
        <Avatar name={request.name} size="sm" className="ring-0" />
        <div className="min-w-0">
          <p className="font-semibold">{request.name}</p>
          <p className="truncate text-sm text-muted-foreground">{request.email}</p>
          <p className="text-sm text-muted-foreground">{request.phone}</p>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <form action={approve}>
          <input type="hidden" name="id" value={request.id} />
          <Button type="submit" variant="hero" className="w-full" disabled={approving || rejecting}>
            Aprovar
          </Button>
        </form>
        <form action={reject} className="flex gap-2">
          <input type="hidden" name="id" value={request.id} />
          <input name="note" placeholder="Motivo (opcional)" maxLength={200} className={inputClass} />
          <Button type="submit" variant="secondary" disabled={approving || rejecting}>
            Recusar
          </Button>
        </form>
      </div>
    </li>
  );
}

export function InviteCreator() {
  const [state, action, pending] = useActionState<AdminActionState>(createInviteAction, {});
  const link = state.invitePath ? `${window.location.origin}${state.invitePath}` : null;

  return (
    <form action={action} className="flex flex-col gap-3">
      <Button type="submit" disabled={pending}>
        Gerar convite
      </Button>
      {link && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">Copie agora: o link não aparece de novo.</p>
          <input readOnly value={link} onFocus={(event) => event.currentTarget.select()} className={inputClass} />
        </div>
      )}
    </form>
  );
}

export function RevokeInviteButton({ inviteId }: { inviteId: string }) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(revokeInviteAction, {});

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={inviteId} />
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        Revogar
      </Button>
      {state.error && (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function DismissInviteButton({ inviteId }: { inviteId: string }) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(dismissInviteAction, {});

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={inviteId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending} aria-label="Fechar este convite e tirá-lo da lista">
        Fechar
      </Button>
      {state.error && (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}

function ErrorLine({ message }: { message?: string }) {
  return (
    message && (
      <p role="alert" className="text-xs text-destructive">
        {message}
      </p>
    )
  );
}

/** Derrubar acesso: one click; the person only has to log in again. */
export function DropAccessButton({ personId, onStart }: { personId: string; onStart?: () => void }) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(dropAccessAction, {});

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="personId" value={personId} />
      <Button type="submit" variant="secondary" size="sm" disabled={pending} onClick={onStart} aria-label="Derrubar o acesso: a pessoa terá de entrar de novo">
        Derrubar acesso
      </Button>
      <ErrorLine message={state.error} />
    </form>
  );
}

export function LiftBanButton({ personId }: { personId: string }) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(liftBanAction, {});

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="personId" value={personId} />
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        Remover banimento
      </Button>
      <ErrorLine message={state.error} />
    </form>
  );
}

const copy = {
  ban: {
    open: "Banir…",
    title: "Banir",
    word: "BANIR",
    what: "A pessoa perde o acesso agora e não consegue mais se cadastrar nem entrar com este e-mail ou telefone. Os dados e o histórico ficam como estão. O banimento pode ser removido depois.",
    action: banAccessAction,
  },
  erase: {
    open: "Limpar dados…",
    title: "Limpar dados de",
    word: "LIMPAR",
    what: "A pessoa é derrubada e o login é apagado: para voltar, precisa pedir acesso de novo e criar um cadastro novo. Nome, telefone, chaves Pix e foto são apagados; o histórico das despesas que ela dividiu com outras pessoas continua, como “Pessoa removida”, porque os saldos dos outros dependem dele. Não tem volta.",
    action: eraseDataAction,
  },
} as const;

/** Banir and Limpar dados: the panel opens already showing what stays open, then asks for the typed word. */
function RemovalPanel({ kind, personId, name, onCancel }: { kind: "ban" | "erase"; personId: string; name: string; onCancel: () => void }) {
  const [look, lookAction] = useActionState<RemovalPreviewState, FormData>(previewRemovalAction, {});
  const [state, action, pending] = useActionState<AdminActionState, FormData>(copy[kind].action, {});
  const text = copy[kind];
  const preview = look.preview;

  useEffect(() => {
    const data = new FormData();
    data.set("personId", personId);
    startTransition(() => lookAction(data));
  }, [lookAction, personId]);

  if (!preview) {
    return look.error ? <ErrorLine message={look.error} /> : <p className="text-xs text-muted-foreground">Conferindo o que está em aberto…</p>;
  }

  return (
    <form action={action} className="flex w-full flex-col gap-3 rounded-2xl border border-border p-4">
      <input type="hidden" name="personId" value={personId} />
      <p className="font-semibold">
        {text.title} {name}
      </p>
      <p className="text-sm text-muted-foreground">{text.what}</p>
      {preview.openItems.length > 0 && (
        <div className="text-sm">
          <p className="font-semibold">O que continua em aberto com outras pessoas:</p>
          <ul className="list-disc pl-5 text-muted-foreground">
            {preview.openItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {kind === "erase" && preview.handovers.length > 0 && (
        <div className="text-sm">
          <p className="font-semibold">Rolês abertos que mudam de dono:</p>
          <ul className="list-disc pl-5 text-muted-foreground">
            {preview.handovers.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {kind === "erase" && preview.closures.length > 0 && (
        <div className="text-sm">
          <p className="font-semibold">Rolês abertos que serão encerrados, porque não há outra pessoa com conta para assumir:</p>
          <ul className="list-disc pl-5 text-muted-foreground">
            {preview.closures.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      <label className="flex flex-col gap-2 text-sm font-medium">
        Para confirmar, digite {text.word}
        <input name="confirmation" required autoComplete="off" className={inputClass} />
      </label>
      <ErrorLine message={state.error} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" variant="destructive" disabled={pending}>
          Confirmar
        </Button>
      </div>
    </form>
  );
}

/** What can be done to one account. Only one panel is open at a time: choosing another action replaces it. */
export function AccountActions({ personId, name, banned }: { personId: string; name: string; banned: boolean }) {
  const [open, setOpen] = useState<"ban" | "erase" | null>(null);
  const toggle = (kind: "ban" | "erase") => setOpen((current) => (current === kind ? null : kind));

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-start justify-end gap-2">
        {banned ? <LiftBanButton personId={personId} /> : <DropAccessButton personId={personId} onStart={() => setOpen(null)} />}
        {!banned && (
          <Button type="button" variant="ghost" size="sm" aria-expanded={open === "ban"} onClick={() => toggle("ban")}>
            {copy.ban.open}
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" aria-expanded={open === "erase"} onClick={() => toggle("erase")}>
          {copy.erase.open}
        </Button>
      </div>
      {open && <RemovalPanel key={open} kind={open} personId={personId} name={name} onCancel={() => setOpen(null)} />}
    </div>
  );
}
