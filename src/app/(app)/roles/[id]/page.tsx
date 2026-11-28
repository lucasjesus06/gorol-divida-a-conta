import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/common/Avatar";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { Pill } from "@/components/common/Pill";
import { ItemIcon } from "@/components/items/ItemIcon";
import { StatCard } from "@/components/common/StatCard";
import { Button } from "@/components/ui/button";
import { formatCents } from "@/domain/money";
import { DomainError } from "@/domain/domain-error";
import { cn } from "@/lib/utils";
import { isUuid } from "@/lib/uuid";
import { getRenderProfile } from "@/server/auth";
import { getActiveJoinLink, listJoinRequests } from "@/server/join";
import { getOutingBalances, type OutingBalancesView } from "@/server/balances";
import { listBills, type BillView } from "@/server/bills";
import { listExpenses, listPayers, type ExpenseView } from "@/server/expenses";
import { listPayerRequests, type PayerRequestView } from "@/server/payer-requests";
import { listPayments, type PaymentView } from "@/server/payments";
import { getActivePartnerId } from "@/server/shared-funds";
import { getCloseBlockers } from "@/server/outing-lifecycle";
import type { Blocker } from "@/domain/outing-closing";
import { getClosingVote, type ClosingVoteView } from "@/server/closing-votes";
import { CLOSING_VOTE_DAYS } from "@/domain/closing-vote";
import { getEffectiveSettings, getOutingSettings, type OutingSettingsView } from "@/server/outing-settings";
import { SettingsForm } from "./settings-form";
import { ClosingVoteAnswer, CloseOutingButton, LeaveOutingButton, OfferOwnershipButton, OwnershipOffer, RemoveParticipantButton, RequestClosingButton } from "./lifecycle-controls";
import { getOwnershipState } from "@/server/ownership";
import { getPhotoUrls, listFiles, type FileView } from "@/server/files";
import { FileList } from "@/components/files/FileList";
import { formatFileSize } from "@/domain/file-rules";
import { getOuting, type OutingDetail } from "@/server/outings";
import { SegmentedNav } from "@/components/motion/SegmentedNav";
import { ExpenseFab } from "@/components/outing/ExpenseFab";
import { OutingHeader } from "@/components/outing/OutingHeader";
import { JoinLinkPanel, ReleaseButton } from "./join-panel";
import { ContestPayment, DeclarePaymentForm, PixReveal, ResolvePayment } from "./pagamentos/payment-forms";
import { ReceiptSender } from "./pagamentos/receipt-sender";
import { RequestDecision } from "./despesas/request-item";
import { AddParticipantsRow } from "./participants-sheet";
import { JoinRequests, OutingSetup, ParticipantsCard } from "./outing-setup";
import { CloseAccountsButton, ReplayScene, type SceneData } from "./close-accounts";
import { PayerButton } from "./payer-button";

export const metadata: Metadata = {
  title: "Rolê · GoRolê",
};

const kindLabels = { event: "Pontual", recurring: "Recorrente" } as const;
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

type View = "resumo" | "despesas" | "acertos" | "pagamentos" | "participantes" | "convite" | "ajustes";

function parseView(value: string | string[] | undefined, isAdmin: boolean): View {
  if (value === "participantes") return "participantes";
  if (value === "despesas") return "despesas";
  if (value === "pagamentos") return "pagamentos";
  if (value === "acertos") return "acertos";
  if (value === "convite" && isAdmin) return "convite";
  if (value === "ajustes" && isAdmin) return "ajustes";
  return "resumo";
}

function Tabs({ outingId, view, isAdmin }: { outingId: string; view: View; isAdmin: boolean }) {
  const tabs: { view: View; label: string }[] = [
    { view: "resumo", label: "Resumo" },
    { view: "despesas", label: "Despesas" },
    { view: "acertos", label: "Acertos" },
    { view: "pagamentos", label: "Pagamentos" },
    { view: "participantes", label: "Participantes" },
    ...(isAdmin ? [{ view: "convite" as const, label: "Convite" }, { view: "ajustes" as const, label: "Ajustes" }] : []),
  ];

  return (
    <SegmentedNav
      label="Visões do rolê"
      current={view}
      enter
      className="mb-6"
      items={tabs.map((tab) => ({ key: tab.view, label: tab.label, href: `/roles/${outingId}?visao=${tab.view}` }))}
    />
  );
}

