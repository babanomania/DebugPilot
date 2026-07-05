import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray, sql as dsql } from "drizzle-orm";
import { countQualifyingSessions } from "@debugpilot/ingest/db/verification";
import { db, heartbeats, issueReports, issues, projects, reports, sql } from "../db.js";
import { attachOrCreateIssue } from "./deduper.js";
import { fetchFixPendingIssues, runVerificationSweep } from "./verification.js";

let projectId: string;
const createdProjectIds: string[] = [];

async function createProject(overrides: {
  verificationMinSessions?: number;
  verificationMinHours?: number;
  slackWebhookUrl?: string;
} = {}): Promise<string> {
  const [project] = await db
    .insert(projects)
    .values({
      name: `verification-test-${randomUUID()}`,
      apiKey: `key-${randomUUID()}`,
      verificationMinSessions: overrides.verificationMinSessions,
      verificationMinHours: overrides.verificationMinHours,
      slackWebhookUrl: overrides.slackWebhookUrl
    })
    .returning();
  createdProjectIds.push(project!.id);
  return project!.id;
}

async function insertReport(
  forProjectId: string = projectId,
  appVersion?: string,
  receivedAt?: Date
): Promise<string> {
  const [row] = await db
    .insert(reports)
    .values({
      projectId: forProjectId,
      sdkVersion: "0.0.0",
      appVersion,
      createdAt: new Date(),
      ...(receivedAt ? { receivedAt } : {}),
      consent: { mode: "prompt", grantedAt: new Date().toISOString() },
      trigger: { kind: "manual", timestamp: 0 },
      environment: { ua: "test", viewport: { width: 0, height: 0 }, locale: "en", timezone: "UTC" },
      breadcrumbs: [],
      network: [],
      console: [],
      status: "complete"
    })
    .returning({ id: reports.id });
  return row!.id;
}

async function insertHeartbeat(forProjectId: string, appVersion: string, createdAt?: Date): Promise<void> {
  await db.insert(heartbeats).values({ projectId: forProjectId, appVersion, createdAt });
}

beforeEach(async () => {
  projectId = await createProject();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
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
    await db.delete(heartbeats).where(inArray(heartbeats.projectId, createdProjectIds));
    await db.delete(reports).where(inArray(reports.projectId, createdProjectIds));
    await db.delete(projects).where(inArray(projects.id, createdProjectIds));
  } finally {
    await sql.end();
  }
});

describe("countQualifyingSessions", () => {
  it("counts heartbeats and reports together, filtered by version and window start", async () => {
    const since = new Date(Date.now() - 60_000);

    await insertHeartbeat(projectId, "1.1.0"); // qualifies
    await insertHeartbeat(projectId, "1.0.9"); // below fixVersion
    await insertHeartbeat(projectId, "1.2.0", new Date(since.getTime() - 60_000)); // before window
    await insertReport(projectId, "1.1.5", new Date());

    const count = await countQualifyingSessions(projectId, "1.1.0", since);
    expect(count).toBe(2);
  });

  it("treats numeric version segments correctly, not lexically (2.4.10 counts for a 2.4.9 floor)", async () => {
    const since = new Date(Date.now() - 60_000);
    await insertHeartbeat(projectId, "2.4.10");
    expect(await countQualifyingSessions(projectId, "2.4.9", since)).toBe(1);
  });

  it("ignores reports/heartbeats from other projects", async () => {
    const otherProjectId = await createProject();
    await insertHeartbeat(otherProjectId, "9.9.9");

    const since = new Date(Date.now() - 60_000);
    expect(await countQualifyingSessions(projectId, "1.0.0", since)).toBe(0);
  });
});

describe("fetchFixPendingIssues", () => {
  it("only returns issues in fix_pending with both a fixVersion and a fixPendingAt set", async () => {
    const reportId = await insertReport();
    const { issueId } = await attachOrCreateIssue({
      reportId,
      projectId,
      signature: `sig-${randomUUID()}`
    });

    // Not fix_pending yet — excluded.
    let candidates = await fetchFixPendingIssues();
    expect(candidates.some((c) => c.issueId === issueId)).toBe(false);

    await db
      .update(issues)
      .set({ state: "fix_pending", fixVersion: "1.1.0", fixPendingAt: dsql`now()` })
      .where(eq(issues.id, issueId));

    candidates = await fetchFixPendingIssues();
    expect(candidates.some((c) => c.issueId === issueId)).toBe(true);
  });
});

