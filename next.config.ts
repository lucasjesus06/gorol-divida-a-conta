import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    staleTimes: { dynamic: 30, static: 180 },
  },
  turbopack: {
    // The document reader runs ONNX Runtime in WebAssembly only: the default build would also pull the WebGPU one
    // (another 29 MB the app does not serve).
    resolveAlias: {
      "onnxruntime-web": "onnxruntime-web/wasm",
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
