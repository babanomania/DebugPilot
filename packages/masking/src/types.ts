export type MaskingMode = "smart" | "strict" | "off";

export interface MaskingConfig {
  mode?: MaskingMode;
  maskSelectors?: string[];
  allowSelectors?: string[];
  /** Region pack: adds Aadhaar/PAN/IFSC/IN-mobile heuristics. */
  patterns?: "in";
}

export interface ResolvedMaskingConfig {
  mode: MaskingMode;
  maskSelectors: string[];
  allowSelectors: string[];
  patterns?: "in";
}

export const DEFAULT_MASKING_CONFIG: ResolvedMaskingConfig = {
  mode: "smart",
  maskSelectors: [],
  allowSelectors: []
};

export function resolveMaskingConfig(config?: MaskingConfig): ResolvedMaskingConfig {
  return { ...DEFAULT_MASKING_CONFIG, ...config };
}

export interface MatchSpan {
  start: number;
  end: number;
}

/** A single value-shape heuristic (Luhn card, email, JWT, Aadhaar, ...). */
export interface ValueDetector {
  id: string;
  /** Whole-string test, used when the caller already knows the value's field boundary. */
  test: (value: string) => boolean;
  /** Scans arbitrary free text for embedded, validated matches. */
  scan: (text: string) => MatchSpan[];
}