describe("runVerificationSweep", () => {
  // sql`now()` rather than `new Date()` — this must be measured on the same
  // (Postgres) clock as heartbeats.created_at / reports.received_at, which
  // are DB-side `now()` defaults; mixing a JS-clock timestamp with DB-clock
  // timestamps in the same >= comparison flakes under real clock skew (see
  // the identical fix in apps/studio's fix-pending route).
  async function markFixPending(issueId: string, fixVersion: string): Promise<void> {
    await db
      .update(issues)
      .set({ state: "fix_pending", fixVersion, fixPendingAt: dsql`now()` })
      .where(eq(issues.id, issueId));
  }

  it("leaves an issue in fix_pending when there aren't enough qualifying sessions yet", async () => {
    const testProjectId = await createProject({ verificationMinSessions: 3, verificationMinHours: 0 });
    const reportId = await insertReport(testProjectId);
    const { issueId } = await attachOrCreateIssue({
      reportId,
      projectId: testProjectId,
      signature: `sig-${randomUUID()}`
    });
    await markFixPending(issueId, "1.1.0");
    await insertHeartbeat(testProjectId, "1.1.0");
    await insertHeartbeat(testProjectId, "1.1.0");

    await runVerificationSweep();

    const [issue] = await db.select().from(issues).where(eq(issues.id, issueId));
    expect(issue?.state).toBe("fix_pending");
  });

  it("leaves an issue in fix_pending when not enough time has elapsed, even with enough sessions", async () => {
    const testProjectId = await createProject({ verificationMinSessions: 1, verificationMinHours: 72 });
    const reportId = await insertReport(testProjectId);
    const { issueId } = await attachOrCreateIssue({
      reportId,
      projectId: testProjectId,
      signature: `sig-${randomUUID()}`
    });
    await markFixPending(issueId, "1.1.0");
    await insertHeartbeat(testProjectId, "1.1.0");

    await runVerificationSweep();

    const [issue] = await db.select().from(issues).where(eq(issues.id, issueId));
    expect(issue?.state).toBe("fix_pending");
  });

  it("verifies fixed and sends a Slack notification once thresholds are met", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue({ ok: true, status: 200 } as Response);

    const testProjectId = await createProject({
      verificationMinSessions: 2,
      verificationMinHours: 0,
      slackWebhookUrl: "https://hooks.slack.test/verification"
    });
    const reportId = await insertReport(testProjectId);
    const { issueId } = await attachOrCreateIssue({
      reportId,
      projectId: testProjectId,
      signature: `sig-${randomUUID()}`
    });
    await markFixPending(issueId, "1.1.0");
    await insertHeartbeat(testProjectId, "1.1.0");
    await insertHeartbeat(testProjectId, "1.1.0");

    const outcomes = await runVerificationSweep();

    const [issue] = await db.select().from(issues).where(eq(issues.id, issueId));
    expect(issue?.state).toBe("verified_fixed");
    expect(outcomes.find((o) => o.issueId === issueId)?.verified).toBe(true);

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://hooks.slack.test/verification",
      expect.objectContaining({ method: "POST" })
    );
    const [, requestInit] = fetchSpy.mock.calls[0]!;
    expect(String((requestInit as RequestInit).body)).toContain("Verified fixed");
  });
});

describe("Phase 6 acceptance scenario (PLAN.md §6, thresholds N=3/window=0)", () => {
  it("create issue on v1.0.0 -> mark fix_pending 1.1.0 -> 3 clean sessions -> verified_fixed; re-trigger -> reopened", async () => {
    const fetchSpy = vi.spyOn(global, "fetch").mockResolvedValue({ ok: true, status: 200 } as Response);

    const testProjectId = await createProject({
      verificationMinSessions: 3,
      verificationMinHours: 0,
      slackWebhookUrl: "https://hooks.slack.test/acceptance"
    });
    const signature = `sig-${randomUUID()}`;

    // 1. Create issue on v1.0.0.
    const originalReportId = await insertReport(testProjectId, "1.0.0");
    const created = await attachOrCreateIssue({
      reportId: originalReportId,
      projectId: testProjectId,
      appVersion: "1.0.0",
      signature
    });
    expect(created.isNewIssue).toBe(true);

    // 2. Mark fix_pending 1.1.0 (mirrors apps/studio's fix-pending route,
    // including its sql`now()` timestamp for the same DB-clock-consistency
    // reason documented there).
    await db
      .update(issues)
      .set({ state: "fix_pending", fixVersion: "1.1.0", fixPendingAt: dsql`now()` })
      .where(eq(issues.id, created.issueId));

    // 3. Three clean sessions on 1.1.0.
    await insertHeartbeat(testProjectId, "1.1.0");
    await insertHeartbeat(testProjectId, "1.1.0");
    await insertHeartbeat(testProjectId, "1.1.0");

    // 4. Cron run -> verified_fixed + Slack "verified" message.
    await runVerificationSweep();
    const [verifiedIssue] = await db.select().from(issues).where(eq(issues.id, created.issueId));
    expect(verifiedIssue?.state).toBe("verified_fixed");

    const verifiedCallBody = String(
      (fetchSpy.mock.calls.find(([url]) => url === "https://hooks.slack.test/acceptance")?.[1] as
        | RequestInit
        | undefined)?.body
    );
    expect(verifiedCallBody).toContain("Verified fixed");

    // 5. Re-trigger the bug on 1.1.0 -> reopened with regression flag.
    const regressionReportId = await insertReport(testProjectId, "1.1.0");
    const regressed = await attachOrCreateIssue({
      reportId: regressionReportId,
      projectId: testProjectId,
      appVersion: "1.1.0",
      signature
    });
    expect(regressed.regression).toBe(true);

    const [reopenedIssue] = await db.select().from(issues).where(eq(issues.id, created.issueId));
    expect(reopenedIssue?.state).toBe("reopened");
    expect(reopenedIssue?.regression).toBe(true);
  });
});
