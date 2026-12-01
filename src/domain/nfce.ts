import type { BillDraft } from "./bill-document";
import type { Cents } from "./money";

/**
 * The QR code printed on an NFC-e (the consumer note) points to the state's tax site (SEFAZ), which shows the note
 * as the store reported it: the items and the total, exactly. Reading the QR avoids reading the photo at all.
 */

/** The state of the note, from the first two digits of its access key (the IBGE code). */
const STATES: Record<string, string> = {
  "11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO", "21": "MA", "22": "PI", "23": "CE", "24": "RN",
  "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA", "31": "MG", "32": "ES", "33": "RJ", "35": "SP", "41": "PR", "42": "SC",
  "43": "RS", "50": "MS", "51": "MT", "52": "GO", "53": "DF",
};

export type NfceQr = {
  /** The address the QR points to, always on a government site. */
  url: string;
  /** The 44 digits that identify the note. */
  accessKey: string;
  state: string;
  /** A test note ("emitida em ambiente de homologação"): it does not exist on the real tax site. */
  test: boolean;
};

/**
 * What the QR of a consumer note says, or null when it is not one. Only addresses on government sites (".gov.br")
 * are accepted, so the server never fetches an address someone else chose.
 */
export function parseNfceQr(text: string): NfceQr | null {
  const raw = text.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || url.port !== "" || url.username !== "" || !url.hostname.toLowerCase().endsWith(".gov.br")) return null;

  // Version 2 and later: "p=KEY|version|environment|…"; version 1: "chNFe=KEY&…&tpAmb=environment".
  const p = url.searchParams.get("p");
  const [key, environment] = p ? [p.split("|")[0], p.split("|")[2]] : [url.searchParams.get("chNFe"), url.searchParams.get("tpAmb")];
  if (!key || !/^\d{44}$/.test(key)) return null;
  const state = STATES[key.slice(0, 2)];
  // Model 65 is the consumer note (NFC-e).
  if (!state || key.slice(20, 22) !== "65") return null;
  return { url: url.toString(), accessKey: key, state, test: environment === "2" };
}

export type NfceItem = { description: string; quantity: string; unit: string; unitCents: Cents; totalCents: Cents };
export type NfcePage = { place: string | null; date: string | null; items: NfceItem[]; discountCents: Cents | null; totalCents: Cents };

const decode = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();

/** "13,9", "1.250,90" or "41.99" to cents. */
function cents(text: string): Cents | null {
  const clean = text.trim();
  if (!/^\d[\d.,]*$/.test(clean)) return null;
  const value = /,\d{1,2}$/.test(clean) ? Number(clean.replace(/\./g, "").replace(",", ".")) : Number(clean.replace(/,/g, ""));
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

/** The text of the first element with this class inside `html`, or null. */
function byClass(html: string, className: string): string | null {
  const match = html.match(new RegExp(String.raw`class="(?:[^"]* )?${className}(?: [^"]*)?"[^>]*>([\s\S]*?)</(?:span|div|td|p)>`, "i"));
  return match ? decode(match[1] as string) : null;
}

/** The value next to a label of the summary ("Valor a pagar R$:"). */
function summaryValue(html: string, label: RegExp): Cents | null {
  const match = html.match(new RegExp(String.raw`<label[^>]*>\s*${label.source}\s*</label>\s*<span[^>]*>([^<]*)</span>`, "i"));
  return match ? cents(decode(match[1] as string)) : null;
}

/**
 * Reads the note from the page of the tax site, in the layout most states share (the national NFC-e page: a table
 * "tabResult" with the items and a summary "totalNota"). Returns null for any other page (a captcha, an error, a
 * layout not known yet), and the note is then read from the photo.
 */
export function parseNfcePage(html: string): NfcePage | null {
  const table = html.match(/id="tabResult"[^>]*>([\s\S]*?)<\/table>/i)?.[1];
  if (!table) return null;
  const items: NfceItem[] = [];
  for (const row of table.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const description = byClass(row, "txtTit");
    const quantity = byClass(row, "Rqtd")?.replace(/^Qtde\.?:\s*/i, "");
    const unit = byClass(row, "RUN")?.replace(/^UN:\s*/i, "") ?? "";
    const unitCents = cents(byClass(row, "RvlUnit")?.replace(/^Vl\.\s*Unit\.?:\s*/i, "") ?? "");
    const totalCents = cents(byClass(row, "valor") ?? "");
    if (!description || !quantity || unitCents === null || totalCents === null) return null;
    items.push({ description, quantity: quantity.replace(".", ","), unit, unitCents, totalCents });
  }
  const totalCents = summaryValue(html, /Valor a pagar R\$:/) ?? summaryValue(html, /Valor total R\$:/);
  if (items.length === 0 || totalCents === null) return null;
  const date = html.match(/Emiss[ãa]o:\s*(?:<\/strong>)?\s*(\d{2})\/(\d{2})\/(\d{4})/i);
  return {
    place: byClass(html, "txtTopo"),
    date: date ? `${date[3]}-${date[2]}-${date[1]}` : null,
    items,
    discountCents: summaryValue(html, /Descontos? R\$:/),
    totalCents,
  };
}

/** Whether the tax site asked for a captcha instead of showing the note. */
export function asksForCaptcha(html: string): boolean {
  return /g-recaptcha|recaptcha|hcaptcha|captcha/i.test(html) && !/id="tabResult"/i.test(html);
}

/** The note from the tax site as the draft of an expense: exact, so nothing to warn about. */
export function draftFromNfce(page: NfcePage): BillDraft {
  return {
    kind: "invoice",
    description: page.place,
    date: page.date,
    items: page.items.map((item) => ({ description: item.description, totalCents: item.totalCents, quantity: item.quantity })),
    serviceChargeCents: null,
    discountCents: page.discountCents,
    totalCents: page.totalCents,
    warnings: [],
  };
}
