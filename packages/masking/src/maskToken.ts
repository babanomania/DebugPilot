const SHORT_MAX = 4;
const MEDIUM_MAX = 12;

const BUCKET_DOTS = { short: 4, medium: 8, long: 12 } as const;

export type LengthBucket = keyof typeof BUCKET_DOTS;

export function lengthBucketFor(length: number): LengthBucket {
  if (length <= SHORT_MAX) return "short";
  if (length <= MEDIUM_MAX) return "medium";
  return "long";
}

/**
 * `●●●●`-style mask preserving only the length bucket (short/medium/long), never
 * the exact length or any characters of the original value (CLAUDE.md §8).
 */
export function maskToken(originalLength: number): string {
  return "●".repeat(BUCKET_DOTS[lengthBucketFor(originalLength)]);
}
