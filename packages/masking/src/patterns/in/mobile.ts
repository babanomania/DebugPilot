import type { MatchSpan, ValueDetector } from "../../types.js";

// 10 digits starting 6-9, with an optional +91/91/0 prefix. No checksum exists for
// mobile numbers, so this is a pure format match — broader false-positive surface
// than the other IN detectors is expected and accepted (see masking.test.ts).
const MOBILE_RE = /^(?:\+91[\s-]?|91[\s-]?|0)?[6-9]\d{9}$/;
const MOBILE_SCAN_RE = /(?<!\d)(?:\+91[\s-]?|91[\s-]?|0)?[6-9]\d{9}(?!\d)/g;

export const mobileDetector: ValueDetector = {
  id: "mobile",
  test: (value) => MOBILE_RE.test(value.trim()),
  scan: (text) => {
    const spans: MatchSpan[] = [];
    for (const match of text.matchAll(MOBILE_SCAN_RE)) {
      spans.push({ start: match.index, end: match.index + match[0].length });
    }
    return spans;
  }
};
