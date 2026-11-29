import "server-only";
import { and, eq, or } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { debtTransferItems, debtTransfers } from "@/db/schema";
import { planDebtTransfer } from "@/domain/debt-transfer";
import { DomainError } from "@/domain/domain-error";
import { debtTransferAnswered, debtTransferRequested } from "@/domain/notification";
import { pairStatement } from "@/domain/pair-statement";
import { loadLedgerForOutings } from "./balances";
import { assertActiveOuting, outingContext } from "./expenses";
import { notify } from "./push";

export type PendingDebtTransfer = { id: string; fromId: string; fromName: string; toId: string; toName: string; amountCents: number };

/** What `debtorId` owes each person in the outing, counting what was declared and every transfer already accepted. */
async function owedByCreditor(outingId: string, debtorId: string, others: string[]): Promise<Map<string, number>> {
  const ledger = await loadLedgerForOutings([outingId]);
  return new Map(
    others.map((otherId) => [otherId, pairStatement(otherId, debtorId, ledger.expenses, ledger.payments, ledger.amnesties, ledger.funds, ledger.transfers).projectedNetByOutingCents.get(outingId) ?? 0]),
  );
}

/** The open requests of an outing that involve this person, to answer or to cancel. */
export async function listPendingDebtTransfers(personId: string, outingId: string): Promise<PendingDebtTransfer[]> {
  const context = await outingContext(personId, outingId);
  const rows = await asService(() =>
    getDb()
      .select()
      .from(debtTransfers)
      .where(and(eq(debtTransfers.outingId, outingId), eq(debtTransfers.status, "pending"), or(eq(debtTransfers.fromId, personId), eq(debtTransfers.toId, personId)))),
  );
  const name = (id: string) => context.names.get(id) ?? "Pessoa";
  return rows.map((row) => ({ id: row.id, fromId: row.fromId, fromName: name(row.fromId), toId: row.toId, toName: name(row.toId), amountCents: row.amountCents }));
}

/** "Transferir minha parte": asks another person of the outing to take over part of what this person owes there. */
export async function requestDebtTransfer(personId: string, outingId: string, toId: string, amountCents: number): Promise<string> {
  const context = await outingContext(personId, outingId);
  assertActiveOuting(context.outing.status);
  if (!context.participantIds.has(toId)) {
    throw new DomainError("person_not_in_outing", "Escolha alguém que está no rolê.");
  }
  const others = context.participants.map((participant) => participant.personId).filter((id) => id !== personId);
  // Checked now so the person learns at once if the amount is too high; the split among creditors is made on acceptance.
  planDebtTransfer(personId, toId, amountCents, await owedByCreditor(outingId, personId, others));

  const [row] = await asService(() =>
    getDb()
      .insert(debtTransfers)
      .values({ outingId, fromId: personId, toId, amountCents })
      .onConflictDoNothing()
      .returning({ id: debtTransfers.id }),
  );
  if (!row) {
    throw new DomainError("transfer_already_pending", "Você já tem um pedido de transferência esperando resposta neste rolê.");
  }
  await notify(toId, debtTransferRequested({ fromName: context.names.get(personId) ?? "Alguém", amountCents, outingId, outingName: context.outing.name }));
  return row.id;
}

async function pendingFor(transferId: string, outingId: string) {
  const [row] = await asService(() =>
    getDb()
      .select()
      .from(debtTransfers)
      .where(and(eq(debtTransfers.id, transferId), eq(debtTransfers.outingId, outingId), eq(debtTransfers.status, "pending"))),
  );
  if (!row) {
    throw new DomainError("transfer_not_pending", "Este pedido já foi respondido ou cancelado.");
  }
  return row;
}

/**
 * The person asked answers. Accepting splits the amount among the creditors of the one who asked, as things stand now:
 * if that person owes less than when they asked (they paid something meanwhile), the request has to be made again.
 */
export async function answerDebtTransfer(personId: string, outingId: string, transferId: string, accept: boolean): Promise<void> {
  const context = await outingContext(personId, outingId);
  assertActiveOuting(context.outing.status);
  const transfer = await pendingFor(transferId, outingId);
  if (transfer.toId !== personId) {
    throw new DomainError("transfer_not_yours", "Só quem foi chamado responde a este pedido.");
  }

  if (accept) {
    const others = context.participants.map((participant) => participant.personId).filter((id) => id !== transfer.fromId);
    let items;
    try {
      items = planDebtTransfer(transfer.fromId, transfer.toId, transfer.amountCents, await owedByCreditor(outingId, transfer.fromId, others));
    } catch (error) {
      if (error instanceof DomainError && (error.code === "transfer_above_debt" || error.code === "transfer_nothing_owed")) {
        throw new DomainError("transfer_debt_changed", "A dívida de quem pediu mudou desde o pedido. Peça para fazerem um pedido novo.");
      }
      throw error;
    }
    await asService(() =>
      getDb().transaction(async (tx) => {
        const updated = await tx
          .update(debtTransfers)
          .set({ status: "accepted", decidedAt: new Date() })
          .where(and(eq(debtTransfers.id, transferId), eq(debtTransfers.status, "pending")))
          .returning({ id: debtTransfers.id });
        if (updated.length === 0) {
          throw new DomainError("transfer_not_pending", "Este pedido já foi respondido ou cancelado.");
        }
        await tx.insert(debtTransferItems).values(items.map((item) => ({ transferId, creditorId: item.creditorId, amountCents: item.amountCents })));
      }),
    );
  } else {
    await decide(transferId, "declined");
  }
  await notify(
    transfer.fromId,
    debtTransferAnswered({ toName: context.names.get(personId) ?? "Alguém", accepted: accept, amountCents: transfer.amountCents, outingId, outingName: context.outing.name }),
  );
}

/** Whoever asked can give up while nobody answered. */
export async function cancelDebtTransfer(personId: string, outingId: string, transferId: string): Promise<void> {
  await outingContext(personId, outingId);
  const transfer = await pendingFor(transferId, outingId);
  if (transfer.fromId !== personId) {
    throw new DomainError("transfer_not_yours", "Só quem pediu cancela este pedido.");
  }
  await decide(transferId, "cancelled");
}

async function decide(transferId: string, status: "declined" | "cancelled") {
  const updated = await asService(() =>
    getDb()
      .update(debtTransfers)
      .set({ status, decidedAt: new Date() })
      .where(and(eq(debtTransfers.id, transferId), eq(debtTransfers.status, "pending")))
      .returning({ id: debtTransfers.id }),
  );
  if (updated.length === 0) {
    throw new DomainError("transfer_not_pending", "Este pedido já foi respondido ou cancelado.");
  }
}
