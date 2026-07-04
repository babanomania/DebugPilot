import type { MatchSpan, ValueDetector } from "../../types.js";

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const PAN_SCAN_RE = /(?<![A-Za-z0-9])[A-Za-z]{5}[0-9]{4}[A-Za-z](?![A-Za-z0-9])/g;

export const panDetector: ValueDetector = {
  id: "pan",
  test: (value) => PAN_RE.test(value.trim().toUpperCase()),
  scan: (text) => {
    const spans: MatchSpan[] = [];
    for (const match of text.matchAll(PAN_SCAN_RE)) {
      if (PAN_RE.test(match[0].toUpperCase())) {
        spans.push({ start: match.index, end: match.index + match[0].length });
      }
    }
    return spans;
  }
};
