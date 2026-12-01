import { formatCents, type Cents } from "./money";
import { looksLikePixTransfer } from "./pix-receipt";

export type DocumentKind = "invoice" | "card_slip" | "unknown";

export type DraftItem = { description: string; totalCents: Cents; quantity: string };

/** What could be read from a note, a receipt or a card slip. Nothing becomes a bill until the person reviews it. */
export type BillDraft = {
  kind: DocumentKind;
  /** The place, when the first lines of the document say it. */
  description: string | null;
  /** The day, as year-month-day. */
  date: string | null;
  items: DraftItem[];
  serviceChargeCents: Cents | null;
  discountCents: Cents | null;
  /** The total printed on the document. */
  totalCents: Cents | null;
  /** Things the person should look at before accepting the draft. */
  warnings: string[];
};

const MONEY = String.raw`\d{1,3}(?:\.\d{3})*,\d{2}`;
const TRAILING_MONEY = new RegExp(String.raw`(?:R[$S5]\s*)?(${MONEY})\s*$`);

const toCents = (text: string): Cents => Math.round(Number(text.replace(/\./g, "").replace(",", ".")) * 100);
const lastMoney = (line: string): Cents | null => {
  const match = line.match(TRAILING_MONEY);
  return match ? toCents(match[1] as string) : null;
};

const MONTHS_PATTERN = /\b(\d{2})[/.-](\d{2})[/.-](\d{4})\b/;

function readDate(text: string): string | null {
  const match = text.match(MONTHS_PATTERN);
  if (!match) return null;
  const [, day, month, year] = match as unknown as [string, string, string, string];
  const date = new Date(`${year}-${month}-${day}T12:00:00Z`);
  return Number.isNaN(date.getTime()) || date.getUTCMonth() + 1 !== Number(month) ? null : `${year}-${month}-${day}`;
}

const HEADER = /(cnpj|cpf|cupom|nota fiscal|nfc-?e|danfe|documento auxiliar|inscri|endere[cç]o|rua |av\.? |avenida|telefone|fone|www\.|comprovante|via do|via cliente|extrato|pedido|ie:|im:)/i;

function readPlace(lines: string[]): string | null {
  for (const line of lines.slice(0, 6)) {
    const letters = line.replace(/[^A-Za-zÀ-ÿ]/g, "");
    if (letters.length >= 4 && !HEADER.test(line) && !/\d{4,}/.test(line)) {
      return line.replace(/\s+/g, " ").trim().slice(0, 120);
    }
  }
  return null;
}

const NOT_AN_ITEM = /\b(sub\s*-?total|[TI1L]otal|troco|dinheiro|cart[aã]o|d[eé]bito|cr[eé]dito|pix|desconto|servi[cç]o|taxa|gorjeta|pagamento|pago|tributos?|impostos?|acr[eé]scimo|valor|itens?|qtd|qtde|ncm|cfop|aprox|ibpt)\b|lei\s*(?:federal\s*)?(?:n[ºo°.]?\s*)?12\.?741/i;
const SERVICE = /(servi[cç]o|gorjeta)/i;

/** The heading of the table of products ("COD DESCRIÇÃO QTD UN VL UNIT VL TOTAL"): the items start after it. */
const TABLE_HEADER = /\b(descri[cç][aã]o|produto)\b.*\b(qtd|qtde|quant|vl|valor|total|pre[cç]o)\b/i;
/** The summary after the products: the items end there. */
const TABLE_END = /^(?:sub\s*-?total|[TI1L]otal\b|va[lb]or total|va[lb]o[rs] [aà] pagar|[TI1L]otal [aà] pagar|q[tf]d[ae]?\.? total|quantidade total)/i;

/** What optical reading confuses inside numbers: O and D for 0, I and l for 1, S for 5, B for 8. */
const DIGIT_LOOKALIKES: Record<string, string> = { O: "0", o: "0", D: "0", I: "1", l: "1", S: "5", B: "8" };
const NUMBER_LIKE = /(?<![A-Za-zÀ-ÿ\d])[\dOoDIlSB]{1,3}(?:\.[\dOoDIlSB]{3})*,[\dOoDIlSB]{2}(?![A-Za-zÀ-ÿ\d])/g;

