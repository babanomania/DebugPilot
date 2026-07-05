import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db, issueReports, issues, projects, reports, sql, traceEvents } from "../db.js";
import { loadFixture } from "../fixtures.js";

const { callStructured } = vi.hoisted(() => ({ callStructured: vi.fn() }));
vi.mock("../llm/client.js", () => ({ callStructured }));
// These fixtures don't have real replay blobs (nor a running ingest server
// in this test process) — the blob-fetch path itself is already covered by
// enricher.test.ts (and by the live smoke test against real infra).
vi.mock("../ingestClient.js", () => ({ fetchBlobUrl: async () => null }));

const { runTriagePipeline } = await import("./graph.js");

/**
 * Golden-path fixture tests (PLAN.md 4.8): one recorded report per demo bug
 * flag, run through the real pipeline end to end. Only the LLM calls
 * (Triager, Reporter, ScriptGen's refiner) are mocked — everything else
 * (dedup, enrichment, persistence, the deterministic script) is real. A
 * separate `pnpm agent:live` script (src/scripts/runFixturesLive.ts) runs
 * these same fixtures against the real OpenAI API.
 */

let projectId: string;
const createdProjectIds: string[] = [];

async function createProject(overrides: { slackWebhookUrl?: string } = {}): Promise<string> {
  const [project] = await db
    .insert(projects)
    .values({
      name: `golden-path-${randomUUID()}`,
      apiKey: `key-${randomUUID()}`,
      slackWebhookUrl: overrides.slackWebhookUrl
    })
    .returning();
  createdProjectIds.push(project!.id);
  return project!.id;
}

async function insertReportFromFixture(name: Parameters<typeof loadFixture>[0]): Promise<string> {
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
  return row!.id;
}

function mockTriagerAndReporterOnce(canned: {
  layer: string;
  severity: string;
  summary: string;
  steps: Array<{ step: number; description: string; timelineLine: number }>;
}) {
  callStructured
    .mockResolvedValueOnce({ layer: canned.layer, severity: canned.severity, reasoning: "mocked" })
    .mockResolvedValueOnce({ summary: canned.summary, steps: canned.steps })
    // ScriptGen's refiner call: reject so the pipeline falls back to the
    // deterministic script (already covered in scriptgen.test.ts) — keeps
    // this test focused on end-to-end wiring, not refiner nuances.
    .mockRejectedValueOnce(new Error("mocked refiner unavailable"));
}

beforeEach(async () => {
  callStructured.mockReset();
  projectId = await createProject();
});

afterAll(async () => {
  // A failed delete partway through this cleanup previously left orphaned
  // projects/reports/trace_events rows behind in the shared dev Postgres
  // (no test-DB isolation exists yet) — sql.end() must still run either way.
  try {
    const issueRows = await db
      .select({ id: issues.id })
      .from(issues)
      .where(inArray(issues.projectId, createdProjectIds));
    const issueIds = issueRows.map((row) => row.id);
    if (issueIds.length > 0) {
      await db.delete(issueReports).where(inArray(issueReports.issueId, issueIds));
      await db.delete(issues).where(inArray(issues.id, issueIds));
    }

    const reportRows = await db
      .select({ id: reports.id })
      .from(reports)
      .where(inArray(reports.projectId, createdProjectIds));
    const reportIds = reportRows.map((row) => row.id);
    if (reportIds.length > 0) {
      await db.delete(traceEvents).where(inArray(traceEvents.reportId, reportIds));
    }

    await db.delete(reports).where(inArray(reports.projectId, createdProjectIds));
    await db.delete(projects).where(inArray(projects.id, createdProjectIds));
  } finally {
    await sql.end();
  }
});

