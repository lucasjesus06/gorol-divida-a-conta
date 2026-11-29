import { catalog, type CatalogItem } from "./item-catalog-data";

export { categoryLabels, type CatalogItem, type ItemCategory } from "./item-catalog-data";

/** Lowercase, without accents and with single spaces: what two spellings of the same thing have in common. */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[-_/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** `spelling` is how the catalog writes it: the name, or the first alias with that key (the accented one). */
type Entry = { item: CatalogItem; key: string; spelling: string };

/** Every spelling of every item, longest first, so that "pao de queijo" wins over "pao". The first item to claim a spelling keeps it. */
const entries: Entry[] = (() => {
  const seen = new Set<string>();
  const found: Entry[] = [];
  for (const item of catalog) {
    for (const spelling of [item.name, ...(item.aliases ?? [])]) {
      const key = normalizeSearch(spelling);
      if (key !== "" && !seen.has(key)) {
        seen.add(key);
        found.push({ item, key, spelling });
      }
    }
  }
  return found.sort((a, b) => b.key.length - a.key.length);
})();

const byKey = new Map(entries.map((entry) => [entry.key, entry]));

/** The catalog item a text is exactly about, if any. */
export function findItem(text: string): CatalogItem | null {
  return byKey.get(normalizeSearch(text))?.item ?? null;
}

/**
 * The icon for a description: the item it names, or the longest catalog spelling that appears in it as whole words
 * ("Pizza de Calabresa Grande" is a pizza). Null when nothing is recognised: no icon is better than a wrong one.
 */
export function iconFor(description: string): string | null {
  const text = normalizeSearch(description);
  if (text === "") return null;
  const exact = byKey.get(text);
  if (exact) return exact.item.icon;
  const padded = ` ${text} `;
  for (const entry of entries) {
    // Short spellings ("tv", "gol", "99") match only the whole text, so they do not light up inside other names.
    if (entry.key.length >= 4 && padded.includes(` ${entry.key} `)) return entry.item.icon;
  }
  return null;
}

const SMALL_WORDS = new Set(["de", "da", "do", "das", "dos", "e", "com", "sem", "para", "pra", "a", "o", "as", "os", "no", "na", "nos", "nas", "em", "por", "ao"]);
const ACRONYMS = new Set(["pvc", "led", "usb", "glp", "gnv", "tv", "dj", "pf", "cd", "dvd", "uv", "wifi", "wi-fi", "pix", "iptu", "ipva", "mdf", "cp", "gps", "ac", "app", "sp", "rj", "mg"]);

function capitalize(word: string): string {
  return word.charAt(0).toLocaleUpperCase("pt-BR") + word.slice(1).toLocaleLowerCase("pt-BR");
}

/** Each word in capitals, with "de", "com" and the like in lowercase, acronyms in capitals and hyphenated words with each part capitalised. */
function writeStandard(clean: string): string {
  return clean
    .split(" ")
    .map((word, index) => {
      const lower = word.toLocaleLowerCase("pt-BR");
      if (ACRONYMS.has(lower)) return word.toLocaleUpperCase("pt-BR");
      if (index > 0 && SMALL_WORDS.has(lower)) return lower;
      if (/\d/.test(word) || /^[A-Z0-9]{2,4}(-[A-Z0-9]{1,4})*$/.test(word)) return word;
      return word.split("-").map((part) => (SMALL_WORDS.has(part.toLocaleLowerCase("pt-BR")) && part !== word ? part.toLocaleLowerCase("pt-BR") : capitalize(part))).join("-");
    })
    .join(" ");
}

/**
 * The standard way to write what a person typed. Only another way of writing the same word is replaced, by how the
 * catalog writes it ("pao de queijo" is "Pão de Queijo", "remedio" is "Remédio"). A different thing that only shares
 * the icon keeps its own name: "bala" is "Bala", never "Açúcar".
 */
export function formatItemName(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean === "") return "";
  const known = byKey.get(normalizeSearch(clean));
  if (!known) return writeStandard(clean);
  return known.spelling === known.item.name ? known.item.name : writeStandard(known.spelling);
}

export type Suggestion = { name: string; icon: string | null; source: "catalogo" | "historico" };

/**
 * What to offer while a person types: names they used before first (they are what this person writes), then the catalog,
 * ordered by how well they match: starts with the text, then a word starts with it. Nothing for fewer than two characters.
 */
export function suggestItems(query: string, history: string[] = [], limit = 6): Suggestion[] {
  const text = normalizeSearch(query);
  if (text.length < 2) return [];

  const rankOne = (spelling: string): number | null => {
    const key = normalizeSearch(spelling);
    if (key === text) return 0;
    if (key.startsWith(text)) return 1;
    if (key.split(" ").some((word) => word.startsWith(text))) return 2;
    return null;
  };
  /** A catalog item is offered by the spelling that matched best, so typing "bal" offers "Bala", not "Açúcar". */
  const bestSpelling = (item: CatalogItem): { name: string; score: number } | null => {
    let best: { name: string; score: number } | null = null;
    for (const spelling of [item.name, ...(item.aliases ?? [])]) {
      const score = rankOne(spelling);
      if (score !== null && (best === null || score < best.score)) best = { name: formatItemName(spelling), score };
    }
    return best;
  };

  const found: { suggestion: Suggestion; rank: number; order: number }[] = [];
  const seen = new Set<string>();
  const add = (suggestion: Suggestion, score: number | null, order: number) => {
    const key = normalizeSearch(suggestion.name);
    if (score === null || seen.has(key)) return;
    seen.add(key);
    found.push({ suggestion, rank: score, order });
  };

  history.forEach((name, index) => add({ name: formatItemName(name), icon: iconFor(name), source: "historico" }, rankOne(name), index));
  catalog.forEach((item, index) => {
    const best = bestSpelling(item);
    if (best) add({ name: best.name, icon: item.icon, source: "catalogo" }, best.score, history.length + index);
  });

  return found
    .sort((a, b) => a.rank - b.rank || (a.suggestion.source === b.suggestion.source ? 0 : a.suggestion.source === "historico" ? -1 : 1) || a.order - b.order)
    .slice(0, limit)
    .map((entry) => entry.suggestion);
}
