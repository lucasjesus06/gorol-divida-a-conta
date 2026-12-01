import { DomainError } from "./domain-error";
import type { Cents } from "./money";

/**
 * How well the document reader does for the people using the app. Each reading keeps only numbers and categories:
 * no photo, no text read and no one's name, so nothing personal is stored (a note can carry a CPF or a name).
 */

export const ocrDocumentKinds = ["note", "receipt"] as const;
export type OcrDocumentKind = (typeof ocrDocumentKinds)[number];

/**
 * Where the text came from: a photo of paper, a screenshot, a PDF with text, a scanned PDF read as a picture, or the
 * tax site (SEFAZ) through the QR code of the note.
 */
export const ocrSources = ["photo", "print", "pdf_text", "pdf_scan", "qr_sefaz"] as const;
export type OcrSource = (typeof ocrSources)[number];

/** What the reader made of a note. */
export const ocrNoteKinds = ["invoice", "card_slip", "unknown"] as const;
/** What the tax site did with the QR code of a note: showed it, asked for a captcha, was a test note, an unknown page, or failed. */
export const ocrQrOutcomes = ["found", "captcha", "test_note", "unknown_page", "failed"] as const;
export type OcrQrOutcome = (typeof ocrQrOutcomes)[number];

/** What happened to a Pix receipt. */
export const ocrReceiptOutcomes = ["settled", "review", "refused"] as const;
export type OcrReceiptOutcome = (typeof ocrReceiptOutcomes)[number];

/** The answer to "A leitura acertou?", and what was wrong when it did not. */
export const ocrRatings = ["good", "bad"] as const;
export type OcrRating = (typeof ocrRatings)[number];
export const ocrWrongParts = ["total", "items", "place"] as const;
export type OcrWrongPart = (typeof ocrWrongParts)[number];

/** A saved amount or a rating only counts for a reading this recent: the reading is matched to what the person did right after it. */
export const OCR_FOLLOW_UP_HOURS = 24;

/** The same reading, measured on the device. */
export type OcrReadingMeasure = {
  source: OcrSource;
  /** Size of the picture read, in pixels (none for a PDF with text). */
  width: number | null;
  height: number | null;
  sizeBytes: number;
  durationMs: number;
  textLength: number;
};

const LIMITS = { side: 20000, sizeBytes: 50 * 1024 * 1024, durationMs: 10 * 60 * 1000, textLength: 100000, count: 1000, cents: 100_000_000 } as const;

