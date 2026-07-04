import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { CreateReportRequestSchema, type CreateReportRequest } from "@debugpilot/shared";

const FIXTURES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures");

/** One fixture per demo bug flag (?bug=500|timeout|crash) — see PLAN.md 4.8. */
export const FIXTURE_NAMES = ["bug-500", "bug-timeout", "bug-crash"] as const;
export type FixtureName = (typeof FIXTURE_NAMES)[number];

export function loadFixture(name: FixtureName): CreateReportRequest {
  const raw = readFileSync(path.join(FIXTURES_DIR, `${name}.json`), "utf-8");
  return CreateReportRequestSchema.parse(JSON.parse(raw));
}
