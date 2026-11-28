import { DomainError } from "@/domain/domain-error";
import { formatItemName } from "@/domain/item-catalog";
import { parseMoneyToCents } from "@/domain/money";

export type ListedExpense = { description: string; totalCents: number };

/** Most expenses noted at once: a list this long is a mistake or a paste from somewhere else. */
export const MAX_LISTED_EXPENSES = 50;

/**
 * The rows of the list, one expense each: description and value. Rows left empty are skipped; a half-filled or unreadable
 * row stops everything, so nothing is saved by half. The description is written the standard way.
 */
export function parseExpenseRows(descriptions: string[], values: string[]): ListedExpense[] {
  const rows = descriptions.map((description, index) => ({ line: index + 1, description: description.trim(), value: (values[index] ?? "").trim() })).filter((row) => row.description !== "" || row.value !== "");
  if (rows.length === 0) {
    throw new DomainError("empty_list", "Preencha ao menos uma despesa: descrição e valor.");
  }
  if (rows.length > MAX_LISTED_EXPENSES) {
    throw new DomainError("list_too_long", `A lista aceita até ${MAX_LISTED_EXPENSES} despesas por vez.`);
  }
  return rows.map((row) => {
    if (row.description === "" || row.value === "") {
      throw new DomainError("invalid_list_line", `Linha ${row.line}: informe a descrição e o valor.`);
    }
    try {
      return { description: formatItemName(row.description), totalCents: parseMoneyToCents(row.value) };
    } catch {
      throw new DomainError("invalid_list_line", `Linha ${row.line}: o valor não é válido. Use algo como 25,90.`);
    }
  });
}
