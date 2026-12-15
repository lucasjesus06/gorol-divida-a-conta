import { peopleLabel } from "@/domain/people-count";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/common/Avatar";
import { ListSkeleton } from "@/components/common/ListSkeleton";
import { Pill } from "@/components/common/Pill";
import { ItemIcon } from "@/components/items/ItemIcon";
import { Button } from "@/components/ui/button";
import { formatCents, parseMoneyToCents } from "@/domain/money";
import { DomainError } from "@/domain/domain-error";
import { cn } from "@/lib/utils";
import { isUuid } from "@/lib/uuid";
import { getRenderProfile } from "@/server/auth";
import { getActiveJoinLink, listJoinRequests } from "@/server/join";
import { getOutingBalances, type OutingBalancesView } from "@/server/balances";
import { listBills, type BillView } from "@/server/bills";
import { hasAccount, listExpenses, listPayers, type ExpenseView } from "@/server/expenses";
import { listPayerRequests, type PayerRequestView } from "@/server/payer-requests";
import { listPayments, type PaymentView } from "@/server/payments";
import { getActivePartnerId } from "@/server/shared-funds";
import { getCloseBlockers, getDeleteBlock, getLeavePreview, getLeftOutingView, getNotRecognizedPreview, type LeavePreview, type LeftOutingView } from "@/server/outing-lifecycle";
import { GUEST_CANNOT_LEAVE, type Blocker } from "@/domain/outing-closing";
import { getClosingVote, type ClosingVoteView } from "@/server/closing-votes";
import { CLOSING_VOTE_DAYS } from "@/domain/closing-vote";
import { getEffectiveSettings } from "@/server/outing-settings";
import { CancelInviteButton, ClosingVoteAnswer, CloseOutingButton, DeleteOutingButton, LeaveOutingButton, NotRecognizedButton, OfferOwnershipButton, OwnershipOffer, RemoveParticipantButton, RequestClosingButton } from "./lifecycle-controls";
import { getOwnershipState } from "@/server/ownership";
import { getPhotoUrls, listFiles, type FileView } from "@/server/files";
import { FileList } from "@/components/files/FileList";
import { formatFileSize } from "@/domain/file-rules";
import { getOuting, type OutingDetail } from "@/server/outings";
import { ActionRow } from "@/components/outing/ActionRow";
import { ExpenseFab } from "@/components/outing/ExpenseFab";
import { OutingHeader } from "@/components/outing/OutingHeader";
import { ReleaseButton } from "./join-panel";
import { ContestPayment, DebtTransferButton, DebtTransferRequest, DeclarePaymentForm, ResolvePayment, TransferList } from "./pagamentos/payment-forms";
import { listPendingDebtTransfers, type PendingDebtTransfer } from "@/server/debt-transfers";
import { ReceiptSender } from "./pagamentos/receipt-sender";
import { RequestDecision } from "./despesas/request-item";
import { InviteRows, JoinRequests, OutingSetup, ParticipantsCard } from "./outing-setup";
import { CloseAccountsButton, type SceneData } from "./close-accounts";
import { PayerButton } from "./payer-button";

export const metadata: Metadata = {
  title: "Rolê · GoRolê",
};

const kindLabels = { event: "Pontual", recurring: "Recorrente" } as const;
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

/**
 * The outing is one flow: the main screen (people and expenses), the participants details and the division.
 * Older links (notices, the summary, push) still carry the tabs that existed before, so they land in the new place.
 */
type View = "inicio" | "participantes" | "divisao";

function parseView(value: string | string[] | undefined, closed: boolean): View {
  if (value === "participantes" || value === "convite") return "participantes";
  if (value === "inicio" || value === "despesas") return "inicio";
  if (value === "divisao" || value === "acertos" || value === "pagamentos") return "divisao";
  // An outing already closed opens on what is left to pay; its expenses are a tap away.
  return closed ? "divisao" : "inicio";
}

const viewSubtitles = { participantes: "Participantes", divisao: "Divisão das despesas" } as const;