const isWhole = (value: unknown, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
const oneOf = <T extends string>(value: unknown, options: readonly T[]): value is T => typeof value === "string" && (options as readonly string[]).includes(value);
const invalid = () => new DomainError("ocr_reading_invalid", "Dados da leitura inválidos.");

/** Checks what the device sent about a reading: only known categories and plausible numbers are kept. */
export function parseMeasure(input: Record<string, unknown>): OcrReadingMeasure {
  const { source, width, height, sizeBytes, durationMs, textLength } = input;
  const side = (value: unknown) => value === null || isWhole(value, LIMITS.side);
  if (!oneOf(source, ocrSources) || !side(width) || !side(height) || !isWhole(sizeBytes, LIMITS.sizeBytes) || !isWhole(durationMs, LIMITS.durationMs) || !isWhole(textLength, LIMITS.textLength)) {
    throw invalid();
  }
  return { source, width: width as number | null, height: height as number | null, sizeBytes, durationMs, textLength };
}

export type OcrNoteResult = {
  refused: boolean;
  noteKind: (typeof ocrNoteKinds)[number];
  suggestedTotalCents: Cents | null;
  itemsCount: number;
  warningsCount: number;
  /** The QR code of the note, when it had one: the state of the note and what its tax site did. */
  qr: { state: string; outcome: OcrQrOutcome } | null;
};

export function parseNoteResult(input: Record<string, unknown>): OcrNoteResult {
  const { refused, noteKind, suggestedTotalCents, itemsCount, warningsCount, qr = null } = input;
  const qrValid = qr === null || (typeof qr === "object" && /^[A-Z]{2}$/.test(String((qr as { state?: unknown }).state)) && oneOf((qr as { outcome?: unknown }).outcome, ocrQrOutcomes));
  if (typeof refused !== "boolean" || !oneOf(noteKind, ocrNoteKinds) || !(suggestedTotalCents === null || isWhole(suggestedTotalCents, LIMITS.cents)) || !isWhole(itemsCount, LIMITS.count) || !isWhole(warningsCount, LIMITS.count) || !qrValid) {
    throw invalid();
  }
  const parsedQr = qr === null ? null : { state: (qr as { state: string }).state, outcome: (qr as { outcome: OcrQrOutcome }).outcome };
  return { refused, noteKind, suggestedTotalCents: suggestedTotalCents as Cents | null, itemsCount, warningsCount, qr: parsedQr };
}

export function parseReceiptResult(input: Record<string, unknown>): { outcome: OcrReceiptOutcome; issueCodes: string[] } {
  const { outcome, issueCodes } = input;
  if (!oneOf(outcome, ocrReceiptOutcomes) || !Array.isArray(issueCodes) || issueCodes.length > 20 || !issueCodes.every((code) => typeof code === "string" && /^[a-z_]{1,40}$/.test(code))) {
    throw invalid();
  }
  return { outcome, issueCodes: [...new Set(issueCodes as string[])] };
}

export function parseRating(rating: unknown, wrongParts: unknown): { rating: OcrRating; wrongParts: OcrWrongPart[] } {
  if (!oneOf(rating, ocrRatings) || !Array.isArray(wrongParts) || !wrongParts.every((part) => oneOf(part, ocrWrongParts))) {
    throw invalid();
  }
  return { rating, wrongParts: rating === "good" ? [] : [...new Set(wrongParts as OcrWrongPart[])] };
}

/** One stored reading, as the summary needs it. */
export type OcrReadingRow = {
  kind: OcrDocumentKind;
  source: OcrSource;
  durationMs: number;
  refused: boolean;
  suggestedTotalCents: Cents | null;
  savedTotalCents: Cents | null;
  receiptOutcome: OcrReceiptOutcome | null;
  issueCodes: string[];
  rating: OcrRating | null;
  wrongParts: OcrWrongPart[];
  qrState: string | null;
  qrOutcome: OcrQrOutcome | null;
};

export type OcrSummary = {
  notes: {
    read: number;
    refused: number;
    /** Notes read and then saved as an expense: the suggested total is compared with the amount saved. */
    saved: number;
    totalKept: number;
    rated: number;
    good: number;
    wrong: Record<OcrWrongPart, number>;
    bySource: Record<OcrSource, { read: number; totalKept: number; saved: number }>;
    /** Notes with a QR code, by state: what the tax site did. */
    qrByState: { state: string; outcomes: Record<OcrQrOutcome, number> }[];
  };
  receipts: { read: number; outcomes: Record<OcrReceiptOutcome, number>; issues: { code: string; count: number }[] };
  /** Middle time of a reading, in milliseconds (half take less, half take more); null without readings. */
  medianMs: number | null;
};

/** Counts how the reader did, for the administration page. */
export function summarizeReadings(rows: OcrReadingRow[]): OcrSummary {
  const notes = rows.filter((row) => row.kind === "note");
  const receipts = rows.filter((row) => row.kind === "receipt");
  const saved = notes.filter((row) => row.savedTotalCents !== null);
  const kept = (row: OcrReadingRow) => row.savedTotalCents !== null && row.suggestedTotalCents === row.savedTotalCents;
  const bySource = Object.fromEntries(
    ocrSources.map((source) => {
      const fromSource = notes.filter((row) => row.source === source);
      return [source, { read: fromSource.length, saved: fromSource.filter((row) => row.savedTotalCents !== null).length, totalKept: fromSource.filter(kept).length }];
    }),
  ) as OcrSummary["notes"]["bySource"];
  const rated = notes.filter((row) => row.rating !== null);
  const states = [...new Set(notes.flatMap((row) => (row.qrState ? [row.qrState] : [])))].sort();
  const qrByState = states.map((state) => ({
    state,
    outcomes: Object.fromEntries(ocrQrOutcomes.map((outcome) => [outcome, notes.filter((row) => row.qrState === state && row.qrOutcome === outcome).length])) as Record<OcrQrOutcome, number>,
  }));
  const issueCounts = new Map<string, number>();
  for (const row of receipts) for (const code of row.issueCodes) issueCounts.set(code, (issueCounts.get(code) ?? 0) + 1);
  const durations = rows.map((row) => row.durationMs).sort((a, b) => a - b);
  return {
    notes: {
      read: notes.length,
      refused: notes.filter((row) => row.refused).length,
      saved: saved.length,
      totalKept: saved.filter(kept).length,
      rated: rated.length,
      good: rated.filter((row) => row.rating === "good").length,
      wrong: Object.fromEntries(ocrWrongParts.map((part) => [part, rated.filter((row) => row.wrongParts.includes(part)).length])) as Record<OcrWrongPart, number>,
      bySource,
      qrByState,
    },
    receipts: {
      read: receipts.length,
      outcomes: Object.fromEntries(ocrReceiptOutcomes.map((outcome) => [outcome, receipts.filter((row) => row.receiptOutcome === outcome).length])) as Record<OcrReceiptOutcome, number>,
      issues: [...issueCounts].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count || a.code.localeCompare(b.code)),
    },
    medianMs: durations.length === 0 ? null : (durations[Math.floor((durations.length - 1) / 2)] as number),
  };
}
