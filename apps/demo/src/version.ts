const DEFAULT_APP_VERSION = "1.0.0";

/** `?v=1.1.0` simulates a fixed deployment for the verification loop (PLAN.md §6.5). */
export function getAppVersion(): string {
  return new URLSearchParams(window.location.search).get("v") ?? DEFAULT_APP_VERSION;
}