describe("golden-path pipeline (bug=500)", () => {
  it("creates a triaged backend issue with a script asserting the seeded 500", async () => {
    mockTriagerAndReporterOnce({
      layer: "backend",
      severity: "high",
      summary: "Submitting the application fails with a 500 from /api/submit.",
      steps: [
        { step: 1, description: "Continue past the quote step.", timelineLine: 1 },
        { step: 2, description: "Continue past the details step.", timelineLine: 2 },
        { step: 3, description: "Submit the application.", timelineLine: 3 },
        { step: 4, description: "POST /api/submit returns 500.", timelineLine: 4 }
      ]
    });

    const reportId = await insertReportFromFixture("bug-500");
    const result = await runTriagePipeline(reportId);

    expect(result.isNewIssue).toBe(true);
    expect(result.triage.layer).toBe("backend");

    const [issue] = await db.select().from(issues).where(eq(issues.id, result.issueId));
    expect(issue?.state).toBe("triaged");
    expect(issue?.layer).toBe("backend");
    expect(issue?.severity).toBe("high");
    expect(issue?.deterministicScript).toContain("res.status() === 500");
    expect(issue?.refinedScript).toBe(issue?.deterministicScript);
  });

  it("attaches a second identical bug=500 report to the same issue instead of creating a new one", async () => {
    const canned = {
      layer: "backend",
      severity: "high",
      summary: "Submitting the application fails with a 500 from /api/submit.",
      steps: [{ step: 1, description: "Submit the application.", timelineLine: 3 }]
    };
    mockTriagerAndReporterOnce(canned);
    const firstReportId = await insertReportFromFixture("bug-500");
    const first = await runTriagePipeline(firstReportId);

    mockTriagerAndReporterOnce(canned);
    const secondReportId = await insertReportFromFixture("bug-500");
    const second = await runTriagePipeline(secondReportId);

    expect(second.isNewIssue).toBe(false);
    expect(second.issueId).toBe(first.issueId);

    const links = await db
      .select()
      .from(issueReports)
      .where(eq(issueReports.issueId, first.issueId));
    expect(links).toHaveLength(2);
  });
});

describe("Slack notification failures don't fail the pipeline", () => {
  it("still persists the triaged issue when the project's Slack webhook is unreachable", async () => {
    projectId = await createProject({ slackWebhookUrl: "http://127.0.0.1:1/unreachable" });

    mockTriagerAndReporterOnce({
      layer: "backend",
      severity: "high",
      summary: "Submitting the application fails with a 500 from /api/submit.",
      steps: [{ step: 1, description: "Submit the application.", timelineLine: 3 }]
    });

    const reportId = await insertReportFromFixture("bug-500");
    // Must not throw even though the Slack webhook is dead — this is exactly
    // the "agent crash mid-graph" class of failure PLAN.md §7.2 cares about:
    // a broken notification side-channel must never discard already-persisted
    // triage work or fail the whole job.
    const result = await runTriagePipeline(reportId);

    expect(result.isNewIssue).toBe(true);
    const [issue] = await db.select().from(issues).where(eq(issues.id, result.issueId));
    expect(issue?.state).toBe("triaged");
    expect(issue?.summary).toBe("Submitting the application fails with a 500 from /api/submit.");
  });
});

describe("golden-path pipeline (bug=timeout)", () => {
  it("creates an issue whose script asserts the sentinel status for a network failure with no HTTP response", async () => {
    mockTriagerAndReporterOnce({
      layer: "backend",
      severity: "medium",
      summary: "Submitting the application never gets a response and the client aborts.",
      steps: [
        { step: 1, description: "Continue past the quote step.", timelineLine: 1 },
        { step: 2, description: "Continue past the details step.", timelineLine: 2 },
        { step: 3, description: "Submit the application.", timelineLine: 3 },
        { step: 4, description: "The request to /api/submit times out.", timelineLine: 4 }
      ]
    });

    const reportId = await insertReportFromFixture("bug-timeout");
    const result = await runTriagePipeline(reportId);

    const [issue] = await db.select().from(issues).where(eq(issues.id, result.issueId));
    expect(issue?.deterministicScript).toContain("res.status() === 0");
  });
});

describe("golden-path pipeline (bug=crash)", () => {
  it("creates a frontend-layer issue with a pageerror assertion and no network step", async () => {
    mockTriagerAndReporterOnce({
      layer: "frontend",
      severity: "medium",
      summary: "Submitting the application throws a TypeError before any request is sent.",
      steps: [
        { step: 1, description: "Continue past the quote step.", timelineLine: 1 },
        { step: 2, description: "Continue past the details step.", timelineLine: 2 },
        { step: 3, description: "Submit the application, which throws.", timelineLine: 3 }
      ]
    });

    const reportId = await insertReportFromFixture("bug-crash");
    const result = await runTriagePipeline(reportId);

    expect(result.triage.layer).toBe("frontend");
    const [issue] = await db.select().from(issues).where(eq(issues.id, result.issueId));
    expect(issue?.deterministicScript).toContain("page.on('pageerror'");
    expect(issue?.deterministicScript).toContain(
      "Cannot read properties of undefined (reading \\'zip\\')"
    );
    expect(issue?.deterministicScript).not.toContain("waitForResponse");
  });
});
