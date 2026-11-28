import { isPendingDocumentFresh } from "@/domain/shared-document";

// These names are also written in public/sw.js, which receives what the phone shares.
const CACHE = "gorole-compartilhado";
const KEY = "/compartilhar/arquivo";
const NAME_HEADER = "X-Name";
const SAVED_AT_HEADER = "X-Saved-At";

/** Keeps a document on the device, for the next screen to pick up. It is thrown away after a few minutes. */
export async function savePendingDocument(file: File): Promise<void> {
  const cache = await caches.open(CACHE);
  await cache.put(KEY, new Response(file, { headers: { "Content-Type": file.type, [NAME_HEADER]: encodeURIComponent(file.name), [SAVED_AT_HEADER]: String(Date.now()) } }));
}

async function read(): Promise<{ file: File; cache: Cache } | null> {
  if (typeof caches === "undefined") return null;
  const cache = await caches.open(CACHE);
  const response = await cache.match(KEY);
  if (!response) return null;
  if (!isPendingDocumentFresh(Number(response.headers.get(SAVED_AT_HEADER)), Date.now())) {
    await cache.delete(KEY);
    return null;
  }
  const blob = await response.blob();
  const name = decodeURIComponent(response.headers.get(NAME_HEADER) ?? "documento");
  return { file: new File([blob], name, { type: response.headers.get("Content-Type") ?? blob.type }), cache };
}

/** The waiting document, if any and still fresh, and removes it: a document is used once. */
export async function takePendingDocument(): Promise<File | null> {
  const found = await read();
  if (!found) return null;
  await found.cache.delete(KEY);
  return found.file;
}

/** Whether a fresh document is waiting, without taking it. */
export async function hasPendingDocument(): Promise<boolean> {
  return (await read()) !== null;
}

