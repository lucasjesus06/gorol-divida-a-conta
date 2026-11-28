"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field-styles";
import {
  approveRequestAction,
  createInviteAction,
  dismissInviteAction,
  previewRemovalAction,
  rejectRequestAction,
  removeAccessAction,
  restoreAccessAction,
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

  return (
    <li className="card-surface flex flex-col gap-3 p-4">
      <div>
        <p className="font-semibold">{request.name}</p>
        <p className="text-sm text-muted-foreground">{request.email}</p>
        <p className="text-sm text-muted-foreground">{request.phone}</p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <form action={approve}>
          <input type="hidden" name="id" value={request.id} />
          <Button type="submit" className="w-full" disabled={approving || rejecting}>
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

export function RestoreAccessButton({ personId }: { personId: string }) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(restoreAccessAction, {});

  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="personId" value={personId} />
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        Restaurar acesso
      </Button>
      {state.error && (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}

/** Looks at what stays open first, then lets the admin choose between keeping the data and erasing it. */
export function RemoveAccess({ personId, name, revoked }: { personId: string; name: string; revoked: boolean }) {
  const [look, lookAction, looking] = useActionState<RemovalPreviewState, FormData>(previewRemovalAction, {});
  const [state, action, pending] = useActionState<AdminActionState, FormData>(removeAccessAction, {});
  const preview = look.preview;

  if (!preview) {
    return (
      <form action={lookAction} className="flex flex-col items-end gap-1">
        <input type="hidden" name="personId" value={personId} />
        <Button type="submit" variant="ghost" size="sm" disabled={looking}>
          {revoked ? "Apagar dados…" : "Remover acesso…"}
        </Button>
        {look.error && (
          <p role="alert" className="text-xs text-destructive">
            {look.error}
          </p>
        )}
      </form>
    );
  }

  const owns = preview.ownedActiveOutings.length > 0;
  return (
    <form action={action} className="flex w-full flex-col gap-3 rounded-2xl border border-border p-4">
      <input type="hidden" name="personId" value={personId} />
      <p className="font-semibold">Remover {name}</p>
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
      {owns && <p className="text-sm text-destructive">É dona de {preview.ownedActiveOutings.join(", ")}: para apagar os dados, o rolê precisa ser encerrado antes.</p>}
      <fieldset className="flex flex-col gap-2 text-sm">
        {!revoked && (
          <label className="flex items-start gap-2">
            <input type="radio" name="mode" value="keep" defaultChecked className="mt-1" />
            <span>
              <span className="font-semibold">Só remover o acesso.</span> A pessoa não entra mais; os dados e o histórico ficam como estão, e o acesso pode ser restaurado.
            </span>
          </label>
        )}
        <label className="flex items-start gap-2">
          <input type="radio" name="mode" value="erase" defaultChecked={revoked} disabled={owns} className="mt-1" />
          <span>
            <span className="font-semibold">Remover o acesso e apagar os dados pessoais.</span> Nome, telefone, chaves Pix, foto e login são apagados; o histórico das despesas fica como &quot;Pessoa removida&quot;.{" "}
            <span className="font-semibold">Não tem volta.</span>
          </span>
        </label>
      </fieldset>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Para confirmar, digite REMOVER
        <input name="confirmation" required autoComplete="off" className={inputClass} />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" variant="destructive" disabled={pending}>
        Confirmar
      </Button>
    </form>
  );
}
