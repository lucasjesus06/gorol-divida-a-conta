// Copies what the browser needs to read documents (the PaddleOCR models and ONNX Runtime, the PDF reader and the QR
// code reader) into public/ocr, so nothing is fetched from another site. Runs after npm install.
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const modules = "node_modules";
const target = join("public", "ocr");

// Without the packages (a partial install) there is nothing to copy.
if (!existsSync(join(modules, "onnxruntime-web"))) {
  process.exit(0);
}

mkdirSync(target, { recursive: true });
cpSync(join(modules, "pdfjs-dist", "build", "pdf.worker.min.mjs"), join(target, "pdf.worker.min.mjs"));
cpSync(join(modules, "zxing-wasm", "dist", "reader", "zxing_reader.wasm"), join(target, "zxing_reader.wasm"));

// PaddleOCR: the models kept in the repository, and the WebAssembly build of ONNX Runtime that runs them (the plain
// one; the reader asks for WebAssembly only).
mkdirSync(join(target, "paddle"), { recursive: true });
for (const file of readdirSync(join("vendor", "ocr"))) {
  if (/\.(onnx|txt)$/.test(file)) {
    cpSync(join("vendor", "ocr", file), join(target, "paddle", file));
  }
}
mkdirSync(join(target, "ort"), { recursive: true });
for (const file of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  cpSync(join(modules, "onnxruntime-web", "dist", file), join(target, "ort", file));
}
