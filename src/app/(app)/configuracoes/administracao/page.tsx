import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { inviteState } from "@/domain/access";
import { listAccessRequests, listAccounts, listInvites } from "@/server/access";
import { requireSuperAdmin } from "@/server/auth";
import { listBannedPeople } from "@/server/bans";
import { getReadingSummary } from "@/server/ocr-readings";
import type { OcrQrOutcome, OcrSource, OcrSummary } from "@/domain/ocr-reading";
import { AccountActions, DismissInviteButton, InviteCreator, LiftBanButton, RequestCard, RevokeInviteButton } from "./admin-panel";

export const metadata: Metadata = {
  title: "Administração · GoRolê",
};

const inviteLabels = { usable: "Aguardando uso", used: "Usado", revoked: "Revogado", expired: "Vencido" } as const;
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

async function AdminContent() {
  const me = await requireSuperAdmin();
  const [requests, invites, accounts, banned, readings] = await Promise.all([listAccessRequests(), listInvites(), listAccounts(), listBannedPeople(), getReadingSummary()]);
  const pending = requests.filter((request) => request.status === "pending");
  const now = new Date();

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Pedidos de acesso</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum pedido esperando.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {pending.map((request) => (
              <RequestCard
                key={request.id}
                request={{
                  id: request.id,
                  name: request.name,
                  email: request.email,
                  phone: request.phone,
                }}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Convites</h2>
        <InviteCreator />
        <ul className="flex flex-col gap-2">
          {invites.map((invite) => (
            <li key={invite.id} className="card-surface flex items-center justify-between p-3 text-sm">
              <span>{dateFormat.format(invite.createdAt)}</span>
              <span className="flex items-center gap-3">
                <span className="text-muted-foreground">{inviteLabels[inviteState(invite, now)]}</span>
                {inviteState(invite, now) === "usable" ? <RevokeInviteButton inviteId={invite.id} /> : <DismissInviteButton inviteId={invite.id} />}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Contas aprovadas</h2>
        <ul className="flex flex-col gap-2">
          {accounts.map((account) => (
            <li key={account.id} className="card-surface flex flex-col gap-3 p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{account.displayName}</span>
                  <span className="text-muted-foreground">{account.phone}</span>
                </span>
                {account.accessRevokedAt && <span className="shrink-0 rounded-full bg-destructive/15 px-3 py-1 text-xs font-semibold text-destructive">Banido</span>}
                {account.isSuperAdmin && <span className="shrink-0 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-glow">Super admin</span>}
              </div>
              {!account.isSuperAdmin && account.id !== me.personId && (
                <AccountActions personId={account.id} name={account.displayName} banned={account.accessRevokedAt !== null} />
              )}
            </li>
          ))}
        </ul>
      </section>

      <ReadingSummary summary={readings} />

      {banned.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Banidos</h2>
          <ul className="flex flex-col gap-2">
            {banned.map((entry) => (
              <li key={entry.personId} className="card-surface flex items-center justify-between gap-3 p-3 text-sm">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{entry.name}</span>
                  <span className="truncate text-muted-foreground">{entry.contacts.join(" · ")}</span>
                  <span className="text-muted-foreground">desde {dateFormat.format(entry.since)}</span>
                </span>
                <LiftBanButton personId={entry.personId} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const sourceLabels: Record<OcrSource, string> = { photo: "Foto", print: "Print", pdf_text: "PDF com texto", pdf_scan: "PDF escaneado", qr_sefaz: "QR Code (SEFAZ)" };
const qrOutcomeLabels: Record<OcrQrOutcome, string> = { found: "nota trazida", captcha: "pediu captcha", test_note: "nota de teste", unknown_page: "página desconhecida", failed: "falhou" };
const issueLabels: Record<string, string> = {
  not_a_pix_receipt: "Não é comprovante de Pix",
  scheduled_pix: "Pix agendado",
  amount_unreadable: "Valor ilegível",
  amount_differs: "Valor diferente",
  recipient_unreadable: "Destinatário ilegível",
  recipient_differs: "Destinatário diferente",
  date_unreadable: "Data ilegível",
  date_after_payment: "Data depois do pagamento",
  date_too_old: "Data antiga demais",
  code_unreadable: "Código ilegível",
  code_already_used: "Código já usado",
};
const share = (part: number, whole: number) => (whole === 0 ? "—" : `${Math.round((part / whole) * 100)}%`);

/** How the document reader did in the last 30 days: numbers only, nothing about who read what. */
function ReadingSummary({ summary }: { summary: OcrSummary }) {
  const { notes, receipts } = summary;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Leitura de documentos</h2>
      <p className="text-sm text-muted-foreground">Últimos 30 dias. Só números: nenhuma foto, texto lido ou nome é guardado.</p>
      <div className="card-surface flex flex-col gap-2 p-3 text-sm">
        <p className="font-semibold">Notinhas: {notes.read} lidas</p>
        <p>
          Recusadas por não parecer nota: {notes.refused} ({share(notes.refused, notes.read)})
        </p>
        <p>
          Total sugerido mantido ao salvar: {notes.totalKept} de {notes.saved} ({share(notes.totalKept, notes.saved)})
        </p>
        <p>
          &quot;A leitura acertou?&quot;: {notes.good} sim de {notes.rated} respostas ({share(notes.good, notes.rated)}) · erraram total {notes.wrong.total}, itens {notes.wrong.items}, nome do lugar {notes.wrong.place}
        </p>
        <ul className="text-muted-foreground">
          {(Object.keys(sourceLabels) as OcrSource[])
            .filter((source) => notes.bySource[source].read > 0)
            .map((source) => (
              <li key={source}>
                {sourceLabels[source]}: {notes.bySource[source].read} lidas · total mantido em {notes.bySource[source].totalKept} de {notes.bySource[source].saved}
              </li>
            ))}
        </ul>
        {notes.qrByState.length > 0 && (
          <>
            <p className="font-semibold">Notas com QR Code, por estado</p>
            <ul className="text-muted-foreground">
              {notes.qrByState.map(({ state, outcomes }) => (
                <li key={state}>
                  {state}:{" "}
                  {(Object.keys(qrOutcomeLabels) as OcrQrOutcome[])
                    .filter((outcome) => outcomes[outcome] > 0)
                    .map((outcome) => `${qrOutcomeLabels[outcome]} ${outcomes[outcome]}`)
                    .join(" · ")}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="card-surface flex flex-col gap-2 p-3 text-sm">
        <p className="font-semibold">Comprovantes de Pix: {receipts.read} lidos</p>
        <p>
          Aceitos sozinhos {receipts.outcomes.settled} · para o credor avaliar {receipts.outcomes.review} · recusados {receipts.outcomes.refused}
        </p>
        {receipts.issues.length > 0 && (
          <ul className="text-muted-foreground">
            {receipts.issues.map((issue) => (
              <li key={issue.code}>
                {issueLabels[issue.code] ?? issue.code}: {issue.count}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-sm text-muted-foreground">Tempo de leitura (mediana): {summary.medianMs === null ? "—" : `${(summary.medianMs / 1000).toFixed(1)} s`}</p>
    </section>
  );
}

export default function AdminPage() {
  return (
    <>
      <PageHeader
        title="Administração"
        description="Pedidos de acesso, convites, contas e a leitura de documentos. Só o super administrador derruba o acesso, bane ou limpa os dados de alguém."
        backHref="/configuracoes"
      />
      <Suspense fallback={null}>
        <AdminContent />
      </Suspense>
    </>
  );
}
