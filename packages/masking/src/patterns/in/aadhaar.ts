import { isVerhoeffValid } from "../../verhoeff.js";
import type { MatchSpan, ValueDetector } from "../../types.js";

// 12 digits, optionally grouped as 4-4-4 with a space or dash.
const AADHAAR_CANDIDATE_RE = /(?<!\d)\d{4}[ -]?\d{4}[ -]?\d{4}(?!\d)/g;

function normalize(candidate: string): string {
  return candidate.replace(/[ -]/g, "");
}

function isValidAadhaar(digits: string): boolean {
  return digits.length === 12 && isVerhoeffValid(digits);
}

export const aadhaarDetector: ValueDetector = {
  id: "aadhaar",
  test: (value) => isValidAadhaar(normalize(value.trim())),
  scan: (text) => {
    const spans: MatchSpan[] = [];
    for (const match of text.matchAll(AADHAAR_CANDIDATE_RE)) {
      if (isValidAadhaar(normalize(match[0]))) {
        spans.push({ start: match.index, end: match.index + match[0].length });
      }
    }
    return spans;
  }
};
