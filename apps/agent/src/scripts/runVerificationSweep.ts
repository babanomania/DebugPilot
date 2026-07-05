import "dotenv/config";
import { sql } from "../db.js";
import { runVerificationSweep } from "../pipeline/verification.js";

/**
 * `pnpm verify:fixes` (PLAN.md §6.2) — the verification cron, directly
 * invokable for cron/CI/manual runs (mirrors apps/ingest's sweepOrphans.ts).
 * Also wired into apps/agent/src/index.ts as a periodic in-process timer for
 * normal operation; this script exists so it can be triggered deterministically
 * without waiting on that timer.
 */
try {
  const outcomes = await runVerificationSweep();
  const verifiedCount = outcomes.filter((o) => o.verified).length;
  console.log(`Verification sweep: ${verifiedCount}/${outcomes.length} fix_pending issue(s) verified fixed.`);
  for (const outcome of outcomes) {
    console.log(
      `  ${outcome.issueId}: ${outcome.verified ? "verified_fixed" : "still fix_pending"} ` +
        `(${outcome.qualifyingSessionCount}/${outcome.requiredSessionCount} sessions, ` +
        `${outcome.elapsedHours.toFixed(1)}/${outcome.requiredHours}h elapsed)`
    );
  }
} finally {
  // Must run even on failure — see seedDemoIssues.ts's comment on why an
  // unclosed postgres.js pool can leave a script hanging rather than exiting.
  await sql.end();
}
