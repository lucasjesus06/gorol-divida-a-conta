"use server";

import { DomainError } from "@/domain/domain-error";
import { isUuid } from "@/lib/uuid";
import { getRenderProfile } from "@/server/auth";
import type { BillDraft } from "@/domain/bill-document";
import { draftFromNfce } from "@/domain/nfce";
import { rateNoteReading, recordNoteReading, recordReceiptReading } from "@/server/ocr-readings";
import { fetchNoteFromQr, type SefazUnavailable } from "@/server/sefaz";

/**
 * How the document reader did, sent by the screen after each reading. Measuring never gets in the way: invalid data
 * is ignored and nothing comes back to the person as an error.
 */
async function quietly<T>(work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof DomainError) {
      return null;
    }
    throw error;
  }
}

export async function recordNoteReadingAction(input: { measure: Record<string, unknown>; result: Record<string, unknown> }): Promise<{ readingId?: string }> {
  await getRenderProfile();
  const readingId = await quietly(() => recordNoteReading(input.measure ?? {}, input.result ?? {}));
  return readingId ? { readingId } : {};
}

export async function recordReceiptReadingAction(input: { measure: Record<string, unknown>; result: Record<string, unknown> }): Promise<void> {
  await getRenderProfile();
  await quietly(() => recordReceiptReading(input.measure ?? {}, input.result ?? {}));
}

export async function rateNoteReadingAction(input: { readingId: string; rating: string; wrongParts: string[] }): Promise<void> {
  await getRenderProfile();
  if (!isUuid(input.readingId)) return;
  await quietly(() => rateNoteReading(input.readingId, input.rating, input.wrongParts));
}

export type QrNote = { draft?: BillDraft; state?: string; unavailable?: SefazUnavailable };

/** The QR code of the note was read on the device: the note comes from the tax site, exact. */
export async function readNoteFromQrAction(input: { qr: string }): Promise<QrNote> {
  await getRenderProfile();
  const result = await fetchNoteFromQr(String(input.qr ?? "").slice(0, 2000));
  if (!result) return {};
  return result.found ? { draft: draftFromNfce(result.page), state: result.state } : { state: result.state, unavailable: result.reason };
}
