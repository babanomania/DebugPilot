import { cardDetector } from "./card.js";
import { emailDetector } from "./email.js";
import { jwtDetector } from "./jwt.js";
import { aadhaarDetector } from "./in/aadhaar.js";
import { ifscDetector } from "./in/ifsc.js";
import { mobileDetector } from "./in/mobile.js";
import { panDetector } from "./in/pan.js";
import type { ValueDetector } from "../types.js";

const BASE_DETECTORS: ValueDetector[] = [cardDetector, emailDetector, jwtDetector];
const IN_DETECTORS: ValueDetector[] = [aadhaarDetector, panDetector, ifscDetector, mobileDetector];

export function getActiveDetectors(patterns?: "in"): ValueDetector[] {
  return patterns === "in" ? [...BASE_DETECTORS, ...IN_DETECTORS] : BASE_DETECTORS;
}

export {
  cardDetector,
  emailDetector,
  jwtDetector,
  aadhaarDetector,
  panDetector,
  ifscDetector,
  mobileDetector
};
