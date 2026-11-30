import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { pixKeys } from "@/db/schema";
import { DomainError } from "@/domain/domain-error";
import { buildPixPayload, formatPixKey, normalizePixKey, type PixKey, type PixKeyType } from "@/domain/pix";
import { getOutingBalances, getRelationDetail, relationNet } from "./balances";

/** The most keys a person keeps; more would only make it harder to choose. */
export const MAX_PIX_KEYS = 5;

export type PixKeyView = PixKey & { id: string; display: string; isDefault: boolean };

/** The key that is handed to whoever has to pay this person: the one marked as default. */
async function readKey(personId: string): Promise<PixKey | null> {
  const [row] = await getDb()
    .select({ value: pixKeys.value, type: pixKeys.type })
    .from(pixKeys)
    .where(and(eq(pixKeys.personId, personId), eq(pixKeys.isDefault, true)));
  return row ?? null;
}

/** All the person's own keys, the default first, for the settings screen. */
export async function listMyPixKeys(personId: string): Promise<PixKeyView[]> {
  const rows = await asService(() =>
    getDb().select().from(pixKeys).where(eq(pixKeys.personId, personId)).orderBy(desc(pixKeys.isDefault), asc(pixKeys.createdAt)),
  );
  return rows.map((row) => ({ id: row.id, type: row.type, value: row.value, display: formatPixKey(row), isDefault: row.isDefault }));
}

/** The key people pay to, for the places that show a single one. */
export async function getMyPixKey(personId: string): Promise<(PixKey & { display: string }) | null> {
  const key = await asService(() => readKey(personId));
  return key ? { ...key, display: formatPixKey(key) } : null;
}

export async function hasPixKey(personId: string): Promise<boolean> {
  return (await asService(() => readKey(personId))) !== null;
}

/** Adds a key. The first one becomes the default; the same key cannot be added twice. */
export async function addPixKey(personId: string, input: { type: PixKeyType; value: string }): Promise<void> {
  const key = normalizePixKey(input.type, input.value);
  await asService(() =>
    getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`pix:${personId}`}, 0))`);
      const mine = await tx.select({ id: pixKeys.id, type: pixKeys.type, value: pixKeys.value }).from(pixKeys).where(eq(pixKeys.personId, personId));
      if (mine.some((row) => row.type === key.type && row.value === key.value)) {
        throw new DomainError("pix_key_duplicated", "Você já cadastrou esta chave.");
      }
      if (mine.length >= MAX_PIX_KEYS) {
        throw new DomainError("pix_key_limit", `Você pode ter até ${MAX_PIX_KEYS} chaves Pix. Remova uma para adicionar outra.`);
      }
      await tx.insert(pixKeys).values({ personId, type: key.type, value: key.value, isDefault: mine.length === 0 });
    }),
  );
}

/** Makes this key the one people pay to. */
export async function setDefaultPixKey(personId: string, keyId: string): Promise<void> {
  await asService(() =>
    getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`pix:${personId}`}, 0))`);
      const [key] = await tx.select({ id: pixKeys.id }).from(pixKeys).where(and(eq(pixKeys.id, keyId), eq(pixKeys.personId, personId)));
      if (!key) {
        throw new DomainError("pix_key_not_found", "Chave Pix não encontrada.");
      }
      await tx.update(pixKeys).set({ isDefault: false }).where(and(eq(pixKeys.personId, personId), eq(pixKeys.isDefault, true)));
      await tx.update(pixKeys).set({ isDefault: true }).where(eq(pixKeys.id, keyId));
    }),
  );
}

/** Removes a key. The last one stays, because people need somewhere to be paid; if the default goes, the oldest takes its place. */
export async function removePixKey(personId: string, keyId: string): Promise<void> {
  await asService(() =>
    getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`pix:${personId}`}, 0))`);
      const mine = await tx.select().from(pixKeys).where(eq(pixKeys.personId, personId)).orderBy(asc(pixKeys.createdAt));
      const key = mine.find((row) => row.id === keyId);
      if (!key) {
        throw new DomainError("pix_key_not_found", "Chave Pix não encontrada.");
      }
      if (mine.length === 1) {
        throw new DomainError("pix_key_required", "Você precisa ter ao menos uma chave Pix. Adicione outra antes de remover esta.");
      }
      await tx.delete(pixKeys).where(eq(pixKeys.id, keyId));
      if (key.isDefault) {
        const next = mine.find((row) => row.id !== keyId);
        if (next) {
          await tx.update(pixKeys).set({ isDefault: true }).where(eq(pixKeys.id, next.id));
        }
      }
    }),
  );
}

export type PixPayment = { display: string; payload: string; receiverName: string };

/**
 * What the debtor needs to pay a creditor by Pix. The key is private: it is only
 * handed to someone who has to pay that person, either because they owe them
 * directly or because a route of this outing tells them to, and never above that amount.
 */
/** What the outing's routes tell the requester to pay the creditor. Someone who left has no route: what they owe is the direct debt. */
async function routedAmount(requesterId: string, outingId: string, creditorId: string): Promise<number> {
  try {
    const balances = await getOutingBalances(requesterId, outingId);
    return [...balances.smart, ...balances.manual]
      .filter((transfer) => transfer.fromId === requesterId && transfer.toId === creditorId)
      .reduce((max, transfer) => Math.max(max, transfer.amountCents), 0);
  } catch (error) {
    if (error instanceof DomainError && error.code === "outing_not_found") return 0;
    throw error;
  }
}

export async function getPixPayment(
  requesterId: string,
  outingId: string,
  creditorId: string,
  amountCents: number,
): Promise<PixPayment> {
  const relation = await getRelationDetail(requesterId, creditorId);
  const owedDirectly = Math.max(-relationNet(relation), 0);
  const routed = await routedAmount(requesterId, outingId, creditorId);

  if (amountCents <= 0 || amountCents > Math.max(owedDirectly, routed)) {
    throw new DomainError("pix_not_allowed", "Você só vê a chave Pix de quem você precisa pagar, até o valor devido.");
  }
  const key = await asService(() => readKey(creditorId));
  if (!key) {
    throw new DomainError("no_pix_key", `${relation.name} ainda não cadastrou uma chave Pix.`);
  }
  return {
    display: formatPixKey(key),
    payload: buildPixPayload({ key, amountCents, receiverName: relation.name }),
    receiverName: relation.name,
  };
}
