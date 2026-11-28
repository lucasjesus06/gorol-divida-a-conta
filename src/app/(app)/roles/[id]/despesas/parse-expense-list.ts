import { DomainError } from "@/domain/domain-error";
import { parseMoneyToCents } from "@/domain/money";

export type ListedExpense = { description: string; totalCents: number };

/** Most expenses noted at once: a list this long is a mistake or a paste from somewhere else. */
export const MAX_LISTED_EXPENSES = 50;

/**
 * One expense per line, "description value": the value is the last word ("Carne 120,50", "Gelo e carvão R$ 35").
 * Blank lines are skipped. A line that cannot be read stops everything, so nothing is saved by half.
 */
export function parseExpenseList(text: string): ListedExpense[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
  if (lines.length === 0) {
    throw new DomainError("empty_list", "Escreva ao menos uma despesa, uma por linha: descrição e valor.");
  }
  if (lines.length > MAX_LISTED_EXPENSES) {
    throw new DomainError("list_too_long", `A lista aceita até ${MAX_LISTED_EXPENSES} despesas por vez.`);
  }
  return lines.map((line, index) => {
    const match = /^(.+?)\s+(?:R\$\s*)?(\d[\d.,]*)$/.exec(line);
    if (!match) {
      throw new DomainError("invalid_list_line", `Linha ${index + 1}: use descrição e valor, como "Carne 120,50".`);
    }
    return { description: match[1].trim(), totalCents: parseMoneyToCents(match[2]) };
  });
}
