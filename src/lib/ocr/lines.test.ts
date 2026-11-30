import { describe, expect, it } from "vitest";
import { joinRows, type PlacedLine } from "./lines";

/** A piece of text from x to x + width, with its baseline at y and climbing `slope` per pixel. */
const piece = (text: string, x: number, y: number, width = 100, slope = 0): PlacedLine => ({
  text,
  bbox: { x0: x, y0: y - 20 + Math.min(0, slope * width), x1: x + width, y1: y + Math.max(0, slope * width) },
  baseline: { x0: x, y0: y, x1: x + width, y1: y + slope * width },
});

describe("joinRows", () => {
  it("junta na mesma linha o produto e o preço que o leitor separou, da esquerda para a direita", () => {
    const lines = [piece("9,00", 500, 101, 60), piece("SUCO LARANJA", 10, 100), piece("TOTAL", 10, 140), piece("18,00", 500, 141, 60)];
    expect(joinRows(lines)).toBe("SUCO LARANJA 9,00\nTOTAL 18,00");
  });

  it("segue a inclinação da linha numa foto torta", () => {
    const slope = Math.tan((7 * Math.PI) / 180);
    const lines = [piece("PIZZA", 10, 100, 100, slope), piece("40,00", 400, 100 + 390 * slope, 60, slope), piece("CERVEJA", 10, 130, 100, slope), piece("20,00", 400, 130 + 390 * slope, 60, slope)];
    expect(joinRows(lines)).toBe("PIZZA 40,00\nCERVEJA 20,00");
  });

  it("ignora linhas vazias e devolve vazio sem linhas", () => {
    expect(joinRows([piece(" ", 0, 0)])).toBe("");
    expect(joinRows([])).toBe("");
  });
});
