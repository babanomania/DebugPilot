import type { MatchSpan, ValueDetector } from "../types.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_SCAN_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/g;

export const emailDetector: ValueDetector = {
  id: "email",
  test: (value) => EMAIL_RE.test(value.trim()),
  scan: (text) => {
    const spans: MatchSpan[] = [];
    for (const match of text.matchAll(EMAIL_SCAN_RE)) {
      spans.push({ start: match.index, end: match.index + match[0].length });
    }
    return spans;
  }
};