const smartExplanation = "Ninguém precisa pagar quem pagou a despesa original; só os saldos finais importam.";
const manualExplanation = "Cada um paga direto a quem deve, só descontando o que duas pessoas devem uma à outra neste rolê.";

/** What the "Fechar as contas" scene stages: the server balances, the expenses they came from and the route. */
function sceneData(me: string, balances: OutingBalancesView, expenses: ExpenseView[], route: "inteligente" | "manual"): SceneData {
  return {
    me,
    people: balances.balances.filter((balance) => balance.owedCents > 0 || balance.netCents !== 0).map(({ personId, name, owedCents, netCents }) => ({ personId, name, owedCents, netCents })),
    expenses: expenses
      .filter((expense) => expense.status === "active" && expense.splitMethod !== "pending")
      .map((expense) => ({ id: expense.id, description: expense.description, totalCents: expense.totalCents, payerName: expense.payers.map((payer) => (payer.personId === me ? "você" : payer.name)).join(", ") })),
    transfers: route === "manual" ? balances.manual : balances.smart,
    manualCount: balances.manual.length,
    route,
    explanation: route === "manual" ? manualExplanation : smartExplanation,
  };
}

/** How many of the latest expenses the summary lists before "Ver todas". */
const SUMMARY_EXPENSES = 4;

function Summary({
  outing,
  joinRequests,
  linkActiveUntil,
  scene,
  pendingPayerRequests,
  paymentsToConfirm,
  expenses,
  closeBlockers,
  closingVote,
  voteDays,
}: {
  outing: OutingDetail;
  joinRequests: { id: string; name: string }[];
  linkActiveUntil: string | null;
  scene: SceneData | null;
  pendingPayerRequests: number;
  paymentsToConfirm: number;
  expenses: ExpenseView[];
  closeBlockers: Blocker[] | null;
  closingVote: ClosingVoteView | null;
  voteDays: number;
}) {
  const active = expenses.filter((expense) => expense.status === "active");
  const total = active.reduce((sum, expense) => sum + expense.totalCents, 0);
  const joined = outing.participants.filter((participant) => participant.joined).length;
  const waiting = outing.participants.length - joined;
  const isAdmin = outing.role === "admin";

  return (
    <div className="flex flex-col gap-6">
      {isAdmin && outing.status === "active" ? (
        <OutingSetup outingId={outing.id} name={outing.name} icon={outing.icon} people={outing.participants} requests={joinRequests} linkActiveUntil={linkActiveUntil} />
      ) : (
        <ParticipantsCard people={outing.participants} />
      )}
      {active.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Total gasto no rolê: <span className="font-semibold text-foreground">{formatCents(total)}</span>
        </p>
      )}
      <section className="grid grid-cols-2 gap-3">
        <StatCard label="Participantes" value={joined} href={`/roles/${outing.id}?visao=participantes`} />
        <StatCard label="Despesas" value={active.length} href={`/roles/${outing.id}?visao=despesas`} />
        {isAdmin && (
          <StatCard
            label="Pedidos para aprovar"
            value={joinRequests.length}
            href={`/roles/${outing.id}?visao=convite`}
            highlight={joinRequests.length > 0}
          />
        )}
        {paymentsToConfirm > 0 && <StatCard label="Pagamentos a confirmar" value={paymentsToConfirm} href={`/roles/${outing.id}?visao=pagamentos`} highlight />}
        {isAdmin && (
          <StatCard
            label="Pedidos de pagante"
            value={pendingPayerRequests}
            href={`/roles/${outing.id}?visao=despesas`}
            highlight={pendingPayerRequests > 0}
          />
        )}
        {isAdmin && waiting > 0 && <StatCard label="Ainda não entraram" value={waiting} href={`/roles/${outing.id}?visao=participantes`} />}
      </section>
      {active.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[13px] font-bold uppercase tracking-[.06em] text-muted-foreground">Despesas</h2>
          <ul className="flex flex-col gap-2">
            {active.slice(0, SUMMARY_EXPENSES).map((expense) => (
              <li key={expense.id}>
                <Link href={`/roles/${outing.id}/despesas/${expense.id}`} className="motion-press flex items-center gap-3 rounded-[20px] border border-border bg-card/70 p-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-primary/20 text-lg">
                    <ItemIcon description={expense.description} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="truncate text-sm">{expense.description}</b>
                    <span className="text-xs text-muted-foreground">
                      {expense.payers.map((payer) => payer.name).join(", ")} pagou{expense.payers.length > 1 ? "ram" : ""}
                    </span>
                  </span>
                  <strong className="text-[15px] font-extrabold">{formatCents(expense.totalCents)}</strong>
                </Link>
              </li>
            ))}
          </ul>
          {active.length > SUMMARY_EXPENSES && (
            <Link href={`/roles/${outing.id}?visao=despesas`} className="text-sm font-semibold text-primary-glow">
              Ver todas as despesas
            </Link>
          )}
          {scene && scene.expenses.length > 0 && <CloseAccountsButton outingId={outing.id} name={outing.name} icon={outing.icon} data={scene} />}
        </section>
      )}
      {closingVote && <ClosingVotePanel outingId={outing.id} vote={closingVote} />}
      {closeBlockers && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Encerrar o rolê</h2>
          <AloneNotice outing={outing} />
          <div className="card-surface flex flex-col gap-3 p-5">
            {closeBlockers.length > 0 ? (
              <>
                <p className="text-sm text-muted-foreground">O rolê só encerra quando não há nada em aberto:</p>
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
                  {closeBlockers.map((blocker) => (
                    <li key={blocker.code}>{blocker.message}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Tudo acertado. Ao encerrar, ninguém lança mais nada aqui; o histórico continua disponível.</p>
            )}
            {closeBlockers.length === 0 ? (
              <CloseOutingButton outingId={outing.id} blocked={false} />
            ) : closingVote?.status === "open" ? (
              <p className="text-sm text-muted-foreground">Há um pedido de encerramento em andamento, acima.</p>
            ) : closeBlockers.every((blocker) => blocker.code === "open_balance") ? (
              <RequestClosingButton outingId={outing.id} days={voteDays} />
            ) : (
              <CloseOutingButton outingId={outing.id} blocked />
            )}
          </div>
        </section>
      )}
    </div>
  );
}

