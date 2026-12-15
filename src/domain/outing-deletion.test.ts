import { describe, expect, it } from "vitest";
import { assertCanDeleteOuting, assertDeleteConfirmed, outingDeletionBlock } from "./outing-deletion";

const empty = { expenses: 0, payments: 0, otherRecords: 0, otherMembers: 0 };

describe("outingDeletionBlock", () => {
  it("rolê vazio e sem mais ninguém pode ser excluído", () => {
    expect(outingDeletionBlock(empty)).toBeNull();
    expect(() => assertCanDeleteOuting(empty)).not.toThrow();
  });

  it("qualquer despesa (até anulada), pagamento ou outro registro impede", () => {
    for (const change of [{ expenses: 1 }, { payments: 1 }, { otherRecords: 1 }]) {
      expect(outingDeletionBlock({ ...empty, ...change })).toContain("não pode ser excluído");
      expect(() => assertCanDeleteOuting({ ...empty, ...change })).toThrowError(expect.objectContaining({ code: "outing_cannot_be_deleted" }));
    }
  });

  it("outras pessoas no rolê impedem, com o caminho para resolver", () => {
    expect(outingDeletionBlock({ ...empty, otherMembers: 2 })).toContain("Remova-as");
  });
});

describe("assertDeleteConfirmed", () => {
  it("só exclui com a palavra EXCLUIR digitada", () => {
    expect(() => assertDeleteConfirmed("excluir ")).not.toThrow();
    expect(() => assertDeleteConfirmed("sim")).toThrowError(expect.objectContaining({ code: "outing_delete_not_confirmed" }));
    expect(() => assertDeleteConfirmed("")).toThrowError(expect.objectContaining({ code: "outing_delete_not_confirmed" }));
  });
});