/** Fixes the letters read inside amounts ("1O,5O" is 10,50); a piece with no digit at all is left alone. */
export function fixDigits(line: string): string {
  return line.replace(NUMBER_LIKE, (piece) => (/\d/.test(piece) ? piece.replace(/[OoDIlSB]/g, (char) => DIGIT_LOOKALIKES[char] as string) : piece));
}

const LOOKALIKE = "[\\dOoDIlSB]";
/** An amount whose comma was read as a dot or a space ("65.34", "34 BO"), followed only by what is not a digit. */
const LOOSE_AMOUNT = new RegExp(String.raw`(?<![\p{L}\d.,])(${LOOKALIKE}{1,3}(?:\.${LOOKALIKE}{3})*)([.,]| )(${LOOKALIKE}{2})(?![\d.,])(?=(\D*)$)`, "u");
/** The tax code an old fiscal printer prints between the unit price and the total ("01T18,00%", "F1", "I1"). */
const TAX_CODE = /(?<=\s)\d{0,2}[TFIN]\d{0,2}(?:[.,]\d{2}%?)?(?=\s)/g;

/**
 * Puts the last amount of a line back in the shape "12,34": optical reading often turns the comma into a dot or a
 * space, and leaves stray marks after the amount (from the table or the hand around the paper), which are dropped.
 * A space only counts as the comma when the amount ends the line, so "001 30 CAIPIRA" stays as it is.
 */
export function normalizeAmounts(line: string): string {
  // An amount with a dot and exactly two decimals ("36.99") is an amount anywhere in the line; "1.000" is a quantity.
  const withoutTaxCode = line
    .replace(TAX_CODE, "")
    .replace(/\s+/g, " ")
    .replace(/(?<![\d.,])(\d{1,3}(?:\.\d{3})*)\.(\d{2})(?![\d.,])/g, "$1,$2");
  const match = withoutTaxCode.match(LOOSE_AMOUNT);
  if (!match || match.index === undefined) return withoutTaxCode;
  const [, integer, separator, cents, after] = match as unknown as [string, string, string, string, string];
  if (separator === " " && after.trim() !== "") return withoutTaxCode;
  if ((integer + cents).replace(/\D/g, "").length < 2) return withoutTaxCode;
  const digits = (text: string) => text.replace(/[OoDIlSB]/g, (char) => DIGIT_LOOKALIKES[char] as string);
  return `${withoutTaxCode.slice(0, match.index)}${digits(integer)},${digits(cents)}`;
}

/** A unit as printed after a quantity: UN, KG, PC, CXA1, UND9, GR… (a few letters, sometimes a digit). */
const UNIT = String.raw`[A-Za-z]{1,4}\d?\.?`;
/** A line with only the quantity and the prices of the product named on the line above ("2 UN X 9,00 18,00"). */
const PRICE_TAIL = new RegExp(String.raw`^(?:\d+(?:[.,]\d{1,4})?\s*(?:${UNIT})?\s*(?:[xX*]\s*)?)?(?:R[$S5]\s*)?[\d.,]+(?:\s+(?:R[$S5]\s*)?[\d.,]+)?(?:\s+\S{1,8})?$`);
const hasWord = (line: string) => /[A-Za-zÀ-ÿ]{3,}/.test(line.replace(new RegExp(String.raw`(?<=\d\s*)${UNIT}(?=\s*[xX*\d])`, "g"), ""));
/** A line with only codes, which some notes print under the name of the product ("(7687222)", "(00076872220044)"). */
const isCodeLine = (line: string) => /^[([]?[\dA-Z)( ]{4,}[)\]]?$/.test(line) && !/[A-Za-z]{3}/.test(line) && (line.match(/\d/g) ?? []).length >= 4;

