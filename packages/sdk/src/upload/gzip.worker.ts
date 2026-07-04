import { gzipSync } from "fflate";

/**
 * Standalone Web Worker entry (separate tsup build target — see tsup.config.ts).
 * CLAUDE.md §3: "Never compress on main thread." Receives the replay events array,
 * returns a gzipped Uint8Array (transferred, not copied).
 */
self.onmessage = (event: MessageEvent<unknown[]>) => {
  const json = JSON.stringify(event.data);
  const bytes = new TextEncoder().encode(json);
  const compressed = gzipSync(bytes);
  (self as unknown as Worker).postMessage(compressed, [compressed.buffer]);
};
