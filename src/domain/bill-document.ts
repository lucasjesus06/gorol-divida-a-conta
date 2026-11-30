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

const NOT_AN_ITEM = /\b(sub\s*-?total|total|troco|dinheiro|cart[aã]o|d[eé]bito|cr[eé]dito|pix|desconto|servi[cç]o|taxa|gorjeta|pagamento|pago|tributos?|impostos?|acr[eé]scimo|valor|itens?|qtd|qtde|ncm|cfop|aprox|ibpt)\b|lei\s*(?:federal\s*)?(?:n[ºo°.]?\s*)?12\.?741/i;
const SERVICE = /(servi[cç]o|gorjeta)/i;

/** The heading of the table of products ("COD DESCRIÇÃO QTD UN VL UNIT VL TOTAL"): the items start after it. */
const TABLE_HEADER = /\b(descri[cç][aã]o|produto)\b.*\b(qtd|qtde|quant|vl|valor|total|pre[cç]o)\b/i;
/** The summary after the products: the items end there. */
const TABLE_END = /^(?:sub\s*-?total|total\b|valor total|valor a pagar|total a pagar|qtd\.? total|quantidade total)/i;

/** What optical reading confuses inside numbers: O and D for 0, I and l for 1, S for 5, B for 8. */
const DIGIT_LOOKALIKES: Record<string, string> = { O: "0", o: "0", D: "0", I: "1", l: "1", S: "5", B: "8" };
const NUMBER_LIKE = /(?<![A-Za-zÀ-ÿ\d])[\dOoDIlSB]{1,3}(?:\.[\dOoDIlSB]{3})*,[\dOoDIlSB]{2}(?![A-Za-zÀ-ÿ\d])/g;

/** Fixes the letters read inside amounts ("1O,5O" is 10,50); a piece with no digit at all is left alone. */
export function fixDigits(line: string): string {
  return line.replace(NUMBER_LIKE, (piece) => (/\d/.test(piece) ? piece.replace(/[OoDIlSB]/g, (char) => DIGIT_LOOKALIKES[char] as string) : piece));
}

/** A line with only the quantity and the prices of the product named on the line above ("2 UN X 9,00 18,00"). */
const PRICE_TAIL = /^(?:\d+(?:[.,]\d{1,3})?\s*(?:x|un|und|unid|pc|kg|lt|l|cx)?\.?\s*(?:x|\*)?\s*)?(?:R[$S5]\s*)?[\d.,]+(?:\s+(?:R[$S5]\s*)?[\d.,]+)?$/i;
const hasWord = (line: string) => /[A-Za-zÀ-ÿ]{3,}/.test(line.replace(/\b(?:un|und|unid|kg|lt|pc|cx)\b/gi, ""));

