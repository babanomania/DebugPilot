/**
 * Lenient semver-ish comparator: appVersion is app-config supplied, not
 * guaranteed to be strict semver. Compares numeric dot segments pairwise;
 * falls back to string comparison once either side runs out of numeric
 * segments to compare (covers pre-release suffixes like "1.2.0-beta").
 */
export function compareVersions(a: string, b: string): number {
  const segmentsA = a.split(".");
  const segmentsB = b.split(".");
  const length = Math.max(segmentsA.length, segmentsB.length);

  for (let i = 0; i < length; i++) {
    const rawA = segmentsA[i] ?? "0";
    const rawB = segmentsB[i] ?? "0";
    const isFullyNumeric = (segment: string) => /^\d+$/.test(segment);

    if (!isFullyNumeric(rawA) || !isFullyNumeric(rawB)) {
      if (rawA === rawB) continue;
      return rawA < rawB ? -1 : 1;
    }

    const numA = Number.parseInt(rawA, 10);
    const numB = Number.parseInt(rawB, 10);
    if (numA !== numB) return numA - numB;
  }

  return 0;
}

export function isVersionAtLeast(version: string, floor: string): boolean {
  return compareVersions(version, floor) >= 0;
}