/**
 * Joins the products printed in more than one line: the name above and the quantity and prices below, with the lines
 * of codes some notes print between them.
 */
function joinTwoLineItems(lines: string[]): string[] {
  const joined: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] as string;
    let next = index + 1;
    while (next < lines.length && next <= index + 3 && isCodeLine(lines[next] as string) && lastMoney(lines[next] as string) === null) next += 1;
    const tail = lines[next];
    if (tail !== undefined && lastMoney(line) === null && hasWord(line) && !NOT_AN_ITEM.test(line) && PRICE_TAIL.test(tail) && !hasWord(tail)) {
      joined.push(`${line} ${tail}`);
      index = next;
    } else {
      joined.push(line);
    }
  }
  return joined;
}

/** The lines where the products are: after the table heading, when there is one, and before the summary. */
function productZone(lines: string[]): string[] {
  const header = lines.findIndex((line) => TABLE_HEADER.test(line));
  const from = header === -1 ? 0 : header + 1;
  const end = lines.findIndex((line, index) => index >= from && TABLE_END.test(line));
  return lines.slice(from, end === -1 ? lines.length : end);
}

const parseQuantity = (text: string) => Number(text.replace(",", "."));

/**
 * An item; what its line says it should cost when the quantity times the unit price disagrees with the total read; and
 * whether its line proves its amount (the quantity times the unit price is the total read).
 */
type ReadItem = { item: DraftItem; alternativeCents: Cents | null; proven: boolean };

/** "1 UN X 15,00", "0,500 KG X 18,00 9,00", "1.000 UND x 8,50 8,50": quantity, unit, unit price and, when printed, total. */
const QUANTITY_TIMES_PRICE = new RegExp(String.raw`(?:^|\s)(\d{1,4}(?:[.,]\d{1,4})?)\s*(?:${UNIT})?\s*[xX*]\s*(?:R[$S5]\s*)?(${MONEY})(?:\s+(?:R[$S5]\s*)?(${MONEY}))?(?:\s+\S{1,8})?$`);
/** The largest quantity a line can prove by itself (100 masks at 1,50 is a real note). */
const MAX_QUANTITY = 999;

/** A product code: mostly digits (zeros are often read as letters), or letters then digits ("AR062021"). */
const isCode = (token: string) => (/^[0-9A-Z]{8,16}$/.test(token) && (token.match(/\d/g) ?? []).length >= 6) || /^[A-Z]{0,3}\d{1,8}$/.test(token);

