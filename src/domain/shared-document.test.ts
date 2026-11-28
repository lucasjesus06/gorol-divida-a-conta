import { describe, expect, it } from "vitest";
import { PENDING_DOCUMENT_MINUTES, isPendingDocumentFresh, validateDocument } from "./shared-document";

const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const pdf = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0, 0, 0]);
const text = new TextEncoder().encode("<script>alert(1)</script>");
const MB = 1024 * 1024;

describe("validateDocument", () => {
  it("aceita foto e PDF dentro do limite", () => {
    expect(() => validateDocument({ name: "nota.jpg", type: "image/jpeg", size: 2 * MB }, jpeg)).not.toThrow();
    expect(() => validateDocument({ name: "comprovante.pdf", type: "application/pdf", size: 100_000 }, pdf)).not.toThrow();
  });

  it("recusa arquivo grande, com o limite na mensagem", () => {
    expect(() => validateDocument({ name: "a.jpg", type: "image/jpeg", size: 11 * MB }, jpeg)).toThrowError(expect.objectContaining({ code: "file_too_large", message: "O arquivo passa do limite de 10 MB." }));
  });

  it("recusa tipo que não é imagem nem PDF, e arquivo vazio", () => {
    expect(() => validateDocument({ name: "a.mp4", type: "video/mp4", size: 1000 }, jpeg)).toThrowError(expect.objectContaining({ code: "file_type_not_allowed" }));
    expect(() => validateDocument({ name: "a.jpg", type: "image/jpeg", size: 0 }, jpeg)).toThrowError(expect.objectContaining({ code: "file_empty" }));
  });

  it("recusa arquivo que diz ser imagem mas não é", () => {
    expect(() => validateDocument({ name: "a.jpg", type: "image/jpeg", size: 1000 }, text)).toThrowError(expect.objectContaining({ code: "file_type_not_allowed", message: "O arquivo não é uma imagem nem um PDF." }));
  });
});

describe("isPendingDocumentFresh", () => {
  const now = Date.parse("2026-11-28T12:00:00Z");
  it("vale por 10 minutos", () => {
    expect(PENDING_DOCUMENT_MINUTES).toBe(10);
    expect(isPendingDocumentFresh(now - 9 * 60_000, now)).toBe(true);
    expect(isPendingDocumentFresh(now - 11 * 60_000, now)).toBe(false);
  });

  it("data inválida ou do futuro não vale", () => {
    expect(isPendingDocumentFresh(Number.NaN, now)).toBe(false);
    expect(isPendingDocumentFresh(now + 60_000, now)).toBe(false);
  });
});
