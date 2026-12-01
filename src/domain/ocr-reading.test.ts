import { describe, expect, it } from "vitest";
import { parseMeasure, parseNoteResult, parseRating, parseReceiptResult, summarizeReadings, type OcrReadingRow } from "./ocr-reading";

const measure = { source: "photo", width: 1200, height: 1600, sizeBytes: 300000, durationMs: 2500, textLength: 800 };

describe("dados da leitura enviados pelo aparelho", () => {
  it("aceita categorias conhecidas e números plausíveis", () => {
    expect(parseMeasure(measure)).toEqual(measure);
    expect(parseMeasure({ ...measure, source: "pdf_text", width: null, height: null }).width).toBeNull();
    expect(parseNoteResult({ refused: false, noteKind: "invoice", suggestedTotalCents: 4550, itemsCount: 3, warningsCount: 0 }).suggestedTotalCents).toBe(4550);
    expect(parseNoteResult({ refused: false, noteKind: "invoice", suggestedTotalCents: 4550, itemsCount: 3, warningsCount: 0, qr: { state: "RS", outcome: "found" } }).qr).toEqual({ state: "RS", outcome: "found" });
    expect(parseMeasure({ ...measure, source: "qr_sefaz", width: null, height: null, textLength: 0 }).source).toBe("qr_sefaz");
    expect(parseReceiptResult({ outcome: "refused", issueCodes: ["scheduled_pix", "scheduled_pix"] })).toEqual({ outcome: "refused", issueCodes: ["scheduled_pix"] });
  });

  it("recusa o que não é categoria conhecida, número negativo ou texto livre", () => {
    expect(() => parseMeasure({ ...measure, source: "camera" })).toThrow();
    expect(() => parseMeasure({ ...measure, durationMs: -1 })).toThrow();
    expect(() => parseMeasure({ ...measure, sizeBytes: 1.5 })).toThrow();
    expect(() => parseNoteResult({ refused: "não", noteKind: "invoice", suggestedTotalCents: null, itemsCount: 0, warningsCount: 0 })).toThrow();
    expect(() => parseReceiptResult({ outcome: "settled", issueCodes: ["Maria Silva"] })).toThrow();
    expect(() => parseNoteResult({ refused: false, noteKind: "invoice", suggestedTotalCents: null, itemsCount: 0, warningsCount: 0, qr: { state: "Rio", outcome: "found" } })).toThrow();
    expect(() => parseNoteResult({ refused: false, noteKind: "invoice", suggestedTotalCents: null, itemsCount: 0, warningsCount: 0, qr: { state: "RS", outcome: "ok" } })).toThrow();
  });

  it("a nota: o que estava errado só vale quando a leitura não acertou", () => {
    expect(parseRating("good", ["total"])).toEqual({ rating: "good", wrongParts: [] });
    expect(parseRating("bad", ["total", "items", "total"])).toEqual({ rating: "bad", wrongParts: ["total", "items"] });
    expect(() => parseRating("meh", [])).toThrow();
    expect(() => parseRating("bad", ["cpf"])).toThrow();
  });
});

const row = (fields: Partial<OcrReadingRow>): OcrReadingRow => ({
  kind: "note",
  source: "photo",
  durationMs: 1000,
  refused: false,
  suggestedTotalCents: null,
  savedTotalCents: null,
  receiptOutcome: null,
  issueCodes: [],
  rating: null,
  wrongParts: [],
  qrState: null,
  qrOutcome: null,
  ...fields,
});

describe("resumo para a administração", () => {
  it("conta notas lidas, recusadas, salvas com o total sugerido e as respostas", () => {
    const summary = summarizeReadings([
      row({ suggestedTotalCents: 1000, savedTotalCents: 1000, rating: "good", durationMs: 1000 }),
      row({ source: "print", suggestedTotalCents: 1000, savedTotalCents: 1200, rating: "bad", wrongParts: ["total"], durationMs: 3000 }),
      row({ refused: true, durationMs: 2000 }),
      row({ kind: "receipt", receiptOutcome: "refused", issueCodes: ["scheduled_pix"], durationMs: 500 }),
      row({ kind: "receipt", receiptOutcome: "review", issueCodes: ["amount_differs", "scheduled_pix"], durationMs: 4000 }),
    ]);
    expect(summary.notes.qrByState).toEqual([]);
    expect(summary.notes).toMatchObject({ read: 3, refused: 1, saved: 2, totalKept: 1, rated: 2, good: 1, wrong: { total: 1, items: 0, place: 0 } });
    expect(summary.notes.bySource.photo).toEqual({ read: 2, saved: 1, totalKept: 1 });
    expect(summary.notes.bySource.print).toEqual({ read: 1, saved: 1, totalKept: 0 });
    expect(summary.receipts).toEqual({
      read: 2,
      outcomes: { settled: 0, review: 1, refused: 1 },
      issues: [
        { code: "scheduled_pix", count: 2 },
        { code: "amount_differs", count: 1 },
      ],
    });
    expect(summary.medianMs).toBe(2000);
  });

  it("sem leituras, tudo zero e sem tempo", () => {
    expect(summarizeReadings([]).medianMs).toBeNull();
    expect(summarizeReadings([]).notes.read).toBe(0);
  });
});

describe("notas com QR Code", () => {
  it("conta, por estado, o que a SEFAZ fez com o QR", () => {
    const summary = summarizeReadings([
      row({ source: "qr_sefaz", qrState: "RS", qrOutcome: "found", suggestedTotalCents: 4978, savedTotalCents: 4978 }),
      row({ source: "qr_sefaz", qrState: "RS", qrOutcome: "found" }),
      row({ source: "photo", qrState: "MG", qrOutcome: "captcha" }),
    ]);
    expect(summary.notes.qrByState).toEqual([
      { state: "MG", outcomes: { found: 0, captcha: 1, test_note: 0, unknown_page: 0, failed: 0 } },
      { state: "RS", outcomes: { found: 2, captcha: 0, test_note: 0, unknown_page: 0, failed: 0 } },
    ]);
    expect(summary.notes.bySource.qr_sefaz).toEqual({ read: 2, saved: 1, totalKept: 1 });
  });
});