/** One line of a note: "2 x CERVEJA 10,00 20,00", "001 PIZZA 1 UN 40,00 40,00", "1x Pizza R$ 40,00" or "PIZZA 40,00". */
function readItem(line: string): ReadItem | null {
  if (NOT_AN_ITEM.test(line)) return null;
  // The item number and the product code at the start are not part of the name: "001 188 MARMITEX", "001 7891234567890
  // LEITE", "AR062021 REF.TISS". A lone number before a word is a quantity ("2 CERVEJA"), unless it has 3 digits or more.
  const tokens = line.split(" ");
  // A stray character the reader took from the lines of a table may sit between the code and the name ("7 AGUA").
  const startsWithWord = (index: number) => /[A-Za-zÀ-ÿ]{2,}/.test(tokens[index] ?? "") || ((tokens[index] ?? "").length === 1 && /[A-Za-zÀ-ÿ]{2,}/.test(tokens[index + 1] ?? ""));
  if (/^\d{1,3}$/.test(tokens[0] ?? "") && isCode(tokens[1] ?? "") && startsWithWord(2)) tokens.splice(0, 2);
  else if (/^[0-9A-Z]{8,16}$/.test(tokens[0] ?? "") && isCode(tokens[0] ?? "") && startsWithWord(1)) tokens.splice(0, 1);
  let rest = tokens.join(" ");

  let totalCents: Cents | null;
  let unitCents: Cents | null = null;
  let quantity = "1";
  let lostComma = false;
  const times = rest.match(QUANTITY_TIMES_PRICE);
  if (times && times.index !== undefined) {
    // The quantity and the unit price are explicit; a missing total is their product.
    quantity = (times[1] as string).replace(".", ",").replace(/(,\d*?)0+$/, "$1").replace(/,$/, "");
    unitCents = toCents(times[2] as string);
    totalCents = times[3] ? toCents(times[3]) : Math.round(parseQuantity(quantity) * unitCents);
    rest = rest.slice(0, times.index).trim();
  } else {
    totalCents = lastMoney(rest);
    if (totalCents === null) {
      // A total read without its comma ("1800"): only kept when the unit price and the quantity prove it below.
      const bare = rest.match(/\s(\d{3,6})\s*$/);
      if (!bare) return null;
      totalCents = Number(bare[1]);
      lostComma = true;
      rest = rest.slice(0, rest.length - bare[0].length).trim();
    } else {
      rest = rest.replace(TRAILING_MONEY, "").trim();
    }

    const unit = rest.match(new RegExp(String.raw`(?:^|\s)(?:R[$S5]\s*)?(${MONEY})$`));
    unitCents = unit ? toCents(unit[1] as string) : null;
    if (unit) rest = rest.slice(0, rest.length - unit[0].length).trim();
    rest = rest.replace(/\s*[xX*]\s*$/, "").trim();

    const trailing = rest.match(/\s(\d+(?:[.,]\d{1,3})?)\s*(?:x|[A-Za-z]{1,4}\d?)?\.?$/i);
    const leading = rest.match(/^(\d{1,2})\s*[xX]?\s+(?=[A-Za-zÀ-ÿ])/);
    if (trailing && unitCents !== null) {
      quantity = (trailing[1] as string).replace(".", ",").replace(/(,\d*?)0+$/, "$1").replace(/,$/, "");
      rest = rest.slice(0, rest.length - trailing[0].length).trim();
    } else if (leading) {
      quantity = leading[1] as string;
      rest = rest.slice(leading[0].length).trim();
    }
  }
  if (totalCents <= 0) return null;
  // A leading code of three or more digits is the product code, not a quantity.
  rest = rest.replace(/^\d{3,}\s+/, "").replace(/^[-–—.|\s]+|[-–—.|<>\s]+$/g, "");

  // Bits the reader takes from the lines of a table ("7", "T", ")") between the code and the name, and a 0 or a 1 read
  // inside a word ("SUC0", "D1AMANTE") are cleaned from the name.
  rest = rest
    .replace(/^(?:[^\s\p{L}\d]|\S)\s+(?=\p{L}{2,})/u, "")
    .replace(/(?<=\p{L})0(?![\d.,])/gu, "O")
    .replace(/(?<=\p{L})1(?=\p{L})/gu, "I");
  const letters = rest.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length < 3) return null;

  // The proof: the quantity times the unit price is the total of the line.
  let alternativeCents: Cents | null = null;
  let proven = false;
  const amount = parseQuantity(quantity);
  if (unitCents !== null && Number.isFinite(amount) && amount > 0) {
    const expected = Math.round(amount * unitCents);
    proven = expected === totalCents;
    if (expected !== totalCents) {
      const impliedQuantity = totalCents / unitCents;
      if (!lostComma && Number.isInteger(impliedQuantity) && impliedQuantity >= 1 && impliedQuantity <= MAX_QUANTITY) {
        // The total and the unit price agree on another quantity: it was the quantity that was misread.
        quantity = String(impliedQuantity);
        proven = true;
      } else if (lostComma) {
        return null;
      } else {
        alternativeCents = expected;
      }
    }
  } else if (lostComma) {
    return null;
  }
  return { item: { description: rest.replace(/\s+/g, " ").slice(0, 120), totalCents, quantity }, alternativeCents, proven };
}