const decisionLabels = { pending: "aguardando", accepted: "aceitou", rejected: "não aceitou" } as const;
const voteDateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

function ClosingVotePanel({ outingId, vote }: { outingId: string; vote: ClosingVoteView }) {
  if (vote.status === "open") {
    return (
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Pedido de encerramento</h2>
        <div className="card-surface flex flex-col gap-3 p-5">
          <p className="text-sm text-muted-foreground">
            {vote.requestedBy.name} quer encerrar o rolê. A dívida entre as pessoas continua. Quem não responder até {voteDateFormat.format(vote.deadline)} aceita.
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {vote.choices.map((choice) => (
              <li key={choice.personId}>
                {choice.name}: {decisionLabels[choice.decision]}
              </li>
            ))}
          </ul>
          {vote.canAnswer && <ClosingVoteAnswer outingId={outingId} />}
        </div>
      </section>
    );
  }
  if (vote.status === "approved" || !vote.recentlyEnded) {
    return null;
  }
  return (
    <p className="card-surface p-4 text-sm text-muted-foreground">
      {vote.status === "rejected" ? "Alguém não aceitou encerrar o rolê, então ele continua aberto." : "Os saldos mudaram, então o pedido de encerramento foi cancelado."}
    </p>
  );
}

const requestStatusLabels = { pending: "Aguardando o dono", approved: "Aprovado", rejected: "Recusado" } as const;

