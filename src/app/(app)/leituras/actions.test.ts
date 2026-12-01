import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/domain-error";

const auth = vi.hoisted(() => ({ getRenderProfile: vi.fn() }));
const readings = vi.hoisted(() => ({ recordNoteReading: vi.fn(), recordReceiptReading: vi.fn(), rateNoteReading: vi.fn() }));
vi.mock("@/server/auth", () => auth);
vi.mock("@/server/ocr-readings", () => readings);
const sefaz = vi.hoisted(() => ({ fetchNoteFromQr: vi.fn() }));
vi.mock("@/server/sefaz", () => sefaz);

const actions = await import("./actions");
const readingId = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  auth.getRenderProfile.mockResolvedValue({ personId: "p1" });
});

describe("leituras de documentos pela tela", () => {
  it("grava a leitura da nota e devolve o identificador para o que vem depois", async () => {
    readings.recordNoteReading.mockResolvedValue(readingId);
    expect(await actions.recordNoteReadingAction({ measure: { a: 1 }, result: { b: 2 } })).toEqual({ readingId });
    expect(auth.getRenderProfile).toHaveBeenCalled();
    expect(readings.recordNoteReading).toHaveBeenCalledWith({ a: 1 }, { b: 2 });
  });

  it("dado inválido é ignorado em silêncio: medir nunca atrapalha a pessoa", async () => {
    readings.recordNoteReading.mockRejectedValue(new DomainError("ocr_reading_invalid", "x"));
    expect(await actions.recordNoteReadingAction({ measure: {}, result: {} })).toEqual({});
    readings.recordReceiptReading.mockRejectedValue(new DomainError("ocr_reading_invalid", "x"));
    await expect(actions.recordReceiptReadingAction({ measure: {}, result: {} })).resolves.toBeUndefined();
  });

  it("a resposta só segue com uma leitura válida", async () => {
    await actions.rateNoteReadingAction({ readingId: "x", rating: "good", wrongParts: [] });
    expect(readings.rateNoteReading).not.toHaveBeenCalled();
    await actions.rateNoteReadingAction({ readingId, rating: "bad", wrongParts: ["total"] });
    expect(readings.rateNoteReading).toHaveBeenCalledWith(readingId, "bad", ["total"]);
  });
});

describe("nota pelo QR", () => {
  it("devolve o rascunho da nota da SEFAZ, ou o motivo de não ter vindo", async () => {
    sefaz.fetchNoteFromQr.mockResolvedValue({ state: "RS", found: true, page: { place: "BAR", date: null, items: [{ description: "PIZZA", quantity: "1", unit: "UN", unitCents: 4000, totalCents: 4000 }], discountCents: null, totalCents: 4000 } });
    expect(await actions.readNoteFromQrAction({ qr: "https://x.gov.br" })).toMatchObject({ state: "RS", draft: { totalCents: 4000, items: [{ description: "PIZZA" }] } });
    sefaz.fetchNoteFromQr.mockResolvedValue({ state: "MG", found: false, reason: "captcha" });
    expect(await actions.readNoteFromQrAction({ qr: "https://x.gov.br" })).toEqual({ state: "MG", unavailable: "captcha" });
    sefaz.fetchNoteFromQr.mockResolvedValue(null);
    expect(await actions.readNoteFromQrAction({ qr: "outro QR" })).toEqual({});
    expect(auth.getRenderProfile).toHaveBeenCalled();
  });
});
