import "dotenv/config";
import { eq, sql as dsql } from "drizzle-orm";
import { db, heartbeats, issues, projects, reports, sql } from "../db.js";
import { FIXTURE_NAMES, loadFixture } from "../fixtures.js";
import { runTriagePipeline } from "../pipeline/graph.js";
import { runVerificationSweep } from "../pipeline/verification.js";

const DEMO_API_KEY = "dp_live_demo123";
// Deliberately low so this script (and anyone poking at the seeded project
// afterward) sees the verification loop actually run, not a 50-session/
// 72-hour wait — matches PLAN.md §7.5's "instant evaluation" goal.
const DEMO_VERIFICATION_MIN_SESSIONS = 3;
const DEMO_VERIFICATION_MIN_HOURS = 0;
const FIX_VERSION = "1.1.0";

/**
 * `pnpm --filter @debugpilot/agent seed:demo` (PLAN.md §7.5): populates the
 * project apps/ingest's own `db:seed` creates with the three golden-path
 * fixtures (apps/agent/fixtures, the same ones apps/demo's ?bug=500/timeout/
 * crash reproduce), run through the real triage pipeline — then spreads them
 * across the three states a newcomer should see on first login: freshly
 * triaged, fix_pending with partial verification progress, and a fix that
 * actually verified itself via the real cron (not hand-set state).
 *
 * Safe to re-run: runTriagePipeline's dedup attaches each fixture's report
 * to the same issue every time (same signature), it never creates a second
 * issue for a fixture that's already been seeded.
 */
async function main(): Promise<void> {
  try {
    await seedDemoIssues();
  } finally {
    // Must run even on failure — postgres.js's open pool connections keep
    // the Node process alive indefinitely otherwise (a mid-loop throw here
    // once left this script hanging at 0% CPU for 14+ minutes with no
    // indication anything was wrong, since the error itself had already been
    // logged and swallowed by the top-level .catch() below without closing
    // the connection).
    await sql.end();
  }
}

async function seedDemoIssues(): Promise<void> {
  const [project] = await db.select().from(projects).where(eq(projects.apiKey, DEMO_API_KEY)).limit(1);
  if (!project) {
    console.error(
      `No project found with API key ${DEMO_API_KEY}. Run "pnpm --filter @debugpilot/ingest db:seed" first.`
    );
    process.exitCode = 1;
    return;
  }

  await db
    .update(projects)
    .set({
      verificationMinSessions: DEMO_VERIFICATION_MIN_SESSIONS,
      verificationMinHours: DEMO_VERIFICATION_MIN_HOURS
    })
    .where(eq(projects.id, project.id));

  const issueIdByFixture: Record<string, string> = {};

  for (const name of FIXTURE_NAMES) {
    const fixture = loadFixture(name);
    const [row] = await db
      .insert(reports)
      .values({
        projectId: project.id,
        sdkVersion: fixture.sdkVersion,
        appVersion: fixture.appVersion,
        createdAt: new Date(fixture.createdAt),
        consent: fixture.consent,
        trigger: fixture.trigger,
        environment: fixture.environment,
        userId: fixture.user?.id,
        userCohort: fixture.user?.cohort,
        breadcrumbs: fixture.breadcrumbs,
        network: fixture.network,
        console: fixture.console,
        status: "complete"
      })
      .returning({ id: reports.id });

    console.log(`Triaging ${name}...`);
    const result = await runTriagePipeline(row!.id);
    issueIdByFixture[name] = result.issueId;
  }

  // bug-crash: left exactly as the pipeline produced it — "just reported".

  // bug-500 goes first and all the way to verified_fixed, heartbeats and all,
  // *before* bug-timeout is even marked fix_pending. Heartbeats are
  // project-wide traffic, not scoped to one issue (CLAUDE.md §6) — marking
  // both issues fix_pending up front and only then inserting heartbeats would
  // let bug-timeout's earlier fixPendingAt see bug-500's later heartbeats
  // too, verifying an issue that's only supposed to show partial progress.
  const fixedIssueId = issueIdByFixture["bug-500"]!;
  await db
    .update(issues)
    .set({ state: "fix_pending", fixVersion: FIX_VERSION, fixPendingAt: dsql`now()` })
    .where(eq(issues.id, fixedIssueId));
  for (let i = 0; i < DEMO_VERIFICATION_MIN_SESSIONS; i++) {
    await db.insert(heartbeats).values({ projectId: project.id, appVersion: FIX_VERSION });
  }

  console.log("Running verification sweep...");
  const outcomes = await runVerificationSweep();
  const verified = outcomes.find((o) => o.issueId === fixedIssueId)?.verified;
  console.log(
    verified
      ? "bug-500's issue verified fixed."
      : "bug-500's issue did not verify (unexpected — check verificationMinSessions/Hours)."
  );

  // bug-timeout: marked fix_pending only now, so its fixPendingAt is strictly
  // after every heartbeat inserted above — its own single heartbeat is the
  // only one that counts toward it, correctly leaving it under the
  // threshold ("1/3 sessions... 0h elapsed" in studio).
  const timeoutIssueId = issueIdByFixture["bug-timeout"]!;
  await db
    .update(issues)
    .set({ state: "fix_pending", fixVersion: FIX_VERSION, fixPendingAt: dsql`now()` })
    .where(eq(issues.id, timeoutIssueId));
  await db.insert(heartbeats).values({ projectId: project.id, appVersion: FIX_VERSION });

  console.log("\nSeeded 3 demo issues: bug-crash (triaged), bug-timeout (fix_pending), bug-500 (verified_fixed).");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
