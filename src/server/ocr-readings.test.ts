import { beforeEach, describe, expect, it, vi } from "vitest";
import { ocrReadings } from "@/db/schema";
import { createTestDatabase } from "@/test/database";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db/client", () => ({
  getDb: () => state.db,
  getServiceDb: () => state.db,
  asService: <T>(work: () => Promise<T>) => work(),
}));

const server = await import("./ocr-readings");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>;
const db = () => state.db as TestDb;

const measure = { source: "photo", width: 1200, height: 1600, sizeBytes: 300000, durationMs: 2500, textLength: 800 };
const note = { refused: false, noteKind: "invoice", suggestedTotalCents: 4550, itemsCount: 3, warningsCount: 0 };
const HOUR = 60 * 60 * 1000;

beforeEach(async () => {
  state.db = await createTestDatabase();
});

describe("leituras de documentos", () => {
  it("guarda a leitura da nota só com números e categorias, e depois o valor salvo e a resposta", async () => {
    const id = await server.recordNoteReading(measure, note);
    await server.markNoteSaved(id, 4500);
    await server.rateNoteReading(id, "bad", ["total"]);
    const [row] = await db().select().from(ocrReadings);
    expect(row).toMatchObject({ kind: "note", source: "photo", suggestedTotalCents: 4550, savedTotalCents: 4500, rating: "bad", wrongParts: ["total"] });
  });

  it("guarda o estado e o que a SEFAZ fez com o QR da nota", async () => {
    await server.recordNoteReading({ ...measure, source: "qr_sefaz", width: null, height: null, textLength: 0 }, { ...note, qr: { state: "RS", outcome: "found" } });
    await server.recordNoteReading(measure, { ...note, qr: { state: "MG", outcome: "captcha" } });
    const rows = await db().select().from(ocrReadings);
    expect(rows.map((row) => [row.source, row.qrState, row.qrOutcome]).sort()).toEqual([["photo", "MG", "captcha"], ["qr_sefaz", "RS", "found"]]);
    expect((await server.getReadingSummary()).notes.qrByState.map((entry) => entry.state)).toEqual(["MG", "RS"]);
  });

  it("o valor salvo e a resposta valem uma vez só, e só para a leitura recente", async () => {
    const id = await server.recordNoteReading(measure, note);
    await server.markNoteSaved(id, 4500);
    await server.markNoteSaved(id, 9999);
    await server.rateNoteReading(id, "good", []);
    await server.rateNoteReading(id, "bad", ["items"]);
    expect((await db().select().from(ocrReadings))[0]).toMatchObject({ savedTotalCents: 4500, rating: "good", wrongParts: [] });

    const old = await server.recordNoteReading(measure, note);
    const later = new Date(Date.now() + 25 * HOUR);
    await server.markNoteSaved(old, 100, later);
    await server.rateNoteReading(old, "good", [], later);
    const [row] = (await db().select().from(ocrReadings)).filter((reading) => reading.id === old);
    expect(row).toMatchObject({ savedTotalCents: null, rating: null });
  });

  it("nota recusada não recebe valor salvo; comprovante não recebe resposta", async () => {
    const refused = await server.recordNoteReading(measure, { ...note, refused: true, noteKind: "unknown", suggestedTotalCents: null, itemsCount: 0 });
    await server.markNoteSaved(refused, 100);
    await server.recordReceiptReading({ ...measure, source: "print" }, { outcome: "refused", issueCodes: ["scheduled_pix"] });
    const rows = await db().select().from(ocrReadings);
    expect(rows.find((row) => row.id === refused)?.savedTotalCents).toBeNull();
    expect(rows.find((row) => row.kind === "receipt")).toMatchObject({ receiptOutcome: "refused", issueCodes: ["scheduled_pix"], rating: null });
  });

  it("recusa dados inválidos sem gravar", async () => {
    await expect(server.recordNoteReading({ ...measure, source: "camera" }, note)).rejects.toMatchObject({ code: "ocr_reading_invalid" });
    await expect(server.recordReceiptReading(measure, { outcome: "settled", issueCodes: ["Maria"] })).rejects.toMatchObject({ code: "ocr_reading_invalid" });
    expect(await db().select().from(ocrReadings)).toEqual([]);
  });

  it("resume os últimos 30 dias para a administração", async () => {
    const id = await server.recordNoteReading(measure, note);
    await server.markNoteSaved(id, 4550);
    await server.recordReceiptReading(measure, { outcome: "settled", issueCodes: [] });
    const summary = await server.getReadingSummary();
    expect(summary.notes).toMatchObject({ read: 1, saved: 1, totalKept: 1 });
    expect(summary.receipts.outcomes.settled).toBe(1);
    expect((await server.getReadingSummary(30, new Date(Date.now() + 31 * 24 * HOUR))).notes.read).toBe(0);
  });
});
