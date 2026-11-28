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

type Entry = { item: CatalogItem; key: string };

/** Every spelling of every item, longest first, so that "pao de queijo" wins over "pao". The first item to claim a spelling keeps it. */
const entries: Entry[] = (() => {
  const seen = new Set<string>();
  const found: Entry[] = [];
  for (const item of catalog) {
    for (const spelling of [item.name, ...(item.aliases ?? [])]) {
      const key = normalizeSearch(spelling);
      if (key !== "" && !seen.has(key)) {
        seen.add(key);
        found.push({ item, key });
      }
    }
  }
  return found.sort((a, b) => b.key.length - a.key.length);
})();

const byKey = new Map(entries.map((entry) => [entry.key, entry.item]));

/** The catalog item a text is exactly about, if any. */
export function findItem(text: string): CatalogItem | null {
  return byKey.get(normalizeSearch(text)) ?? null;
}

/**
 * The icon for a description: the item it names, or the longest catalog spelling that appears in it as whole words
 * ("Pizza de Calabresa Grande" is a pizza). Null when nothing is recognised: no icon is better than a wrong one.
 */
export function iconFor(description: string): string | null {
  const text = normalizeSearch(description);
  if (text === "") return null;
  const exact = byKey.get(text);
  if (exact) return exact.icon;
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

/**
 * The standard way to write what a person typed: the catalog name when it is a known item, otherwise each word in
 * capitals with "de", "com" and the like in lowercase, acronyms in capitals and hyphenated words with each part capitalised.
 */
export function formatItemName(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean === "") return "";
  const known = findItem(clean);
  if (known) return known.name;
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

export type Suggestion = { name: string; icon: string | null; source: "catalogo" | "historico" };

/**
 * What to offer while a person types: names they used before first (they are what this person writes), then the catalog,
 * ordered by how well they match: starts with the text, then a word starts with it. Nothing for fewer than two characters.
 */
export function suggestItems(query: string, history: string[] = [], limit = 6): Suggestion[] {
  const text = normalizeSearch(query);
  if (text.length < 2) return [];

  const rank = (name: string, aliases: string[] = []): number | null => {
    const spellings = [name, ...aliases].map(normalizeSearch);
    if (spellings.some((spelling) => spelling === text)) return 0;
    if (spellings.some((spelling) => spelling.startsWith(text))) return 1;
    if (spellings.some((spelling) => spelling.split(" ").some((word) => word.startsWith(text)))) return 2;
    return null;
  };

  const found: { suggestion: Suggestion; rank: number; order: number }[] = [];
  const seen = new Set<string>();
  const add = (suggestion: Suggestion, score: number | null, order: number) => {
    const key = normalizeSearch(suggestion.name);
    if (score === null || seen.has(key)) return;
    seen.add(key);
    found.push({ suggestion, rank: score, order });
  };

  history.forEach((name, index) => add({ name: formatItemName(name), icon: iconFor(name), source: "historico" }, rank(name), index));
  catalog.forEach((item, index) => add({ name: item.name, icon: item.icon, source: "catalogo" }, rank(item.name, item.aliases), history.length + index));

  return found
    .sort((a, b) => a.rank - b.rank || (a.suggestion.source === b.suggestion.source ? 0 : a.suggestion.source === "historico" ? -1 : 1) || a.order - b.order)
    .slice(0, limit)
    .map((entry) => entry.suggestion);
}
