"use client";

import type { PaddleOcrService } from "ppu-paddle-ocr/web";
import type { OcrReadingMeasure, OcrSource } from "@/domain/ocr-reading";
import { joinRows } from "./lines";
import { looksDigital, prepareForReading, toGray, toRgba, type Gray } from "./preprocess";

/** A PDF longer than this is not read: receipts and notes have a page or two. */
export const MAX_PDF_PAGES = 5;

export type OcrProgress = (percent: number) => void;

/** The text read from a document, and how the reading went (kept to improve the reader; see ocr-reading.ts). */
export type DocumentReading = { text: string; measure: OcrReadingMeasure };

type Read = { text: string; source: OcrSource; width: number | null; height: number | null };

/** The models and the ONNX Runtime files, served by the app (see vendor/ocr and scripts/copy-ocr-assets.mjs). */
const PADDLE = "/ocr/paddle";

let reader: Promise<PaddleOcrService> | null = null;

/**
 * The PaddleOCR reader, loaded once per visit: the text detector PP-OCRv4 and the recognizer PP-OCRv5 for Latin
 * languages (accents and spaces), run by ONNX Runtime in WebAssembly. A failed load is tried again next time.
 */
function paddle(): Promise<PaddleOcrService> {
  reader ??= (async () => {
    const [{ PaddleOcrService }, ort] = await Promise.all([import("ppu-paddle-ocr/web"), import("onnxruntime-web")]);
    ort.env.wasm.wasmPaths = "/ocr/ort/";
    const service = new PaddleOcrService({
      model: {
        detection: `${PADDLE}/ch_PP-OCRv4_det_infer.onnx`,
        recognition: `${PADDLE}/latin_PP-OCRv5_mobile_rec_infer.onnx`,
        charactersDictionary: `${PADDLE}/ppocrv5_latin_dict.txt`,
      },
      session: { executionProviders: ["wasm"] },
    });
    await service.initialize();
    return service;
  })().catch((error: unknown) => {
    reader = null;
    throw error;
  });
  return reader;
}

/**
 * Reads the text of a picture. The reader finds each line of text and where it is; the rows are rebuilt from those
 * places (see lines.ts), so a price far on the right goes back next to its product.
 */
async function readImage(canvas: HTMLCanvasElement, onProgress?: OcrProgress): Promise<string> {
  const service = await paddle();
  onProgress?.(50);
  const result = await service.recognize(canvas);
  const boxes = result.lines.flat();
  onProgress?.(100);
  return joinRows(
    boxes.map(({ text, box }) => ({
      text,
      bbox: { x0: box.x, y0: box.y, x1: box.x + box.width, y1: box.y + box.height },
      baseline: { x0: box.x, y0: box.y + box.height, x1: box.x + box.width, y1: box.y + box.height },
    })),
  );
}

/** A photo larger than this (on its longest side) is shrunk first: more pixels only make the cleaning slower. */
const MAX_INPUT_SIDE = 2400;

function grayOf(canvas: HTMLCanvasElement): Gray {
  const context = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  return toGray(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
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

function canvasOf(image: Gray): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  (canvas.getContext("2d") as CanvasRenderingContext2D).putImageData(new ImageData(toRgba(image), image.width, image.height), 0, 0);
  return canvas;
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
