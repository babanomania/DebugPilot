import { scanAndMaskFreeText } from "./freeText.js";
import { maskToken } from "./maskToken.js";
import { getActiveDetectors } from "./patterns/index.js";
import { matchesAttributeHeuristic, shouldMaskField } from "./fieldRules.js";
import type { MaskDecisionContext } from "./fieldRules.js";
import type { ResolvedMaskingConfig } from "./types.js";

/** Masks a single known field value (e.g. an input's value) wholesale if it should be masked. */
export function maskFieldValue(
  value: string,
  ctx: Omit<MaskDecisionContext, "value">,
  config: ResolvedMaskingConfig
): string {
  return shouldMaskField({ ...ctx, value }, config) ? maskToken(value.length) : value;
}

/**
 * Masks arbitrary free text (network bodies, breadcrumb data, console args) before it
 * enters the buffer. `off` passes text through untouched; `strict` masks the whole blob;
 * `smart` (default) scans for embedded value-shape matches only.
 */
export function maskFreeText(text: string, config: ResolvedMaskingConfig): string {
  if (config.mode === "off") return text;
  if (config.mode === "strict") return maskToken(text.length);
  return scanAndMaskFreeText(text, getActiveDetectors(config.patterns));
}

/**
 * Recursively masks every string leaf in an arbitrary JSON-like value (breadcrumb
 * `data`, state snapshots, parsed network bodies). Unlike plain maskFreeText(), this
 * also checks the object key against the attribute/label keyword heuristic — shape
 * detectors alone can't catch a shapeless secret like a 3-digit CVV or a plain
 * password string, but a key literally named "cvv"/"password"/etc. is a strong
 * enough signal on its own (mirrors the DOM-side attribute heuristic in fieldRules.ts).
 * Non-string primitives pass through unchanged.
 */
export function maskStructuredValue(
  value: unknown,
  config: ResolvedMaskingConfig,
  keyHint?: string
): unknown {
  if (typeof value === "string") {
    if (config.mode !== "off" && keyHint && matchesAttributeHeuristic(keyHint)) {
      return maskToken(value.length);
    }
    return maskFreeText(value, config);
  }
  if (Array.isArray(value)) {
    return value.map((item) => maskStructuredValue(item, config, keyHint));
  }
  if (value !== null && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = maskStructuredValue(entry, config, key);
    }
    return result;
  }
  return value;
}

/**
 * Masks a JSON-serialized network body: parses it, applies maskStructuredValue()
 * (key-aware, so shapeless secrets like CVV are caught), and re-serializes. Falls
 * back to plain maskFreeText() for bodies that aren't valid JSON.
 */
export function maskJsonText(text: string, config: ResolvedMaskingConfig): string {
  if (config.mode === "off") return text;
  if (config.mode === "strict") return maskToken(text.length);

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return maskFreeText(text, config);
  }

  return JSON.stringify(maskStructuredValue(parsed, config));
}