/** "Total R$ 150": the cents were lost; after "R$" a whole number is in reais. */
const wholeReais = (line: string): Cents | null => {
  const match = line.match(/R[$S5]\s*(\d{1,5})\s*$/);
  return match ? Number(match[1]) * 100 : null;
};

function labelledMoney(lines: string[], label: RegExp, take: "first" | "last"): Cents | null {
  const found: Cents[] = [];
  lines.forEach((line, index) => {
    if (!label.test(line)) return;
    const value = lastMoney(line) ?? wholeReais(line) ?? (index + 1 < lines.length ? lastMoney(lines[index + 1] as string) : null);
    if (value !== null) found.push(value);
  });
  return found.length === 0 ? null : (take === "first" ? found[0] : found[found.length - 1]) ?? null;
}

/** Digits the reader swaps on thermal paper, in both directions. */
const CONFUSED_DIGITS: Record<string, string[]> = { "0": ["8"], "1": ["7"], "3": ["8"], "5": ["6"], "6": ["8", "5"], "7": ["1"], "8": ["9", "6", "3", "0"], "9": ["8"] };
/** At most this many items are changed to make the note add up, and only one of them by a swapped digit. */
const MAX_AUDIT_CHANGES = 2;

/** The amounts that differ from `cents` by one digit the reader often swaps. */
function confusedVariants(cents: Cents): Cents[] {
  const text = String(cents);
  return [...text].flatMap((digit, index) => (CONFUSED_DIGITS[digit] ?? []).map((other) => Number(text.slice(0, index) + other + text.slice(index + 1)))).filter((value) => value > 0);
}

/**
 * The audit: when the items do not add up to the total of the note, the amounts are checked against each other. An
 * item its own line proves stays; another may be what its line says (quantity times unit price), or, for one amount
 * only, differ by a digit the reader often swaps. The total itself is only taken as misread when every item is proven by its own line. The fewest
 * changes that make everything add up are taken, and only when they are the only way to do it with that few changes;
 * otherwise nothing is changed and the person is warned.
 */
function audit(read: ReadItem[], totalCents: Cents, extraCents: Cents): { items: DraftItem[]; totalCents: Cents } | null {
  type Option = { value: Cents; swapped: boolean };
  // An item its own line proves is not changed.
  const options: Option[][] = read.map((found) =>
    found.proven
      ? []
      : [...(found.alternativeCents !== null ? [{ value: found.alternativeCents, swapped: false }] : []), ...confusedVariants(found.item.totalCents).map((value) => ({ value, swapped: true }))],
  );
  const sumOf = (values: Cents[]) => values.reduce((total, value) => total + value, 0) + extraCents;
  const original = read.map((found) => found.item.totalCents);
  type Solution = { values: Cents[]; totalCents: Cents; changes: number };
  const solutions: Solution[] = [];

  const allProven = read.every((found) => found.proven);
  if (allProven && confusedVariants(totalCents).includes(sumOf(original))) {
    solutions.push({ values: original, totalCents: sumOf(original), changes: 1 });
  }
  const search = (from: number, values: Cents[], changes: number, swapped: boolean) => {
    if (changes > 0 && sumOf(values) === totalCents) solutions.push({ values: [...values], totalCents, changes });
    if (changes >= MAX_AUDIT_CHANGES) return;
    for (let index = from; index < read.length; index += 1) {
      for (const option of options[index] as Option[]) {
        if (option.swapped && swapped) continue;
        const next = [...values];
        next[index] = option.value;
        search(index + 1, next, changes + 1, swapped || option.swapped);
      }
    }
  };
  search(0, original, 0, false);
  if (solutions.length === 0) return null;
  const fewest = Math.min(...solutions.map((solution) => solution.changes));
  // The same amounts reached in two ways (a swapped digit that is also what the line proves) are one answer.
  const best = [...new Map(solutions.filter((solution) => solution.changes === fewest).map((solution) => [`${solution.values.join()}|${solution.totalCents}`, solution])).values()];
  if (best.length !== 1) return null;
  const [solution] = best as [Solution];
  return { items: read.map((found, index) => ({ ...found.item, totalCents: solution.values[index] as Cents })), totalCents: solution.totalCents };
}

