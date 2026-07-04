// Standard Verhoeff checksum tables. Used to validate Aadhaar numbers, whose
// last digit is a Verhoeff check digit over all 12 digits.
const D_TABLE = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
];

const P_TABLE = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
];

const INVERSE_TABLE = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

/** Validates a digit string (including its own trailing check digit) against the Verhoeff algorithm. */
export function isVerhoeffValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;

  let checksum = 0;
  const reversed = digits.split("").reverse();
  for (let i = 0; i < reversed.length; i++) {
    const digit = Number(reversed[i]);
    checksum = D_TABLE[checksum]![P_TABLE[i % 8]![digit]!]!;
  }
  return checksum === 0;
}

/** Computes the Verhoeff check digit for a base number (test-fixture helper; not part of masking decisions). */
export function computeVerhoeffCheckDigit(baseDigits: string): number {
  let checksum = 0;
  const reversed = baseDigits.split("").reverse();
  for (let i = 0; i < reversed.length; i++) {
    const digit = Number(reversed[i]);
    checksum = D_TABLE[checksum]![P_TABLE[(i + 1) % 8]![digit]!]!;
  }
  return INVERSE_TABLE[checksum]!;
}
