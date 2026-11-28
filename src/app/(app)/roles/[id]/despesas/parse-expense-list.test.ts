import { describe, expect, it } from "vitest";
import { parseExpenseList } from "./parse-expense-list";

describe("parseExpenseList", () => {
  it("lê uma despesa por linha, com o valor no fim, e ignora linhas vazias", () => {
    expect(parseExpenseList("Carne 120,50\n\n  Gelo e carvão R$ 35\r\nCerveja 1.234,00")).toEqual([
      { description: "Carne", totalCents: 12050 },
      { description: "Gelo e carvão", totalCents: 3500 },
      { description: "Cerveja", totalCents: 123400 },
    ]);
  });

  it("uma linha ilegível cancela tudo e diz qual é", () => {
    expect(() => parseExpenseList("Carne 120\nSó texto")).toThrowError(expect.objectContaining({ code: "invalid_list_line", message: expect.stringContaining("Linha 2") }));
  });

  it("recusa lista vazia e lista longa demais", () => {
    expect(() => parseExpenseList("  \n ")).toThrowError(expect.objectContaining({ code: "empty_list" }));
    expect(() => parseExpenseList(Array.from({ length: 51 }, () => "A 1").join("\n"))).toThrowError(expect.objectContaining({ code: "list_too_long" }));
  });
});
