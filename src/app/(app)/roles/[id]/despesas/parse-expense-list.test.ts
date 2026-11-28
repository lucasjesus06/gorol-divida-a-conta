import { describe, expect, it } from "vitest";
import { parseExpenseRows } from "./parse-expense-list";

describe("parseExpenseRows", () => {
  it("lê uma despesa por linha, escreve a descrição no padrão e ignora linhas vazias", () => {
    expect(parseExpenseRows(["batatinha", "", "gelo e carvão", "cano pvc"], ["12,50", "", "R$ 35", "1.234,00"])).toEqual([
      { description: "Batata Frita", totalCents: 1250 },
      { description: "Gelo e Carvão", totalCents: 3500 },
      { description: "Cano PVC", totalCents: 123400 },
    ]);
  });

  it("uma linha pela metade ou com valor ilegível cancela tudo e diz qual é", () => {
    expect(() => parseExpenseRows(["Carne", "Gelo"], ["120", ""])).toThrowError(expect.objectContaining({ code: "invalid_list_line", message: "Linha 2: informe a descrição e o valor." }));
    expect(() => parseExpenseRows(["Carne"], ["abc"])).toThrowError(expect.objectContaining({ code: "invalid_list_line", message: expect.stringContaining("Linha 1") }));
  });

  it("recusa lista vazia e lista longa demais", () => {
    expect(() => parseExpenseRows(["", " "], ["", ""])).toThrowError(expect.objectContaining({ code: "empty_list" }));
    expect(() => parseExpenseRows(Array.from({ length: 51 }, () => "A"), Array.from({ length: 51 }, () => "1"))).toThrowError(expect.objectContaining({ code: "list_too_long" }));
  });
});
