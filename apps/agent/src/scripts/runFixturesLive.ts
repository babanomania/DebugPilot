import "dotenv/config";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, issueReports, issues, projects, reports, sql, traceEvents } from "../db.js";
import { FIXTURE_NAMES, loadFixture } from "../fixtures.js";
import { runTriagePipeline } from "../pipeline/graph.js";

/**
 * `pnpm agent:live` (PLAN.md 4.8): runs the golden-path fixtures through the
 * real pipeline against the real OpenAI API and real Postgres/Redis-adjacent
 * infra (no mocks), for a periodic sanity check that vitest's mocked LLM
 * nodes can't give you. Not part of `pnpm test` / CI. Requires OPENAI_API_KEY,
 * a running Postgres, and a running apps/ingest (the enricher resolves the
 * blob URL through it even though these fixtures have no blob, per the
 * CLAUDE.md package-boundary rule in section 2).
 */
async function main(): Promise<void> {
  try {
    await runFixtures();
  } finally {
    // Must run even on failure — an uncaught throw here previously left the
    // process hanging indefinitely at 0% CPU instead of exiting, since
    // main().catch() below swallows the error but postgres.js's open pool
    // connections keep the event loop alive with nothing left to do.
    await sql.end();
  }
}

async function runFixtures(): Promise<void> {
  const [project] = await db
    .insert(projects)
    .values({ name: `agent-live-${randomUUID()}`, apiKey: `key-${randomUUID()}` })
    .returning();
  const projectId = project!.id;

  for (const name of FIXTURE_NAMES) {
    const fixture = loadFixture(name);
    const [row] = await db
      .insert(reports)
      .values({
        projectId,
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
        state: fixture.state ?? null,
        status: "complete"
      })
      .returning({ id: reports.id });

    console.log(`\n=== ${name} ===`);
    const result = await runTriagePipeline(row!.id);
    console.log(JSON.stringify(
      {
        layer: result.triage.layer,
        severity: result.triage.severity,
        summary: result.reporterResult.summary,
        steps: result.reporterResult.steps,
        deterministicScript: result.scripts.deterministicScript,
        refinedScript: result.scripts.refinedScript
      },
      null,
      2
    ));
  }

  const issueRows = await db.select({ id: issues.id }).from(issues).where(eq(issues.projectId, projectId));
  const issueIds = issueRows.map((r) => r.id);
  if (issueIds.length > 0) {
    await db.delete(issueReports).where(inArray(issueReports.issueId, issueIds));
    await db.delete(issues).where(inArray(issues.id, issueIds));
  }
  const reportRows = await db.select({ id: reports.id }).from(reports).where(eq(reports.projectId, projectId));
  const reportIds = reportRows.map((r) => r.id);
  if (reportIds.length > 0) {
    await db.delete(traceEvents).where(inArray(traceEvents.reportId, reportIds));
  }
  await db.delete(reports).where(eq(reports.projectId, projectId));
  await db.delete(projects).where(eq(projects.id, projectId));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
