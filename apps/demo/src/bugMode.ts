import type { BugMode } from "./types";

export function getBugMode(): BugMode {
  const value = new URLSearchParams(window.location.search).get("bug");
  if (value === "500" || value === "timeout" || value === "crash") {
    return value;
  }
  return null;
}
