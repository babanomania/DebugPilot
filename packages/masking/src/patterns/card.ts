import { isLuhnValid } from "../luhn.js";
import type { MatchSpan, ValueDetector } from "../types.js";

// 13-19 digits, optionally grouped with single spaces/dashes (never at the boundary,
// via the (?<!\d)/(?!\d) guards, so we don't clip a substring out of a longer run).
const CARD_CANDIDATE_RE = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;

function normalize(candidate: string): string {
  return candidate.replace(/[ -]/g, "");
}

function isValidCard(digits: string): boolean {
  return digits.length >= 13 && digits.length <= 19 && isLuhnValid(digits);
}

export const cardDetector: ValueDetector = {
  id: "card",
  test: (value) => isValidCard(normalize(value.trim())),
  scan: (text) => {
    const spans: MatchSpan[] = [];
    for (const match of text.matchAll(CARD_CANDIDATE_RE)) {
      if (isValidCard(normalize(match[0]))) {
        spans.push({ start: match.index, end: match.index + match[0].length });
      }
    }
    return spans;
  }
};
