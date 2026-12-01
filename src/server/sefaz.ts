import "server-only";
import { asksForCaptcha, parseNfcePage, parseNfceQr, type NfcePage } from "@/domain/nfce";

/** Why the note could not be taken from the tax site; the photo is read instead. */
export type SefazUnavailable = "test_note" | "captcha" | "unknown_page" | "failed";
export type SefazResult = { state: string } & ({ found: true; page: NfcePage } | { found: false; reason: SefazUnavailable });

const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;
const MAX_BYTES = 2 * 1024 * 1024;
const BROWSER = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

const onGovernmentSite = (address: string) => {
  const url = new URL(address);
  return /^https?:$/.test(url.protocol) && url.port === "" && url.hostname.toLowerCase().endsWith(".gov.br");
};

/** The page, following redirects only while they stay on government sites. */
async function fetchPage(address: string): Promise<string> {
  let current = address;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(current, { redirect: "manual", headers: { "user-agent": BROWSER, accept: "text/html" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      current = new URL(location, current).toString();
      if (!onGovernmentSite(current)) throw new Error("redirect_outside_government");
      continue;
    }
    if (!response.ok) throw new Error(`status_${response.status}`);
    const body = new Uint8Array(await response.arrayBuffer());
    if (body.length > MAX_BYTES) throw new Error("too_big");
    // Some states still answer in Latin-1.
    const charset = response.headers.get("content-type")?.match(/charset=([\w-]+)/i)?.[1] ?? (/charset=["']?iso-8859-1/i.test(new TextDecoder("latin1").decode(body.slice(0, 2048))) ? "latin1" : "utf-8");
    return new TextDecoder(/8859-1|latin1/i.test(charset) ? "latin1" : "utf-8").decode(body);
  }
  throw new Error("too_many_redirects");
}

/**
 * The note behind the QR code of an NFC-e, taken from the state's tax site. Only the address read from the QR comes
 * from the device (never the photo); nothing is stored. Returns null when the text is not the QR of a consumer note.
 */
export async function fetchNoteFromQr(qrText: string): Promise<SefazResult | null> {
  const qr = parseNfceQr(qrText);
  if (!qr) return null;
  if (qr.test) return { state: qr.state, found: false, reason: "test_note" };
  // Many QR codes still point to plain http: the secure address is tried first, and the printed one if it fails.
  const addresses = qr.url.startsWith("http://") ? [qr.url.replace(/^http:/, "https:"), qr.url] : [qr.url];
  let html: string | null = null;
  for (const address of addresses) {
    try {
      html = await fetchPage(address);
      break;
    } catch {
      // The next address, if any.
    }
  }
  if (html === null) return { state: qr.state, found: false, reason: "failed" };
  const page = parseNfcePage(html);
  if (page) return { state: qr.state, found: true, page };
  return { state: qr.state, found: false, reason: asksForCaptcha(html) ? "captcha" : "unknown_page" };
}
