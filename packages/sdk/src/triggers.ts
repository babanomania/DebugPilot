import type { ErrorTrigger, ExceptionTrigger, HttpTrigger, NetworkEntry } from "@debugpilot/shared";
import type { ErrorTriggersConfig } from "./types.js";

/**
 * Lightweight signature used only for the consent-prompt debounce (PLAN.md §3.4) — not
 * the dedup signature from CLAUDE.md §6 (that's a backend/agent concern in Phase 4).
 */
export function triggerSignature(trigger: ErrorTrigger): string {
  switch (trigger.kind) {
    case "http":
      return `http:${trigger.normalizedEndpoint}:${trigger.status}`;
    case "exception":
      return `exception:${trigger.errorName}:${trigger.message}`;
    case "boundary":
      return `boundary:${trigger.errorName}:${trigger.message}`;
    case "manual":
      return `manual:${trigger.note ?? ""}`;
  }
}

/**
 * A pure network entry -> trigger match, kept separate from the fetch/XHR patch so it's
 * unit-testable without a DOM. `status: 0` is used as the sentinel for network failures
 * that never got an HTTP response at all (abort/timeout/DNS/CORS) — the shared
 * HttpTriggerSchema requires a numeric status, and 0 mirrors the fetch spec's own
 * convention for "no real response", avoiding a schema change for this edge case.
 */
export function matchNetworkTrigger(
  entry: NetworkEntry,
  config: Required<ErrorTriggersConfig>
): HttpTrigger | null {
  if (entry.status !== null && config.httpStatuses.includes(entry.status)) {
    return {
      kind: "http",
      timestamp: entry.timestamp,
      networkEntryId: entry.id,
      status: entry.status,
      normalizedEndpoint: entry.normalizedUrl
    };
  }

  if (entry.status === null && entry.failed && config.networkFailures) {
    return {
      kind: "http",
      timestamp: entry.timestamp,
      networkEntryId: entry.id,
      status: 0,
      normalizedEndpoint: entry.normalizedUrl
    };
  }

  return null;
}

export interface GlobalErrorListenersOptions {
  onException: (trigger: ExceptionTrigger, message: string) => void;
}

/**
 * window.onerror + unhandledrejection. Serves the dual purpose from PLAN.md Phase
 * 1.5 (log as a console error entry) and 1.7 (fire the exception trigger) — the
 * caller's onException callback is expected to do both.
 */
export function installGlobalErrorListeners(options: GlobalErrorListenersOptions): () => void {
  const errorHandler = (event: ErrorEvent) => {
    const error = event.error instanceof Error ? event.error : undefined;
    const message = error?.message ?? event.message;
    options.onException(
      {
        kind: "exception",
        timestamp: Date.now(),
        errorName: error?.name ?? "Error",
        message,
        stack: error?.stack
      },
      message
    );
  };

  const rejectionHandler = (event: PromiseRejectionEvent) => {
    const reason: unknown = event.reason;
    const error = reason instanceof Error ? reason : undefined;
    const message = error?.message ?? String(reason);
    options.onException(
      {
        kind: "exception",
        timestamp: Date.now(),
        errorName: error?.name ?? "UnhandledRejection",
        message,
        stack: error?.stack
      },
      message
    );
  };

  window.addEventListener("error", errorHandler);
  window.addEventListener("unhandledrejection", rejectionHandler);

  return () => {
    window.removeEventListener("error", errorHandler);
    window.removeEventListener("unhandledrejection", rejectionHandler);
  };
}
