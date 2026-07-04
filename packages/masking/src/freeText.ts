import { maskToken } from "./maskToken.js";
import type { MatchSpan, ValueDetector } from "./types.js";

/**
 * Runs every detector's scan() over arbitrary text and replaces validated matches
 * with a length-bucketed mask token, regardless of whether the text came from a
 * flagged field (CLAUDE.md §8: "masked even outside flagged fields").
 */
export function scanAndMaskFreeText(text: string, detectors: ValueDetector[]): string {
  const allSpans: MatchSpan[] = detectors.flatMap((detector) => detector.scan(text));
  if (allSpans.length === 0) return text;

  // Resolve overlaps: earliest start first; among overlapping candidates prefer the longer match.
  allSpans.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));

  const resolved: MatchSpan[] = [];
  let lastEnd = -1;
  for (const span of allSpans) {
    if (span.start >= lastEnd) {
      resolved.push(span);
      lastEnd = span.end;
    }
  }

  let result = "";
  let cursor = 0;
  for (const span of resolved) {
    result += text.slice(cursor, span.start);
    result += maskToken(span.end - span.start);
    cursor = span.end;
  }
  result += text.slice(cursor);
  return result;
}