/** Joins the products printed in two lines, the name above and the quantity and prices below. */
function joinTwoLineItems(lines: string[]): string[] {
  const joined: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] as string;
    const next = lines[index + 1];
    if (next !== undefined && lastMoney(line) === null && hasWord(line) && !NOT_AN_ITEM.test(line) && PRICE_TAIL.test(next) && !hasWord(next)) {
      joined.push(`${line} ${next}`);
      index += 1;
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

/** An item, and what its line says it should cost when the quantity times the unit price disagrees with the total read. */
type ReadItem = { item: DraftItem; alternativeCents: Cents | null };

/** One line of a note: "2 x CERVEJA 10,00 20,00", "001 PIZZA 1 UN 40,00 40,00", "1x Pizza R$ 40,00" or "PIZZA 40,00". */
function readItem(line: string): ReadItem | null {
  if (NOT_AN_ITEM.test(line)) return null;
  // The item number and the bar code (EAN) at the start are not part of the name. Long runs of zeros in the code are
  // often read as letters ("78900000NPPNA17"), so a long code is told by having mostly digits.
  const isCode = (token: string) => /^[0-9A-Z]{8,16}$/.test(token) && (token.match(/\d/g) ?? []).length >= 6;
  const tokens = line.split(" ");
  if (/^\d{1,3}$/.test(tokens[0] ?? "") && isCode(tokens[1] ?? "")) tokens.splice(0, 2);
  else if (isCode(tokens[0] ?? "")) tokens.splice(0, 1);
  let rest = tokens.join(" ");

  let totalCents = lastMoney(rest);
  let lostComma = false;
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
  if (totalCents <= 0) return null;

  const unit = rest.match(new RegExp(String.raw`(?:^|\s)(?:R[$S5]\s*)?(${MONEY})$`));
  const unitCents = unit ? toCents(unit[1] as string) : null;
  if (unit) rest = rest.slice(0, rest.length - unit[0].length).trim();
  rest = rest.replace(/\s*[xX*]\s*$/, "").trim();

  let quantity = "1";
  const trailing = rest.match(/\s(\d+(?:[.,]\d{1,3})?)\s*(?:x|UN|UND|UNID|PC|KG|LT|L|CX)?\.?$/i);
  const leading = rest.match(/^(\d{1,2})\s*[xX]?\s+(?=[A-Za-zÀ-ÿ])/);
  if (trailing && unitCents !== null) {
    quantity = (trailing[1] as string).replace(".", ",").replace(/(,\d*?)0+$/, "$1").replace(/,$/, "");
    rest = rest.slice(0, rest.length - trailing[0].length).trim();
  } else if (leading) {
    quantity = leading[1] as string;
    rest = rest.slice(leading[0].length).trim();
  }
  // A leading code of three or more digits is the product code, not a quantity.
  rest = rest.replace(/^\d{3,}\s+/, "").replace(/^[-–.\s]+|[-–.\s]+$/g, "");

  const letters = rest.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length < 3) return null;

  // The proof: the quantity times the unit price is the total of the line.
  let alternativeCents: Cents | null = null;
  const amount = parseQuantity(quantity);
  if (unitCents !== null && Number.isFinite(amount) && amount > 0) {
    const expected = Math.round(amount * unitCents);
    if (expected !== totalCents) {
      const impliedQuantity = totalCents / unitCents;
      if (!lostComma && Number.isInteger(impliedQuantity) && impliedQuantity >= 1 && impliedQuantity <= 99) {
        // The total and the unit price agree on another quantity: it was the quantity that was misread.
        quantity = String(impliedQuantity);
      } else if (lostComma) {
        return null;
      } else {
        alternativeCents = expected;
      }
    }
  } else if (lostComma) {
    return null;
  }
  return { item: { description: rest.replace(/\s+/g, " ").slice(0, 120), totalCents, quantity }, alternativeCents };
}

function labelledMoney(lines: string[], label: RegExp, take: "first" | "last"): Cents | null {
  const found: Cents[] = [];
  lines.forEach((line, index) => {
    if (!label.test(line)) return;
    const value = lastMoney(line) ?? (index + 1 < lines.length ? lastMoney(lines[index + 1] as string) : null);
    if (value !== null) found.push(value);
  });
  return found.length === 0 ? null : (take === "first" ? found[0] : found[found.length - 1]) ?? null;
}

const CARD_SLIP = /(cr[eé]dito|d[eé]bito)/i;
const CARD_SLIP_MARKS = /(autoriza[cç][aã]o|nsu|aprovad|via (?:do )?(?:cliente|estabelecimento)|comprovante de venda|transa[cç][aã]o aprovada)/i;

/** Reads the text of a note, a receipt or a card slip into a draft. Whatever it cannot read stays empty. */
export function readBillDocument(text: string): BillDraft {
  const lines = text
    .split(/\r?\n/)
    // Marks read from the edge of the paper ("—", "»", "|") come before the first letter or digit.
    .map((line) => fixDigits(line.replace(/\s+/g, " ").trim().replace(/^[^\p{L}\p{N}]+/u, "")))
    .filter((line) => line !== "");
  const read = joinTwoLineItems(productZone(lines)).flatMap((line) => {
    const found = readItem(line);
    return found ? [found] : [];
  });
  let items = read.map((found) => found.item);

  const serviceLine = lines.filter((line) => SERVICE.test(line) && lastMoney(line) !== null);
  const serviceChargeCents = serviceLine.length > 0 ? lastMoney(serviceLine[serviceLine.length - 1] as string) : null;
  const discountCents = labelledMoney(lines, /desconto/i, "last");
  const totalCents =
    labelledMoney(lines.filter((line) => !/sub\s*-?total/i.test(line)), /^(?:valor\s+)?total\b|total a pagar|valor a pagar|total geral|^valor\b|^venda\b/i, "last");

  const sum = (list: DraftItem[]) => list.reduce((total, item) => total + item.totalCents, 0) + (serviceChargeCents ?? 0) - (discountCents ?? 0);
  // The audit: when the items do not add up to the total, the one item whose own line proves another amount is fixed.
  if (totalCents !== null && items.length > 0 && sum(items) !== totalCents) {
    const fixes = read.flatMap((found, index) => {
      if (found.alternativeCents === null) return [];
      const fixed = items.map((item, position) => (position === index ? { ...item, totalCents: found.alternativeCents as Cents } : item));
      return sum(fixed) === totalCents ? [fixed] : [];
    });
    if (fixes.length === 1) items = fixes[0] as DraftItem[];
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
