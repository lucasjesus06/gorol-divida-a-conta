"use client";

/** A QR code smaller than this, in pixels, is looked for again in a bigger copy of the picture. */
const SMALL_PICTURE = 1200;

/**
 * The text of the QR code in a photo or a print, read here on the device (the reader is served by the app), or null
 * when there is none that can be read.
 */
export async function readQrCode(file: File): Promise<string | null> {
  const { prepareZXingModule, readBarcodes } = await import("zxing-wasm/reader");
  prepareZXingModule({ overrides: { locateFile: (path: string) => (path.endsWith(".wasm") ? "/ocr/zxing_reader.wasm" : path) }, fireImmediately: true });
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const attempt = async (scale: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const found = await readBarcodes(context.getImageData(0, 0, canvas.width, canvas.height), { formats: ["QRCode"], tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: 1 });
      return found.find((barcode) => barcode.isValid)?.text ?? null;
    };
    return (await attempt(1)) ?? (Math.max(bitmap.width, bitmap.height) < SMALL_PICTURE ? await attempt(2) : null);
  } finally {
    bitmap.close();
  }
}
