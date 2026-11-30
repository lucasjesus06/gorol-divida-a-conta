"use client";

import type { ImageLike } from "tesseract.js";
import { joinRows } from "./lines";
import type { OcrReadingMeasure, OcrSource } from "@/domain/ocr-reading";
import { looksDigital, prepareForReading, toGray, toRgba, type Gray } from "./preprocess";

/** A PDF longer than this is not read: receipts and notes have a page or two. */
export const MAX_PDF_PAGES = 5;

export type OcrProgress = (percent: number) => void;

/** The text read from a document, and how the reading went (kept to improve the reader; see ocr-reading.ts). */
export type DocumentReading = { text: string; measure: OcrReadingMeasure };

type Read = { text: string; source: OcrSource; width: number | null; height: number | null };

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

/** A photo larger than this (on its longest side) is shrunk first: more pixels only make the cleaning slower. */
const MAX_INPUT_SIDE = 2400;

function grayOf(canvas: HTMLCanvasElement): Gray {
  const context = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  return toGray(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
}

function canvasOf(image: Gray): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  (canvas.getContext("2d") as CanvasRenderingContext2D).putImageData(new ImageData(toRgba(image), image.width, image.height), 0, 0);
  return canvas;
}

/** Draws a photo or a print, turned the way the camera says and within MAX_INPUT_SIDE. */
async function drawImage(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, MAX_INPUT_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    (canvas.getContext("2d") as CanvasRenderingContext2D).drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

/** Cleans the picture (see preprocess.ts) and reads it. */
async function readPicture(canvas: HTMLCanvasElement, onProgress?: OcrProgress): Promise<Read> {
  const gray = grayOf(canvas);
  const text = await readImage(canvasOf(prepareForReading(gray)), onProgress);
  return { text, source: looksDigital(gray) ? "print" : "photo", width: canvas.width, height: canvas.height };
}

/** A scanned PDF is drawn at about 300 dpi (a PDF point is 1/72 of an inch), within MAX_INPUT_SIDE. */
const SCAN_DPI = 300;

/**
 * The text of a PDF. A digital PDF (made by the store's system) already has its text, which is taken as it is, line by
 * line, without reading the image. A scanned PDF has none: its pages are drawn and read like a picture.
 */
async function readPdf(file: File, onProgress?: OcrProgress): Promise<Read> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await task.promise;
  try {
    const pages = Math.min(pdf.numPages, MAX_PDF_PAGES);
    let text = "";
    for (let number = 1; number <= pages; number += 1) {
      const content = await (await pdf.getPage(number)).getTextContent();
      for (const item of content.items) {
        if ("str" in item) {
          text += item.str + (item.hasEOL ? "\n" : " ");
        }
      }
      text += "\n";
    }
    if (text.replace(/\s/g, "").length >= 20) {
      return { text, source: "pdf_text", width: null, height: null };
    }

    let scanned = "";
    let [width, height] = [0, 0];
    for (let number = 1; number <= pages; number += 1) {
      const page = await pdf.getPage(number);
      const natural = page.getViewport({ scale: 1 });
      const scale = Math.min(SCAN_DPI / 72, MAX_INPUT_SIDE / Math.max(natural.width, natural.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      scanned += (await readPicture(canvas, (percent) => onProgress?.(Math.round(((number - 1) * 100 + percent) / pages)))).text + "\n";
      [width, height] = [Math.max(width, canvas.width), Math.max(height, canvas.height)];
    }
    return { text: scanned, source: "pdf_scan", width, height };
  } finally {
    await task.destroy();
  }
}

/**
 * Reads the text of a photo, a print or a PDF, here on the device: the file is not sent anywhere to be read.
 * A picture is cleaned before it is read (see preprocess.ts). Besides the text, says how the reading went.
 */
export async function readDocument(file: File, onProgress?: OcrProgress): Promise<DocumentReading> {
  const started = performance.now();
  const read = file.type === "application/pdf" ? await readPdf(file, onProgress) : await readPicture(await drawImage(file), onProgress);
  return {
    text: read.text,
    measure: { source: read.source, width: read.width, height: read.height, sizeBytes: file.size, durationMs: Math.round(performance.now() - started), textLength: read.text.length },
  };
}
