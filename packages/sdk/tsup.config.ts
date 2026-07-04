import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", "upload/gzip.worker": "src/upload/gzip.worker.ts" },
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  external: ["react", "react-dom", "rrweb"]
});