const CARD_SLIP = /(cr[eé]dito|d[eé]bito)/i;
const CARD_SLIP_MARKS = /(autoriza[cç][aã]o|nsu|aprovad|via (?:do )?(?:cliente|estabelecimento)|comprovante de venda|transa[cç][aã]o aprovada)/i;

/** Reads the text of a note, a receipt or a card slip into a draft. Whatever it cannot read stays empty. */
export function readBillDocument(text: string): BillDraft {
  const lines = text
    .split(/\r?\n/)
    // Marks read from the edge of the paper ("—", "»", "|") come before the first letter or digit.
    .map((line) => normalizeAmounts(fixDigits(line.replace(/\s+/g, " ").trim().replace(/^[^\p{L}\p{N}]+/u, ""))))
    .filter((line) => line !== "");
  const read = joinTwoLineItems(productZone(lines)).flatMap((line) => {
    const found = readItem(line);
    return found ? [found] : [];
  });
  let items = read.map((found) => found.item);

  const serviceLine = lines.filter((line) => SERVICE.test(line) && lastMoney(line) !== null);
  const serviceChargeCents = serviceLine.length > 0 ? lastMoney(serviceLine[serviceLine.length - 1] as string) : null;
  const discountCents = labelledMoney(lines, /desconto/i, "last");
  const printedTotal =
    labelledMoney(lines.filter((line) => !/sub\s*-?total/i.test(line)), /^(?:va[lb]or\s+)?[TI1L]otal\b|[TI1L]otal [aà] pagar|va[lb]o[rs] [aà] pagar|total geral|^va[lb]or\b|^venda\b/i, "last");

  const sum = (list: DraftItem[]) => list.reduce((total, item) => total + item.totalCents, 0) + (serviceChargeCents ?? 0) - (discountCents ?? 0);
  let totalCents = printedTotal;
  if (totalCents !== null && items.length > 0 && sum(items) !== totalCents) {
    const audited = audit(read, totalCents, (serviceChargeCents ?? 0) - (discountCents ?? 0));
    if (audited) [items, totalCents] = [audited.items, audited.totalCents];
  }

  const cleaned = lines.join("\n");
  const slip = CARD_SLIP.test(cleaned) && CARD_SLIP_MARKS.test(cleaned);
  const kind: DocumentKind = items.length > 0 && totalCents !== null ? "invoice" : slip && totalCents !== null ? "card_slip" : "unknown";

  const warnings: string[] = [];
  if (kind === "unknown") {
    warnings.push("Não foi possível identificar esta nota. Preencha os dados à mão.");
  }
  if (kind === "invoice") {
    const itemsSum = sum(items);
    if (totalCents !== null && itemsSum !== totalCents) {
      warnings.push(`A soma dos itens${serviceChargeCents ? " com a taxa" : ""} (${formatCents(itemsSum)}) não bate com o total da nota (${formatCents(totalCents)}). Confira os itens.`);
    }
  }

  return {
    kind,
    description: readPlace(lines),
    date: readDate(cleaned),
    items: kind === "card_slip" ? [] : items,
    serviceChargeCents,
    discountCents,
    totalCents,
    warnings,
  };
}

/**
 * Why a document cannot be used as the note of an expense, or null when it can: it needs a total or items that could
 * be read, and a Pix receipt belongs to a payment. A refused document is not attached; the expense can still be typed.
 */
export function noteRefusal(text: string, draft: BillDraft): string | null {
  if (looksLikePixTransfer(text)) {
    return "Isso parece um comprovante de Pix, não uma nota. O comprovante vai no pagamento, na divisão do rolê.";
  }
  if (draft.totalCents === null && draft.items.length === 0) {
    return "Isso não parece uma nota. Envie a foto, o print ou o PDF de uma nota, cupom ou comprovante da maquininha, ou preencha a despesa à mão.";
  }
  return null;
}
