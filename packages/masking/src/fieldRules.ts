import { getActiveDetectors } from "./patterns/index.js";
import type { ResolvedMaskingConfig } from "./types.js";

const PAYMENT_AUTOCOMPLETE_RE = /^cc-(number|csc|exp|exp-month|exp-year|name|type)$/i;

/** Password inputs are masked unconditionally — no config disables this (CLAUDE.md §4/§8). */
export function isPasswordType(type?: string | null): boolean {
  return type?.toLowerCase() === "password";
}

/** Payment `autocomplete` fields (cc-number and friends) are masked unconditionally. */
export function isPaymentAutocomplete(autocomplete?: string | null): boolean {
  if (!autocomplete) return false;
  return autocomplete.split(/\s+/).some((token) => PAYMENT_AUTOCOMPLETE_RE.test(token));
}

const ATTRIBUTE_KEYWORD_RE =
  /\b(card(?:\s?number)?|credit\s?card|cvv|cvc|ssn|social\s?security|aadhaar|pan|ifsc|password|passwd|secret|token|otp|pin|mobile|phone)\b/i;

/** Smart-mode heuristic: id/name/aria-label/placeholder/label text hints at a sensitive field. */
export function matchesAttributeHeuristic(attributeText?: string | null): boolean {
  if (!attributeText) return false;
  return ATTRIBUTE_KEYWORD_RE.test(attributeText);
}

/** Smart-mode heuristic: the value itself looks like a card/email/JWT/(IN pattern). */
export function matchesValueShape(value: string | undefined, config: ResolvedMaskingConfig): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return getActiveDetectors(config.patterns).some((detector) => detector.test(trimmed));
}

export interface MaskDecisionContext {
  type?: string | null;
  autocomplete?: string | null;
  matchesMaskSelector?: boolean;
  matchesAllowSelector?: boolean;
  attributeText?: string | null;
  value?: string;
}

/**
 * The masking decision waterfall (CLAUDE.md §8):
 * 1. Unconditional rules (password, payment autocomplete) always win, mode/selectors included.
 * 2. `strict` mode masks everything else.
 * 3. Explicit `allowSelectors` override `maskSelectors`, but not the unconditional rules above.
 * 4. `off` mode stops here (no smart heuristics).
 * 5. `smart` mode (default): attribute/label keyword heuristic, then value-shape detection.
 */
export function shouldMaskField(ctx: MaskDecisionContext, config: ResolvedMaskingConfig): boolean {
  if (isPasswordType(ctx.type)) return true;
  if (isPaymentAutocomplete(ctx.autocomplete)) return true;

  if (config.mode === "strict") return true;

  if (ctx.matchesAllowSelector) return false;
  if (ctx.matchesMaskSelector) return true;

  if (config.mode === "off") return false;

  if (matchesAttributeHeuristic(ctx.attributeText)) return true;
  if (matchesValueShape(ctx.value, config)) return true;

  return false;
}
