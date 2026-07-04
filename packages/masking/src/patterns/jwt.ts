import type { MatchSpan, ValueDetector } from "../types.js";

// header.payload.signature, each base64url; header must start with the "eyJ" ({" prefix, base64) marker.
const JWT_RE = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/;
const JWT_SCAN_RE = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g;

export const jwtDetector: ValueDetector = {
  id: "jwt",
  test: (value) => JWT_RE.test(value.trim()),
  scan: (text) => {
    const spans: MatchSpan[] = [];
    for (const match of text.matchAll(JWT_SCAN_RE)) {
      spans.push({ start: match.index, end: match.index + match[0].length });
    }
    return spans;
  }
};