function PayerRequests({ outing, requests }: { outing: OutingDetail; requests: PayerRequestView[] }) {
  const isAdmin = outing.role === "admin";
  if (requests.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">{isAdmin ? "Pedidos para virar pagante" : "Seus pedidos"}</h2>
      <ul className="flex flex-col gap-3">
        {requests.map((request) => (
          <li key={request.id} className="card-surface flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-semibold">{request.description}</span>
              <span className="font-bold">{formatCents(request.totalCents)}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {isAdmin ? `${request.requestedBy.name} pediu` : "Você pediu"}
              {request.targetExpenseId ? " para ajustar uma despesa já registrada" : " para registrar uma despesa nova"} ·{" "}
              {requestStatusLabels[request.status]}
            </p>
            <ul className="flex flex-col gap-1 text-sm">
              {request.payers.map((payer) => (
                <li key={payer.personId} className="flex justify-between">
                  <span>{payer.name} pagou</span>
                  <span className="font-semibold">{formatCents(payer.amountCents)}</span>
                </li>
              ))}
            </ul>
            {request.decisionNote && <p className="text-sm">Observação do dono: {request.decisionNote}</p>}
            {isAdmin && request.status === "pending" && <RequestDecision outingId={outing.id} requestId={request.id} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ExpensesView({
  outing,
  expenses,
  canRegister,
  requests,
  bills,
}: {
  outing: OutingDetail;
  expenses: ExpenseView[];
  canRegister: boolean;
  requests: PayerRequestView[];
  bills: BillView[];
}) {
  const openBills = bills.filter((bill) => bill.status !== "closed");
  return (
    <div className="flex flex-col gap-4">
      {outing.status === "active" && (
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={`/roles/${outing.id}/contas/nova`}>Nova conta</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href={canRegister ? `/roles/${outing.id}/despesas/nova` : `/roles/${outing.id}/despesas/pedir`}>
              {canRegister ? "Despesa com divisão manual" : "Pedir para virar pagante"}
            </Link>
          </Button>
          {canRegister && (
            <Button asChild variant="secondary">
              <Link href={`/roles/${outing.id}/despesas/lista`}>Lista de despesas</Link>
            </Button>
          )}
        </div>
      )}
      {openBills.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">Contas abertas</h2>
          <ul className="flex flex-col gap-2">
            {openBills.map((bill) => (
              <li key={bill.id}>
                <Link href={`/roles/${outing.id}/contas/${bill.id}`} className="card-surface flex items-center justify-between gap-3 p-4">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold">
                      <ItemIcon description={bill.description} />
                      {bill.description}
                    </span>
                    <span className="text-xs text-muted-foreground">{bill.status === "closing" ? "Aguardando aceite" : bill.mode === "direct" ? "Aguardando o fechamento" : "Lance e marque o que você consumiu"}</span>
                  </span>
                  <span className="font-bold">{formatCents(bill.totalCents)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <PayerRequests outing={outing} requests={requests} />
      {expenses.length === 0 ? (
        <p className="card-surface p-5 text-sm text-muted-foreground">
          {canRegister ? "Nenhuma despesa ainda. Registre a primeira." : "Nenhuma despesa registrada ainda."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {expenses.map((expense) => (
            <li key={expense.id}>
              <Link href={`/roles/${outing.id}/despesas/${expense.id}`} className="card-surface flex items-center justify-between gap-3 p-4">
                <span className="flex min-w-0 flex-col">
                  <span className={cn("truncate font-semibold", expense.status === "voided" && "line-through")}>
                    <ItemIcon description={expense.description} />
                    {expense.description}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {expense.payers.map((payer) => payer.name).join(", ")} pagou{expense.payers.length > 1 ? "ram" : ""}
                    {expense.status === "voided" ? " · anulada" : ""}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-bold">{formatCents(expense.totalCents)}</span>
                  {expense.status === "active" && expense.splitMethod === "pending" && <Pill>Falta dividir</Pill>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const paymentStatusLabels = { declared: "Aguardando confirmação", confirmed: "Confirmado", contested: "Contestado", rejected: "Recusado" } as const;

function PaymentsView({
  outing,
  payments,
  people,
  me,
  defaults,
  partner,
  receipts,
}: {
  outing: OutingDetail;
  payments: PaymentView[];
  receipts: FileView[];
  people: { personId: string; name: string }[];
  me: string;
  defaults: { toId?: string; amount?: string };
  partner?: { personId: string; name: string };
}) {
  return (
    <div className="flex flex-col gap-8">
      {outing.status === "active" && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Declarar um pagamento</h2>
          <div className="card-surface p-6">
            <DeclarePaymentForm outingId={outing.id} people={people} me={me} idempotencyKey={crypto.randomUUID()} defaults={defaults} partner={partner} />
          </div>
        </section>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Pagamentos do rolê</h2>
        {payments.length === 0 ? (
          <p className="card-surface p-5 text-sm text-muted-foreground">Nenhum pagamento declarado ainda.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {payments.map((payment) => (
              <li key={payment.id} className="card-surface flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold">
                    {payment.from.name} → {payment.to.name}
                  </span>
                  <span className="font-bold">{formatCents(payment.amountCents)}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {paymentStatusLabels[payment.status]}
                  {payment.onBehalfOf ? ` · em nome de ${payment.onBehalfOf.name}` : ""}
                </p>
                <FileList
                  revalidate={`/roles/${outing.id}`}
                  files={receipts
                    .filter((file) => file.subjectId === payment.id)
                    .map((file) => ({ id: file.id, name: file.name, sizeLabel: formatFileSize(file.sizeBytes), canRemove: false }))}
                />
                {payment.status === "contested" && payment.contestReason && (
                  <p className="text-sm text-destructive">Contestado: {payment.contestReason}</p>
                )}
                {payment.receipt && payment.receipt.issues.length > 0 && (
                  <div className="flex flex-col gap-1 rounded-2xl border border-destructive/40 p-3 text-sm">
                    <p className="font-semibold">O comprovante tem diferenças em relação ao pagamento declarado:</p>
                    <ul className="list-disc pl-5 text-muted-foreground">
                      {payment.receipt.issues.map((issue) => (
                        <li key={issue.code}>{issue.message}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {payment.from.id === me && (
                  <ReceiptSender canSend={payment.canSendReceipt} outingId={outing.id} paymentId={payment.id} creditorName={payment.to.name} amountCents={payment.amountCents} outingName={outing.name} />
                )}
                {payment.canResolve && <ResolvePayment outingId={outing.id} paymentId={payment.id} />}
                {payment.canContest && payment.contestableUntil && (
                  <ContestPayment outingId={outing.id} paymentId={payment.id} until={dateFormat.format(payment.contestableUntil)} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Alone in the outing there is nothing to divide or to pay: says so and takes the owner to where people are added. */
function AloneNotice({ outing }: { outing: OutingDetail }) {
  if (outing.participants.filter((participant) => participant.joined).length > 1) {
    return null;
  }
  return (
    <div className="card-surface flex flex-col gap-3 p-5">
      <p className="text-sm">
        <span className="font-semibold">Você está sozinho neste rolê.</span> Não há divisão a fazer nem pagamentos a distribuir neste formato. Para calcular, é preciso ter mais pessoas.
      </p>
      {outing.role === "admin" && outing.status === "active" && (
        <Button asChild variant="secondary" className="self-start">
          <Link href={`/roles/${outing.id}?visao=participantes`}>Adicionar pessoas</Link>
        </Button>
      )}
    </div>
  );
}

function SettlementsView({ outing, balances, me, route, scene }: { outing: OutingDetail; balances: OutingBalancesView; me: string; route: "inteligente" | "manual"; scene: SceneData }) {
  const transfers = route === "manual" ? balances.manual : balances.smart;
  const net = balances.mine.netCents;

  return (
    <div className="flex flex-col gap-8">
      <AloneNotice outing={outing} />
      <section className="card-surface flex flex-col gap-2 p-5">
        <h2 className="text-lg font-bold">{net < 0 ? "Você deve" : net > 0 ? "Você tem a receber" : "Você está em dia"}</h2>
        {net !== 0 && <p className="text-3xl font-extrabold">{formatCents(Math.abs(net))}</p>}
        {balances.mine.originalDebtCents > 0 && (
          <p className="text-sm text-muted-foreground">
            Devido {formatCents(balances.mine.originalDebtCents)} · pago {formatCents(balances.mine.paidCents)} · pendente {formatCents(balances.mine.pendingCents)}
          </p>
        )}
        {balances.otherOutingsWithDebt.length > 0 && (
          <p className="text-sm">
            Você também deve em outros rolês:{" "}
            {balances.otherOutingsWithDebt.map((other, index) => (
              <span key={other.outingId}>
                {index > 0 && ", "}
                <Link href={`/roles/${other.outingId}?visao=acertos`} className="font-semibold text-primary-glow hover:underline">
                  {other.name} ({formatCents(other.owedCents)})
                </Link>
              </span>
            ))}
            . Dá para quitar também.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Como acertar</h2>
          <div className="flex gap-2 text-sm">
            {(["inteligente", "manual"] as const).map((option) => (
              <Link
                key={option}
                href={`/roles/${outing.id}?visao=acertos&rota=${option}`}
                aria-current={route === option ? "page" : undefined}
                className={cn("rounded-full border px-3 py-1 font-semibold", route === option ? "border-primary-glow bg-primary/15" : "border-border text-muted-foreground")}
              >
                {option === "inteligente" ? "Rota inteligente" : "Rota manual"}
              </Link>
            ))}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {route === "inteligente"
            ? `Menos Pix possível: ${balances.smart.length} no total${balances.transfersSaved > 0 ? `, ${balances.transfersSaved} a menos que na rota manual` : ""}. ${smartExplanation}`
            : manualExplanation}
        </p>
        {scene.expenses.length > 0 && <ReplayScene outingId={outing.id} data={scene} />}
        {route === "inteligente" &&
          balances.sharedFundNotices.map((notice) => (
            <details key={`${notice.aId}-${notice.bId}`} className="card-surface p-4 text-sm">
              <summary className="cursor-pointer font-semibold">
                Por que não há transferência entre {notice.aId === me ? "você" : notice.a} e {notice.bId === me ? "você" : notice.b}?
              </summary>
              <p className="mt-2 text-muted-foreground">
                Porque eles têm despesas compartilhadas permanentes: a origem do dinheiro é a mesma (cônjuges, por exemplo), então não há por que um pagar o outro.
              </p>
            </details>
          ))}
        {transfers.length === 0 ? (
          <p className="card-surface p-5 text-sm text-muted-foreground">Nada a acertar neste rolê.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {transfers.map((transfer) => (
              <li key={`${transfer.fromId}-${transfer.toId}`} className="card-surface flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between gap-3">
                <span className="text-sm">
                  <span className="font-semibold">{transfer.fromId === me ? "Você" : transfer.from}</span> paga{" "}
                  <span className="font-semibold">{transfer.toId === me ? "você" : transfer.to}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-bold">{formatCents(transfer.amountCents)}</span>
                  {transfer.fromId === me && (
                    <Button asChild size="sm">
                      <Link href={`/roles/${outing.id}?visao=pagamentos&para=${transfer.toId}&valor=${(transfer.amountCents / 100).toFixed(2).replace(".", ",")}`}>Pagar</Link>
                    </Button>
                  )}
                </span>
                </div>
                {transfer.fromId === me && <PixReveal outingId={outing.id} toId={transfer.toId} amountCents={transfer.amountCents} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Saldo de cada um</h2>
        <ul className="flex flex-col gap-2">
          {balances.balances.map((balance) => (
            <li key={balance.personId} className="card-surface flex items-center justify-between gap-3 p-3 text-sm">
              <span className="font-semibold">{balance.personId === me ? "Você" : balance.name}</span>
              <span className={cn("font-bold", balance.netCents < 0 ? "text-destructive" : balance.netCents > 0 ? "text-primary-glow" : "text-muted-foreground")}>
                {balance.netCents < 0 ? "deve " : balance.netCents > 0 ? "recebe " : "em dia "}
                {balance.netCents !== 0 && formatCents(Math.abs(balance.netCents))}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Participants({ outing, payerIds, photos, candidates }: { outing: OutingDetail; payerIds: Set<string>; photos: Map<string, string>; candidates: Set<string> }) {
  const isAdmin = outing.role === "admin";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <ul className="flex flex-col gap-2">
          {outing.participants.map((participant) => (
            <li key={participant.id} className="card-surface flex items-center gap-3 p-3">
              <Avatar name={participant.displayName} size="sm" src={photos.get(participant.personId)} />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-semibold">
                  {participant.displayName}
                  {participant.role === "admin" && <span className="ml-2 text-xs font-normal text-muted-foreground">dono</span>}
                  {participant.role !== "admin" && payerIds.has(participant.personId) && (
                    <span className="ml-2 text-xs font-normal text-muted-foreground">pagante</span>
                  )}
                  {!participant.joined && <span className="ml-2 text-xs font-normal text-muted-foreground">ainda não entrou</span>}
                  {participant.accountRequested && <span className="ml-2 text-xs font-normal text-primary-glow">pediu cadastro</span>}
                </span>
                {participant.phone && <span className="text-xs text-muted-foreground">{participant.phone}</span>}
              </div>
              {participant.releasable && <ReleaseButton outingId={outing.id} participantId={participant.id} />}
              {outing.role === "admin" && participant.joined && participant.role !== "admin" && !payerIds.has(participant.personId) && (
                <PayerButton outingId={outing.id} personId={participant.personId} />
              )}
              {candidates.has(participant.personId) && <OfferOwnershipButton outingId={outing.id} personId={participant.personId} name={participant.displayName} />}
              {isAdmin && outing.status === "active" && participant.joined && participant.role !== "admin" && (
                <RemoveParticipantButton outingId={outing.id} personId={participant.personId} name={participant.displayName} />
              )}
            </li>
          ))}
        </ul>
      </section>
      {!isAdmin && outing.status === "active" && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Sair do rolê</h2>
          <div className="card-surface p-5">
            <LeaveOutingButton outingId={outing.id} />
          </div>
        </section>
      )}
      {isAdmin && outing.status === "active" && <AddParticipantsRow outingId={outing.id} names={outing.participants.map((participant) => participant.displayName)} />}
    </div>
  );
}

async function Invite({ outing, personId }: { outing: OutingDetail; personId: string }) {
  const [requests, link] = await Promise.all([listJoinRequests(personId, outing.id), getActiveJoinLink(personId, outing.id)]);

  return (
    <div className="flex flex-col gap-8">
      <JoinRequests outingId={outing.id} requests={requests.map((request) => ({ id: request.id, name: request.name }))} />
      {outing.status === "active" ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Link do rolê</h2>
          <div className="card-surface p-5">
            <JoinLinkPanel outingId={outing.id} activeUntil={link ? dateFormat.format(link.expiresAt) : null} />
          </div>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">Este rolê foi encerrado e não aceita novos participantes.</p>
      )}
    </div>
  );
}

async function OutingContent({ params, searchParams }: Pick<PageProps<"/roles/[id]">, "params" | "searchParams">) {
  const { id } = await params;
  if (!isUuid(id)) {
    notFound();
  }
  const profile = await getRenderProfile();

  let outing: OutingDetail;
  try {
    outing = await getOuting(profile.personId, id);
  } catch (error) {
    if (error instanceof DomainError && error.code === "outing_not_found") {
      notFound();
    }
    throw error;
  }

  const isAdmin = outing.role === "admin";
  const query = await searchParams;
  const view = parseView(query.visao, isAdmin);
  const needsSettings = view === "resumo" || view === "acertos";
  // Everything the view needs is read together; the vote is settled in the same round because it can close the outing.
  const [joinRequests, expenses, people, payerRequests, bills, payments, balances, closingVote, effective, outingSettings, photos] = await Promise.all([
    isAdmin && view === "resumo" ? listJoinRequests(profile.personId, id) : [],
    view === "resumo" || view === "despesas" || view === "acertos" ? listExpenses(profile.personId, id) : [],
    listPayers(profile.personId, id),
    view === "despesas" || view === "resumo" ? listPayerRequests(profile.personId, id) : [],
    view === "despesas" ? listBills(profile.personId, id) : [],
    view === "pagamentos" || view === "resumo" ? listPayments(profile.personId, id) : [],
    view === "acertos" || view === "resumo" ? getOutingBalances(profile.personId, id) : null,
    view === "resumo" ? getClosingVote(profile.personId, id) : null,
    needsSettings ? getEffectiveSettings(id) : null,
    view === "ajustes" && isAdmin ? getOutingSettings(profile.personId, id) : null,
    view === "participantes" ? getPhotoUrls(profile.personId, outing.participants.map((participant) => participant.personId)) : new Map<string, string>(),
  ]);
  const [closeBlockers, receipts, partnerId, ownership, joinLink] = await Promise.all([
    isAdmin && view === "resumo" && outing.status === "active" ? getCloseBlockers(profile.personId, id) : null,
    view === "pagamentos" ? listFiles(profile.personId, "payment_receipt", id, payments.map((payment) => payment.id)) : [],
    view === "pagamentos" ? getActivePartnerId(profile.personId) : null,
    getOwnershipState(profile.personId, id),
    isAdmin && view === "resumo" && outing.status === "active" ? getActiveJoinLink(profile.personId, id) : null,
  ]);
  const suggestedRoute = effective?.suggestedRoute === "manual" ? "manual" : "inteligente";
  const voteDays = effective?.voteDays ?? CLOSING_VOTE_DAYS;
  const payerIds = new Set(people.filter((person) => person.isPayer).map((person) => person.personId));
  const route = query.rota === "manual" ? "manual" : query.rota === "inteligente" ? "inteligente" : suggestedRoute;
  const scene = balances ? sceneData(profile.personId, balances, expenses, route) : null;

  return (
    <>
      <OutingHeader id={outing.id} name={outing.name} icon={outing.icon} backHref={outing.status === "closed" ? "/historico" : "/roles"} subtitle={outing.status === "closed" ? `${kindLabels[outing.kind]} · Encerrado` : kindLabels[outing.kind]} />
      {ownership.pending && outing.status === "active" && (
        <OwnershipOffer outingId={outing.id} transferId={ownership.pending.id} fromName={ownership.pending.fromName} toName={ownership.pending.toName} forMe={ownership.pending.toId === profile.personId} />
      )}
      <Tabs outingId={outing.id} view={view} isAdmin={isAdmin} />
      {view === "resumo" && <Summary outing={outing} joinRequests={joinRequests.map((request) => ({ id: request.id, name: request.name }))} linkActiveUntil={joinLink ? dateFormat.format(joinLink.expiresAt) : null} scene={scene} expenses={expenses} pendingPayerRequests={payerRequests.filter((request) => request.status === "pending").length} paymentsToConfirm={payments.filter((payment) => payment.canResolve).length} closeBlockers={closeBlockers} closingVote={closingVote} voteDays={voteDays} />}
      {view === "despesas" && <ExpensesView outing={outing} expenses={expenses} canRegister={payerIds.has(profile.personId)} requests={payerRequests} bills={bills} />}
      {view === "acertos" && balances && scene && <SettlementsView outing={outing} balances={balances} me={profile.personId} route={route} scene={scene} />}
      {view === "pagamentos" && (
        <PaymentsView
          outing={outing}
          payments={payments}
          receipts={receipts}
          people={people}
          me={profile.personId}
          partner={people.find((person) => person.personId === partnerId)}
          defaults={{ toId: typeof query.para === "string" ? query.para : undefined, amount: typeof query.valor === "string" ? query.valor : undefined }}
        />
      )}
      {view === "participantes" && <Participants outing={outing} payerIds={payerIds} photos={photos} candidates={new Set(ownership.candidates)} />}
      {view === "convite" && <Invite outing={outing} personId={profile.personId} />}
      {view === "ajustes" && outingSettings && <SettingsForm outingId={outing.id} view={outingSettings as OutingSettingsView} />}
      {outing.status === "active" && (
        <>
          <div aria-hidden className="h-[120px]" />
          <ExpenseFab outingId={outing.id} canRegister={payerIds.has(profile.personId)} attention={(view === "resumo" || view === "despesas") && expenses.length === 0} />
        </>
      )}
    </>
  );
}

export default function OutingPage(props: PageProps<"/roles/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <OutingContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
