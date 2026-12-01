import "server-only";
import { and, eq, gte, isNull, ne } from "drizzle-orm";
import { asService, getDb } from "@/db/client";
import { ocrReadings } from "@/db/schema";
import type { Cents } from "@/domain/money";
import {
  OCR_FOLLOW_UP_HOURS,
  parseMeasure,
  parseNoteResult,
  parseRating,
  parseReceiptResult,
  summarizeReadings,
  type OcrSummary,
  type OcrWrongPart,
} from "@/domain/ocr-reading";

const HOUR_MS = 60 * 60 * 1000;
const followUpSince = (now: Date) => new Date(now.getTime() - OCR_FOLLOW_UP_HOURS * HOUR_MS);

/**
 * How the document reader did, kept to improve it. Only numbers and categories are stored, with no person: what the
 * device measured, what it made of the document, and later what the person did with it.
 */

/** A note was read: returns the reading, so the amount saved and the answer to "A leitura acertou?" can follow it. */
export async function recordNoteReading(measureInput: Record<string, unknown>, resultInput: Record<string, unknown>): Promise<string> {
  const measure = parseMeasure(measureInput);
  const result = parseNoteResult(resultInput);
  const [row] = await asService(() =>
    getDb()
      .insert(ocrReadings)
      .values({
        kind: "note",
        source: measure.source,
        imageWidth: measure.width,
        imageHeight: measure.height,
        sizeBytes: measure.sizeBytes,
        durationMs: measure.durationMs,
        textLength: measure.textLength,
        refused: result.refused,
        noteKind: result.noteKind,
        suggestedTotalCents: result.suggestedTotalCents,
        itemsCount: result.itemsCount,
        warningsCount: result.warningsCount,
        qrState: result.qr?.state ?? null,
        qrOutcome: result.qr?.outcome ?? null,
      })
      .returning({ id: ocrReadings.id }),
  );
  return (row as { id: string }).id;
}

/** A Pix receipt was read, and what happened to it. */
export async function recordReceiptReading(measureInput: Record<string, unknown>, resultInput: Record<string, unknown>): Promise<void> {
  const measure = parseMeasure(measureInput);
  const result = parseReceiptResult(resultInput);
  await asService(() =>
    getDb().insert(ocrReadings).values({
      kind: "receipt",
      source: measure.source,
      imageWidth: measure.width,
      imageHeight: measure.height,
      sizeBytes: measure.sizeBytes,
      durationMs: measure.durationMs,
      textLength: measure.textLength,
      receiptOutcome: result.outcome,
      issueCodes: result.issueCodes,
    }),
  );
}

/** "A leitura acertou?": answered once, for a recent note. Anything else is ignored. */
export async function rateNoteReading(readingId: string, ratingInput: unknown, wrongPartsInput: unknown, now = new Date()): Promise<void> {
  const { rating, wrongParts } = parseRating(ratingInput, wrongPartsInput);
  await asService(() =>
    getDb()
      .update(ocrReadings)
      .set({ rating, wrongParts: wrongParts as OcrWrongPart[], ratedAt: now })
      .where(and(eq(ocrReadings.id, readingId), eq(ocrReadings.kind, "note"), isNull(ocrReadings.rating), gte(ocrReadings.createdAt, followUpSince(now)))),
  );
}

/** The expense was saved after reading the note: its amount is kept next to the total the reader suggested. */
export async function markNoteSaved(readingId: string, savedTotalCents: Cents, now = new Date()): Promise<void> {
  await asService(() =>
    getDb()
      .update(ocrReadings)
      .set({ savedTotalCents, savedAt: now })
      .where(
        and(
          eq(ocrReadings.id, readingId),
          eq(ocrReadings.kind, "note"),
          ne(ocrReadings.refused, true),
          isNull(ocrReadings.savedTotalCents),
          gte(ocrReadings.createdAt, followUpSince(now)),
        ),
      ),
  );
}

/** How the reader did in the last `days` days, for the administration page. */
export async function getReadingSummary(days = 30, now = new Date()): Promise<OcrSummary> {
  const rows = await asService(() =>
    getDb()
      .select({
        kind: ocrReadings.kind,
        source: ocrReadings.source,
        durationMs: ocrReadings.durationMs,
        refused: ocrReadings.refused,
        suggestedTotalCents: ocrReadings.suggestedTotalCents,
        savedTotalCents: ocrReadings.savedTotalCents,
        receiptOutcome: ocrReadings.receiptOutcome,
        issueCodes: ocrReadings.issueCodes,
        rating: ocrReadings.rating,
        wrongParts: ocrReadings.wrongParts,
        qrState: ocrReadings.qrState,
        qrOutcome: ocrReadings.qrOutcome,
      })
      .from(ocrReadings)
      .where(gte(ocrReadings.createdAt, new Date(now.getTime() - days * 24 * HOUR_MS))),
  );
  return summarizeReadings(rows.map((row) => ({ ...row, wrongParts: row.wrongParts as OcrWrongPart[] })));
}
