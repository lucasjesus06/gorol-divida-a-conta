import { DomainError } from "./domain-error";
import { detectMime, validateStoredFile, validateUploadRequest } from "./file-rules";

/** A document received to be read waits this long on the device; then it is thrown away. */
export const PENDING_DOCUMENT_MINUTES = 10;

export function isPendingDocumentFresh(savedAtMs: number, nowMs: number): boolean {
  const age = nowMs - savedAtMs;
  return Number.isFinite(savedAtMs) && age >= 0 && age <= PENDING_DOCUMENT_MINUTES * 60 * 1000;
}

/**
 * Checks a document before it is read: the type and size it declares, and then what it really is,
 * judged by its first bytes. Only a photo, a print or a PDF within the size limit gets through.
 */
export function validateDocument(file: { name: string; type: string; size: number }, head: Uint8Array): void {
  validateUploadRequest({ kind: "bill_document", mimeType: file.type, sizeBytes: file.size, name: file.name });
  if (detectMime(head) === null) {
    throw new DomainError("file_type_not_allowed", "O arquivo não é uma imagem nem um PDF.");
  }
  validateStoredFile("bill_document", head, file.size);
}