const smartExplanation = "Ninguém precisa pagar quem pagou a despesa original; só os saldos finais importam.";
/** How many Pix the smart route takes, said the way a person would: one is "um único Pix", none needs no count. */
function smartSummary(count: number, saved: number): string {
  if (count === 0) return "";
  if (count === 1) return "Um único Pix resolve tudo. ";
  return `Menos Pix possível: ${count} no total${saved > 0 ? `, ${saved} a menos que na rota manual` : ""}. `;
}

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

function ExpenseRow({ outingId, expense }: { outingId: string; expense: ExpenseView }) {
  return (
    <Link href={`/roles/${outingId}/despesas/${expense.id}`} className="motion-press flex items-center gap-3 rounded-[20px] border border-border bg-card/70 p-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-primary/20 text-lg">
        <ItemIcon description={expense.description} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className={cn("truncate text-sm", expense.status === "voided" && "line-through")}>{expense.description}</b>
        <span className="text-xs text-muted-foreground">
          {expense.payers.map((payer) => payer.name).join(", ")} pagou{expense.payers.length > 1 ? "ram" : ""}
          {expense.status === "voided" ? " · anulada" : ""}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <strong className="text-[15px] font-extrabold">{formatCents(expense.totalCents)}</strong>
        {expense.status === "active" && expense.splitMethod === "pending" && <Pill>Falta dividir</Pill>}
      </span>
    </Link>
  );
}

