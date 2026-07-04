import { db, traceEvents } from "../db.js";

/**
 * Every pipeline node emits a TraceEvent row (CLAUDE.md §7) so the studio
 * issue page can show the run. Failures are recorded, not swallowed — the
 * node's own fallback behavior (e.g. Triager's "unclassified") still runs;
 * this only tracks what happened for observability.
 */
export async function traceNode<T>(
  reportId: string,
  node: string,
  fn: () => Promise<T>
): Promise<T> {
  const startedAt = Date.now();
  try {
    const output = await fn();
    await db.insert(traceEvents).values({
      reportId,
      node,
      status: "ok",
      durationMs: Date.now() - startedAt,
      output: output as object
    });
    return output;
  } catch (error) {
    await db.insert(traceEvents).values({
      reportId,
      node,
      status: "error",
      durationMs: Date.now() - startedAt,
      output: { error: error instanceof Error ? error.message : String(error) }
    });
    throw error;
  }
}
