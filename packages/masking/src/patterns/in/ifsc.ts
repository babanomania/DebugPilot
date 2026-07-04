import type { MatchSpan, ValueDetector } from "../../types.js";

// 4-letter bank code, literal "0" reserved character, 6 alphanumeric branch code.
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const IFSC_SCAN_RE = /(?<![A-Za-z0-9])[A-Za-z]{4}0[A-Za-z0-9]{6}(?![A-Za-z0-9])/g;

export const ifscDetector: ValueDetector = {
  id: "ifsc",
  test: (value) => IFSC_RE.test(value.trim().toUpperCase()),
  scan: (text) => {
    const spans: MatchSpan[] = [];
    for (const match of text.matchAll(IFSC_SCAN_RE)) {
      if (IFSC_RE.test(match[0].toUpperCase())) {
        spans.push({ start: match.index, end: match.index + match[0].length });
      }
    }
    return spans;
  }
};