/** The main screen of the outing: who is in it, what was spent, and the next step (close the accounts, pay, end). */
function OutingMain({
  outing,
  joinRequests,
  linkActiveUntil,
  scene,
  payerRequests,
  bills,
  paymentsToConfirm,
  transfersToAnswer,
  expenses,
  canRegister,
  closeBlockers,
  closingVote,
  voteDays,
  canDelete,
}: {
  outing: OutingDetail;
  joinRequests: { id: string; name: string }[];
  linkActiveUntil: string | null;
  scene: SceneData | null;
  payerRequests: PayerRequestView[];
  bills: BillView[];
  paymentsToConfirm: number;
  /** Requests to take over part of someone's debt, waiting for this person. */
  transfersToAnswer: number;
  expenses: ExpenseView[];
  canRegister: boolean;
  closeBlockers: Blocker[] | null;
  closingVote: ClosingVoteView | null;
  voteDays: number;
  /** The owner may delete the outing: it has no expense, payment or other person. */
  canDelete: boolean;
}) {
  const isAdmin = outing.role === "admin";
  const participantsHref = `/roles/${outing.id}?visao=participantes`;
  const openBills = bills.filter((bill) => bill.status !== "closed");

  return (
    <div className="flex flex-col gap-6">
      {isAdmin && outing.status === "active" ? (
        <OutingSetup outingId={outing.id} name={outing.name} icon={outing.icon} people={outing.participants} requests={joinRequests} linkActiveUntil={linkActiveUntil} detailsHref={participantsHref} />
      ) : (
        <ParticipantsCard people={outing.participants} href={participantsHref} />
      )}
      {paymentsToConfirm > 0 && (
        <ActionRow
          href={`/roles/${outing.id}?visao=divisao`}
          icon="💸"
          title={paymentsToConfirm === 1 ? "1 pagamento para confirmar" : `${paymentsToConfirm} pagamentos para confirmar`}
          description="Diga se o dinheiro chegou"
          next
        />
      )}
      {transfersToAnswer > 0 && (
        <ActionRow
          href={`/roles/${outing.id}?visao=divisao`}
          icon="🤝"
          title={transfersToAnswer === 1 ? "Pedido para assumir uma parte" : `${transfersToAnswer} pedidos para assumir uma parte`}
          description="Aceite ou recuse na divisão"
          next
        />
      )}
      {openBills.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[13px] font-bold uppercase tracking-[.06em] text-muted-foreground">Contas abertas</h2>
          <ul className="flex flex-col gap-2">
            {openBills.map((bill) => (
              <li key={bill.id}>
                <Link href={`/roles/${outing.id}/contas/${bill.id}`} className="motion-press flex items-center gap-3 rounded-[20px] border border-primary-glow/50 bg-card/70 p-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-primary/20 text-lg">
                    <ItemIcon description={bill.description} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="truncate text-sm">{bill.description}</b>
                    <span className="text-xs text-muted-foreground">{bill.status === "closing" ? "Aguardando aceite" : bill.mode === "direct" ? "Aguardando o fechamento" : "Lance e marque o que você consumiu"}</span>
                  </span>
                  <strong className="text-[15px] font-extrabold">{formatCents(bill.totalCents)}</strong>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <PayerRequests outing={outing} requests={payerRequests} />
      <section className="flex flex-col gap-2">
        <h2 className="text-[13px] font-bold uppercase tracking-[.06em] text-muted-foreground">Despesas</h2>
        {expenses.length > 0 && expenses.every((expense) => expense.status === "voided") ? (
          <p className="card-surface p-5 text-sm text-muted-foreground">Todas as despesas deste rolê foram anuladas.</p>
        ) : expenses.length === 0 ? (
          <p className="card-surface p-5 text-sm text-muted-foreground">
            {outing.status !== "active" ? "Nenhuma despesa foi registrada." : canRegister ? "Nenhuma despesa ainda. Lance a primeira no botão abaixo." : "Nenhuma despesa registrada ainda."}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {expenses
              .filter((expense) => expense.status !== "voided")
              .map((expense) => (
                <li key={expense.id}>
                  <ExpenseRow outingId={outing.id} expense={expense} />
                </li>
              ))}
          </ul>
        )}
        {expenses.some((expense) => expense.status === "voided") && (
          <details className="rounded-[20px] border border-border p-3 text-sm">
            <summary className="cursor-pointer font-semibold text-muted-foreground">Ver despesas anuladas ({expenses.filter((expense) => expense.status === "voided").length})</summary>
            <ul className="mt-3 flex flex-col gap-2">
              {expenses
                .filter((expense) => expense.status === "voided")
                .map((expense) => (
                  <li key={expense.id}>
                    <ExpenseRow outingId={outing.id} expense={expense} />
                  </li>
                ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Despesa anulada fica no histórico para sempre; não é apagada nem entra nas contas.</p>
          </details>
        )}
        {scene && scene.expenses.length > 0 && <CloseAccountsButton outingId={outing.id} name={outing.name} icon={outing.icon} data={scene} closed={outing.status === "closed"} />}
      </section>
      {closingVote && <ClosingVotePanel outingId={outing.id} vote={closingVote} />}
      {isAdmin && canDelete && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[13px] font-bold uppercase tracking-[.06em] text-muted-foreground">Rolê criado por engano?</h2>
          <p className="text-sm text-muted-foreground">Como ainda não tem despesas, pagamentos nem outras pessoas, dá para excluí-lo de vez.</p>
          <DeleteOutingButton outingId={outing.id} />
        </section>
      )}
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

const paymentStatusLabels = { declared: "Aguardando confirmação", confirmed: "Confirmado", contested: "Contestado", rejected: "Recusado" } as const;

/** Every payment of the outing, the ones waiting for the person's answer first, with the receipt and what can be done. */
function PaymentHistory({
  outing,
  payments,
  people,
  me,
  partner,
  receipts,
}: {
  outing: OutingDetail;
  payments: PaymentView[];
  receipts: FileView[];
  people: { personId: string; name: string }[];
  me: string;
  partner?: { personId: string; name: string };
}) {
  const ordered = [...payments.filter((payment) => payment.canResolve), ...payments.filter((payment) => !payment.canResolve)];
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Pagamentos</h2>
      {ordered.length === 0 ? (
        <p className="card-surface p-5 text-sm text-muted-foreground">Nenhum pagamento declarado ainda.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {ordered.map((payment) => (
            <li key={payment.id} className={cn("card-surface flex flex-col gap-3 p-4", payment.canResolve && "border-primary-glow/70")}>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold">
                  {payment.from.id === me ? "Você" : payment.from.name} → {payment.to.id === me ? "você" : payment.to.name}
                </span>
                <span className="font-bold">{formatCents(payment.amountCents)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {payment.canResolve ? "O dinheiro chegou?" : paymentStatusLabels[payment.status]}
                {payment.onBehalfOf ? ` · em nome de ${payment.onBehalfOf.name}` : ""}
              </p>
              <FileList
                revalidate={`/roles/${outing.id}`}
                files={receipts
                  .filter((file) => file.subjectId === payment.id)
                  .map((file) => ({ id: file.id, name: file.name, sizeLabel: formatFileSize(file.sizeBytes), canRemove: false }))}
              />
              {payment.status === "contested" && payment.contestReason && <p className="text-sm text-destructive">Contestado: {payment.contestReason}</p>}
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
              {payment.canContest && payment.contestableUntil && <ContestPayment outingId={outing.id} paymentId={payment.id} until={dateFormat.format(payment.contestableUntil)} />}
            </li>
          ))}
        </ul>
      )}
      {outing.status === "active" && (
        <details className="card-surface p-4 text-sm">
          <summary className="cursor-pointer font-semibold">Declarar outro pagamento</summary>
          <p className="mt-2 text-muted-foreground">Para quem não está na sua divisão, ou pagando em nome de outra pessoa.</p>
          <div className="mt-4">
            <DeclarePaymentForm outingId={outing.id} people={people} me={me} idempotencyKey={crypto.randomUUID()} partner={partner} />
          </div>
        </details>
      )}
    </section>
  );
}

/**
 * A link from elsewhere (the summary of a person) asks to pay someone: the row of the route when there is one,
 * otherwise the amount the link carries.
 */
function initialPayee(
  query: Record<string, string | string[] | undefined>,
  me: string,
  transfers: OutingBalancesView["smart"],
  balances: OutingBalancesView,
): { toId: string; toName: string; amountCents: number } | null {
  const toId = typeof query.para === "string" ? query.para : null;
  const person = balances.balances.find((balance) => balance.personId === toId);
  if (!toId || !person || toId === me) return null;
  const transfer = transfers.find((candidate) => candidate.fromId === me && candidate.toId === toId);
  if (transfer) return { toId, toName: transfer.to, amountCents: transfer.amountCents };
  try {
    const amountCents = parseMoneyToCents(typeof query.valor === "string" ? query.valor : "");
    return amountCents > 0 ? { toId, toName: person.name, amountCents } : null;
  } catch {
    return null;
  }
}

/** Alone in the outing there is nothing to divide or to pay: says so and takes the owner to where people are added. */
function AloneNotice({ outing }: { outing: OutingDetail }) {
  const joined = outing.participants.filter((participant) => participant.joined).length;
  const waiting = outing.participants.length - joined;
  if (joined > 1) {
    return null;
  }
  if (waiting > 0) {
    // Not alone: the others were added and have not entered yet, so they are not in the split until they do.
    return (
      <div className="card-surface flex flex-col gap-3 p-5">
        <p className="text-sm">
          <span className="font-semibold">Só você entrou até agora.</span> {waiting === 1
            ? "1 pessoa ainda não entrou: enquanto isso, ela não aparece nas despesas nem na divisão. Quando entrar, passa a dividir com você."
            : `${waiting} pessoas ainda não entraram: enquanto isso, elas não aparecem nas despesas nem na divisão. Quando entrarem, passam a dividir com você.`}
        </p>
        {outing.role === "admin" && outing.status === "active" && (
          <Button asChild variant="secondary" className="self-start">
            <Link href={`/roles/${outing.id}?visao=participantes`}>Ver quem falta entrar</Link>
          </Button>
        )}
      </div>
    );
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

/**
 * The division: what the person owes or receives, who pays whom (the person's own payments stand out and open the
 * creditor's Pix), the payments and everyone's balance.
 */
function DivisionView({
  outing,
  balances,
  me,
  route,
  payments,
  receipts,
  people,
  partner,
  initialPayee,
  pendingTransfers,
}: {
  outing: OutingDetail;
  balances: OutingBalancesView;
  me: string;
  route: "inteligente" | "manual";
  payments: PaymentView[];
  receipts: FileView[];
  people: { personId: string; name: string }[];
  partner?: { personId: string; name: string };
  initialPayee: { toId: string; toName: string; amountCents: number } | null;
  pendingTransfers: PendingDebtTransfer[];
}) {
  const transfers = route === "manual" ? balances.manual : balances.smart;
  const net = balances.mine.netCents;
  const declaredTo: Record<string, number> = {};
  for (const payment of payments) {
    if (payment.from.id === me && payment.status === "declared") declaredTo[payment.to.id] = (declaredTo[payment.to.id] ?? 0) + payment.amountCents;
  }

  return (
    <div className="flex flex-col gap-8">
      <AloneNotice outing={outing} />
      {outing.status === "closed" && (
        <ActionRow href={`/roles/${outing.id}?visao=despesas`} icon="🧾" title="Rolê encerrado" description="Ver as despesas e os participantes" next />
      )}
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
                <Link href={`/roles/${other.outingId}?visao=divisao`} className="font-semibold text-primary-glow hover:underline">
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
          <h2 className="text-xl font-bold">Quem paga quem</h2>
          <div className="flex gap-2 text-sm">
            {(["inteligente", "manual"] as const).map((option) => (
              <Link
                key={option}
                href={`/roles/${outing.id}?visao=divisao&rota=${option}`}
                aria-current={route === option ? "page" : undefined}
                className={cn("rounded-full border px-3 py-1 font-semibold", route === option ? "border-primary-glow bg-primary/15" : "border-border text-muted-foreground")}
              >
                {option === "inteligente" ? "Inteligente" : "Manual"}
              </Link>
            ))}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {route === "inteligente"
            ? `${smartSummary(balances.smart.length, balances.transfersSaved)}${smartExplanation}`
            : manualExplanation}
        </p>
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
        <TransferList
          outingId={outing.id}
          outingName={outing.name}
          me={me}
          transfers={transfers}
          canPay={outing.status === "active"}
          declaredTo={declaredTo}
          people={people}
          partner={partner}
          initialPayee={outing.status === "active" ? initialPayee : null}
        />
      </section>

      {(route === "manual" ? balances.unpayable.manual : balances.unpayable.smart).length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-[13px] font-bold uppercase tracking-[.06em] text-muted-foreground">Não dá para pagar pelo app</h2>
          <p className="text-sm text-muted-foreground">Quem apagou os dados do app não recebe nem paga por aqui. Esses valores ficam fora da divisão e não impedem encerrar o rolê.</p>
          <ul className="flex flex-col gap-2">
            {(route === "manual" ? balances.unpayable.manual : balances.unpayable.smart).map((transfer) => (
              <li key={`${transfer.fromId}-${transfer.toId}`} className="flex items-center justify-between gap-3 rounded-[20px] border border-dashed border-border p-4 text-sm text-muted-foreground">
                <span>
                  {transfer.fromId === me ? "Você" : transfer.from} → {transfer.toId === me ? "você" : transfer.to}
                </span>
                <span className="font-bold">{formatCents(transfer.amountCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(pendingTransfers.length > 0 || (outing.status === "active" && net < 0)) && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Transferir minha parte</h2>
          {pendingTransfers.length > 0 && (
            <ul className="flex flex-col gap-3">
              {pendingTransfers.map((transfer) => (
                <DebtTransferRequest key={transfer.id} outingId={outing.id} transfer={transfer} me={me} />
              ))}
            </ul>
          )}
          {outing.status === "active" && net < 0 && !pendingTransfers.some((transfer) => transfer.fromId === me) && (
            <DebtTransferButton outingId={outing.id} people={outing.participants.map((participant) => ({ personId: participant.personId, name: participant.displayName }))} me={me} owedCents={-net} />
          )}
        </section>
      )}

      <PaymentHistory outing={outing} payments={payments} receipts={receipts} people={people} me={me} partner={partner} />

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

/** The participants details: the requests to join, the ways to bring people in, and each person with what can be done. */
function Participants({
  outing,
  payerIds,
  photos,
  candidates,
  joinRequests,
  linkActiveUntil,
  notRecognized,
  leavePreview,
}: {
  outing: OutingDetail;
  payerIds: Set<string>;
  photos: Map<string, string>;
  candidates: Set<string>;
  joinRequests: { id: string; name: string }[];
  linkActiveUntil: string | null;
  /** Whether the person may leave saying they did not take part, and how much of theirs would go to the others. */
  notRecognized: { blocker: string | null; shareCents: number } | null;
  leavePreview: LeavePreview | null;
}) {
  const isAdmin = outing.role === "admin";
  const open = outing.status === "active";

  return (
    <div className="flex flex-col gap-6">
      {isAdmin && open && (
        <div className="flex flex-col gap-2.5">
          <JoinRequests outingId={outing.id} requests={joinRequests} />
          <InviteRows outingId={outing.id} names={outing.participants.map((participant) => participant.displayName)} linkActiveUntil={linkActiveUntil} />
        </div>
      )}
      <section className="flex flex-col gap-2">
        <h2 className="text-[13px] font-bold uppercase tracking-[.06em] text-muted-foreground">
          {peopleLabel(outing.participants.filter((participant) => participant.joined).length, outing.participants.filter((participant) => !participant.joined).length)}
        </h2>
        <ul className="flex flex-col gap-2">
          {outing.participants.map((participant) => (
            <li key={participant.id} className={cn("card-surface flex flex-col gap-2 p-3", participant.invite === "declined" && "border-destructive/60")}>
              <div className="flex items-center gap-3">
                <Avatar name={participant.displayName} size="sm" src={photos.get(participant.personId)} />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold">
                    {participant.displayName}
                    {participant.role === "admin" && <span className="ml-2 text-xs font-normal text-muted-foreground">dono</span>}
                    {participant.role !== "admin" && payerIds.has(participant.personId) && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">pagante</span>
                    )}
                    {participant.invite === "pending" && <span className="ml-2 text-xs font-semibold text-primary-glow">convite enviado</span>}
                    {participant.invite === "declined" && <span className="ml-2 text-xs font-semibold text-destructive">recusou</span>}
                    {!participant.joined && participant.invite === null && <span className="ml-2 text-xs font-normal text-muted-foreground">ainda não entrou</span>}
                    {isAdmin && participant.joined && !participant.hasAccount && participant.role !== "admin" && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">convidado, sem conta</span>
                    )}
                    {participant.accountRequested && <span className="ml-2 text-xs font-normal text-primary-glow">pediu cadastro</span>}
                  </span>
                  {participant.phone && <span className="text-xs text-muted-foreground">{participant.phone}</span>}
                </div>
              </div>
              <div className="flex flex-wrap items-start justify-end gap-2 empty:hidden">
                {participant.releasable && <ReleaseButton outingId={outing.id} participantId={participant.id} />}
                {isAdmin && participant.joined && participant.hasAccount && participant.role !== "admin" && !payerIds.has(participant.personId) && (
                  <PayerButton outingId={outing.id} personId={participant.personId} />
                )}
                {candidates.has(participant.personId) && <OfferOwnershipButton outingId={outing.id} personId={participant.personId} name={participant.displayName} />}
                {isAdmin && open && participant.joined && participant.role !== "admin" && (
                  <RemoveParticipantButton outingId={outing.id} personId={participant.personId} name={participant.displayName} />
                )}
                {isAdmin && open && !participant.joined && participant.role !== "admin" && (
                  <CancelInviteButton outingId={outing.id} participantId={participant.id} name={participant.displayName} invited={participant.invite !== null} />
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
      {!open && <p className="text-sm text-muted-foreground">Este rolê foi encerrado e não aceita novos participantes.</p>}
      {!isAdmin && open && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Sair do rolê</h2>
          <div className="card-surface flex flex-col gap-3 p-5">
            {leavePreview?.blockers.some((blocker) => blocker.code === "guest_open_balance") ? (
              <>
                <p className="text-sm">{GUEST_CANNOT_LEAVE}</p>
                <Button asChild className="self-start">
                  <Link href="/pedir-acesso">Criar conta</Link>
                </Button>
              </>
            ) : (
              <>
                {leavePreview?.blockers.map((blocker) => (
                  <p key={blocker.code} className="text-sm text-muted-foreground">
                    {blocker.message}
                  </p>
                ))}
                <LeaveOutingButton
                  outingId={outing.id}
                  staysOpen={(leavePreview?.openWith ?? []).map((entry) => (entry.netCents < 0 ? `você deve ${formatCents(-entry.netCents)} a ${entry.name}` : `${entry.name} deve ${formatCents(entry.netCents)} a você`))}
                />
              </>
            )}
            {notRecognized && !notRecognized.blocker && (
              <>
                <p className="text-sm text-muted-foreground">Foi adicionado por engano ou não participou deste rolê?</p>
                <NotRecognizedButton outingId={outing.id} shareText={formatCents(notRecognized.shareCents)} />
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

/** An outing the person left, read-only: leaving does not settle anything, so what is open stays here to pay or confirm. */
function LeftOutingScreen({ view, me }: { view: LeftOutingView; me: string }) {
  const owes = view.debts.filter((debt) => debt.netCents < 0);
  const owed = view.debts.filter((debt) => debt.netCents > 0);
  return (
    <>
      <OutingHeader id={view.id} name={view.name} icon={view.icon} backHref="/roles" subtitle="Você saiu deste rolê" />
      <div className="flex flex-col gap-6">
        <p className="card-surface p-5 text-sm leading-[1.45]">
          Você saiu deste rolê. Sair não acerta as contas: o que estava em aberto continua entre vocês e aparece também no seu Resumo.
        </p>
        {owes.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-bold">Você deve</h2>
            <TransferList
              outingId={view.id}
              outingName={view.name}
              me={me}
              transfers={owes.map((debt) => ({ fromId: me, from: "Você", toId: debt.personId, to: debt.name, amountCents: -debt.netCents }))}
              canPay={view.status === "active"}
              declaredTo={{}}
              people={view.debts.map((debt) => ({ personId: debt.personId, name: debt.name }))}
              initialPayee={null}
              canAttach={false}
            />
          </section>
        )}
        {owed.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-bold">Devem a você</h2>
            <ul className="flex flex-col gap-2">
              {owed.map((debt) => (
                <li key={debt.personId} className="card-surface flex items-center justify-between gap-3 p-4 text-sm">
                  <span>
                    <b>{debt.name}</b> deve a você
                  </span>
                  <strong className="text-[15px] font-extrabold">{formatCents(debt.netCents)}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}
        {view.toConfirm.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-bold">Pagamentos para confirmar</h2>
            <ul className="flex flex-col gap-3">
              {view.toConfirm.map((payment) => (
                <li key={payment.id} className="card-surface flex flex-col gap-3 border-primary-glow/70 p-4">
                  <p className="text-sm">
                    <b>{payment.fromName}</b> pagou <b>{formatCents(payment.amountCents)}</b> a você. O dinheiro chegou?
                  </p>
                  <ResolvePayment outingId={view.id} paymentId={payment.id} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {view.debts.length === 0 && view.toConfirm.length === 0 && <p className="card-surface p-5 text-sm text-muted-foreground">Tudo acertado com todo mundo deste rolê.</p>}
      </div>
    </>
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
      // Someone who left still sees what is open there; anyone else gets "not found".
      const left = await getLeftOutingView(profile.personId, id);
      if (left) return <LeftOutingScreen view={left} me={profile.personId} />;
      notFound();
    }
    throw error;
  }

  const isAdmin = outing.role === "admin";
  const query = await searchParams;
  const closed = outing.status === "closed";
  const view = parseView(query.visao, closed);
  const main = view === "inicio";
  const division = view === "divisao";
  // Everything the view needs is read together; the vote is settled in the same round because it can close the outing.
  const [joinRequests, expenses, people, payerRequests, bills, payments, balances, closingVote, effective, photos] = await Promise.all([
    isAdmin && view !== "divisao" ? listJoinRequests(profile.personId, id) : [],
    main || division ? listExpenses(profile.personId, id) : [],
    listPayers(profile.personId, id),
    main ? listPayerRequests(profile.personId, id) : [],
    main ? listBills(profile.personId, id) : [],
    main || division ? listPayments(profile.personId, id) : [],
    main || division ? getOutingBalances(profile.personId, id) : null,
    main ? getClosingVote(profile.personId, id) : null,
    main || division ? getEffectiveSettings() : null,
    view === "participantes" ? getPhotoUrls(profile.personId, outing.participants.map((participant) => participant.personId)) : new Map<string, string>(),
  ]);
  const [closeBlockers, receipts, partnerId, ownership, joinLink, viewerHasAccount, pendingTransfers, notRecognized, leavePreview, deleteBlock] = await Promise.all([
    isAdmin && main && outing.status === "active" ? getCloseBlockers(profile.personId, id) : null,
    division ? listFiles(profile.personId, "payment_receipt", id, payments.map((payment) => payment.id)) : [],
    division ? getActivePartnerId(profile.personId) : null,
    getOwnershipState(profile.personId, id),
    isAdmin && view !== "divisao" && outing.status === "active" ? getActiveJoinLink(profile.personId, id) : null,
    hasAccount(profile.personId),
    main || division ? listPendingDebtTransfers(profile.personId, id) : [],
    view === "participantes" && !isAdmin && outing.status === "active" ? getNotRecognizedPreview(profile.personId, id) : null,
    view === "participantes" && !isAdmin && outing.status === "active" ? getLeavePreview(profile.personId, id) : null,
    // Only the owner is offered deleting, and only while nothing is in the outing (null means it can go).
    // An outing with any expense (voided ones too) can never be deleted, so the check is skipped.
    isAdmin && main && expenses.length === 0 ? getDeleteBlock(profile.personId, id) : "not offered",
  ]);
  const suggestedRoute = effective?.suggestedRoute === "manual" ? "manual" : "inteligente";
  const voteDays = effective?.voteDays ?? CLOSING_VOTE_DAYS;
  const payerIds = new Set(people.filter((person) => person.isPayer).map((person) => person.personId));
  const canRegister = payerIds.has(profile.personId);
  const route = query.rota === "manual" ? "manual" : query.rota === "inteligente" ? "inteligente" : suggestedRoute;
  const scene = balances ? sceneData(profile.personId, balances, expenses, route) : null;
  const requests = joinRequests.map((request) => ({ id: request.id, name: request.name }));
  const linkActiveUntil = joinLink ? dateFormat.format(joinLink.expiresAt) : null;
  const status = outing.status === "closed" ? `${kindLabels[outing.kind]} · Encerrado` : kindLabels[outing.kind];

  return (
    <>
      <OutingHeader
        id={outing.id}
        name={outing.name}
        icon={outing.icon}
        backHref={closed ? (division ? "/historico" : `/roles/${outing.id}`) : main ? "/roles" : `/roles/${outing.id}`}
        subtitle={main ? status : closed && division ? "Rolê encerrado" : viewSubtitles[view]}
      />
      {ownership.pending && outing.status === "active" && (
        <OwnershipOffer outingId={outing.id} transferId={ownership.pending.id} fromName={ownership.pending.fromName} toName={ownership.pending.toName} forMe={ownership.pending.toId === profile.personId} />
      )}
      {main && (
        <OutingMain
          outing={outing}
          joinRequests={requests}
          linkActiveUntil={linkActiveUntil}
          scene={scene}
          expenses={expenses}
          canRegister={canRegister}
          payerRequests={payerRequests}
          bills={bills}
          paymentsToConfirm={payments.filter((payment) => payment.canResolve).length}
          transfersToAnswer={pendingTransfers.filter((transfer) => transfer.toId === profile.personId).length}
          closeBlockers={closeBlockers}
          closingVote={closingVote}
          voteDays={voteDays}
          canDelete={deleteBlock === null}
        />
      )}
      {division && balances && (
        <DivisionView
          outing={outing}
          balances={balances}
          me={profile.personId}
          route={route}
          payments={payments}
          receipts={receipts}
          people={people}
          partner={people.find((person) => person.personId === partnerId)}
          initialPayee={initialPayee(query, profile.personId, route === "manual" ? balances.manual : balances.smart, balances)}
          pendingTransfers={pendingTransfers}
        />
      )}
      {view === "participantes" && (
        <Participants outing={outing} payerIds={payerIds} photos={photos} candidates={new Set(ownership.candidates)} joinRequests={requests} linkActiveUntil={linkActiveUntil} notRecognized={notRecognized} leavePreview={leavePreview} />
      )}
      {outing.status === "active" && (
        <>
          <div aria-hidden className="h-[128px]" />
          <ExpenseFab outingId={outing.id} canRegister={canRegister} isGuest={!viewerHasAccount} attention={main && expenses.length === 0} />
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
