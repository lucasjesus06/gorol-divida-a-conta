"use client";

import type { ImageLike } from "tesseract.js";
import { joinRows } from "./lines";

/** A PDF longer than this is not read: receipts and notes have a page or two. */
export const MAX_PDF_PAGES = 5;

export type OcrProgress = (percent: number) => void;

/**
 * The reader is set for notes and receipts: only the neural network (no older engine), the page read as one block line
 * by line, no dictionary "fixing" abbreviations like REFRIG PET, and the spaces between columns kept. The rows are
 * rebuilt from where each line was found, so a price split from its product goes back next to it.
 */
async function readImage(image: ImageLike, onProgress?: OcrProgress): Promise<string> {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const worker = await createWorker(
    "por",
    OEM.LSTM_ONLY,
    {
      workerPath: "/ocr/worker.min.js",
      corePath: "/ocr/core",
      langPath: "/ocr/lang",
      gzip: true,
      logger: (message) => {
        if (message.status === "recognizing text") {
          onProgress?.(Math.round(message.progress * 100));
        }
      },
    },
    { load_system_dawg: "0", load_freq_dawg: "0" },
  );
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" });
    const { data } = await worker.recognize(image, {}, { text: true, blocks: true });
    const lines = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines));
    return lines.length > 0 ? joinRows(lines) : data.text;
  } finally {
    await worker.terminate();
  }
}

/** The text layer of a PDF, line by line. A scanned PDF has none, and the person is asked for a photo instead. */
async function readPdf(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document = await task.promise;
  try {
    const pages = Math.min(document.numPages, MAX_PDF_PAGES);
    let text = "";
    for (let number = 1; number <= pages; number += 1) {
      const content = await (await document.getPage(number)).getTextContent();
      for (const item of content.items) {
        if ("str" in item) {
          text += item.str + (item.hasEOL ? "\n" : " ");
        }
      }
      text += "\n";
    }
    if (text.replace(/\s/g, "").length < 20) {
      throw new Error("scanned_pdf");
    }
    return text;
  } finally {
    await task.destroy();
  }
}

/** Reads the text of a photo, a print or a PDF, here on the device: the file is not sent anywhere to be read. */
export async function readDocumentText(file: File, onProgress?: OcrProgress): Promise<string> {
  return file.type === "application/pdf" ? readPdf(file) : readImage(file, onProgress);
}
