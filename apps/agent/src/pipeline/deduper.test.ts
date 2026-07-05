import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { db, issueReports, issues, projects, reports, sql } from "../db.js";
import { attachOrCreateIssue } from "./deduper.js";

let projectId: string;
const createdProjectIds: string[] = [];

async function createProject(namePrefix: string): Promise<string> {
  const [project] = await db
    .insert(projects)
    .values({ name: `${namePrefix}-${randomUUID()}`, apiKey: `key-${randomUUID()}` })
    .returning();
  createdProjectIds.push(project!.id);
  return project!.id;
}

async function insertReport(forProjectId: string = projectId): Promise<string> {
  const [row] = await db
    .insert(reports)
    .values({
      projectId: forProjectId,
      sdkVersion: "0.0.0",
      createdAt: new Date(),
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

beforeEach(async () => {
  projectId = await createProject("dedup-test");
});

afterAll(async () => {
  // This suite hits the real dev Postgres (no test DB isolation configured
  // yet) — clean up everything it created so repeated runs don't pollute
  // `projects` with hundreds of throwaway rows. sql.end() must still run
  // even if a delete throws partway (a prior version of this hook left
  // orphaned rows behind exactly that way — see graph.test.ts's afterAll).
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
    await db.delete(reports).where(inArray(reports.projectId, createdProjectIds));
    await db.delete(projects).where(inArray(projects.id, createdProjectIds));
  } finally {
    await sql.end();
  }
});

describe("attachOrCreateIssue", () => {
  it("creates a new issue for a first-seen signature", async () => {
    const reportId = await insertReport();
    const signature = `sig-${randomUUID()}`;

    const result = await attachOrCreateIssue({ reportId, projectId, signature });

    expect(result.isNewIssue).toBe(true);
    expect(result.regression).toBe(false);

    const [issue] = await db.select().from(issues).where(eq(issues.id, result.issueId));
    expect(issue?.state).toBe("open");

    const links = await db
      .select()
      .from(issueReports)
      .where(eq(issueReports.issueId, result.issueId));
    expect(links).toHaveLength(1);
    expect(links[0]?.reportId).toBe(reportId);
  });

  it("attaches a second report with the same signature to the existing issue", async () => {
    const signature = `sig-${randomUUID()}`;
    const reportA = await insertReport();
    const reportB = await insertReport();

    const first = await attachOrCreateIssue({ reportId: reportA, projectId, signature });
    const second = await attachOrCreateIssue({ reportId: reportB, projectId, signature });

    expect(second.isNewIssue).toBe(false);
    expect(second.issueId).toBe(first.issueId);

    const links = await db
      .select()
      .from(issueReports)
      .where(eq(issueReports.issueId, first.issueId));
    expect(links).toHaveLength(2);
  });

  it("does not attach a matching signature from a different project to the same issue", async () => {
    const signature = `sig-${randomUUID()}`;
    const reportA = await insertReport();
    const first = await attachOrCreateIssue({ reportId: reportA, projectId, signature });

    const otherProjectId = await createProject("other");
    const reportB = await insertReport(otherProjectId);

    const second = await attachOrCreateIssue({
      reportId: reportB,
      projectId: otherProjectId,
      signature
    });

    expect(second.isNewIssue).toBe(true);
    expect(second.issueId).not.toBe(first.issueId);
  });

  it("reopens a fix_pending issue as a regression when the report's appVersion is >= fixVersion", async () => {
    const signature = `sig-${randomUUID()}`;
    const reportA = await insertReport();
    const first = await attachOrCreateIssue({ reportId: reportA, projectId, signature });

    await db
      .update(issues)
      .set({ state: "fix_pending", fixVersion: "1.2.0" })
      .where(eq(issues.id, first.issueId));

    const reportB = await insertReport();
    const second = await attachOrCreateIssue({
      reportId: reportB,
      projectId,
      signature,
      appVersion: "1.3.0"
    });

    expect(second.regression).toBe(true);
    const [issue] = await db.select().from(issues).where(eq(issues.id, first.issueId));
    expect(issue?.state).toBe("reopened");
    expect(issue?.regression).toBe(true);
  });

  it("does not reopen a fix_pending issue when the report's appVersion is below fixVersion", async () => {
    const signature = `sig-${randomUUID()}`;
    const reportA = await insertReport();
    const first = await attachOrCreateIssue({ reportId: reportA, projectId, signature });

    await db
      .update(issues)
      .set({ state: "fix_pending", fixVersion: "2.0.0" })
      .where(eq(issues.id, first.issueId));

    const reportB = await insertReport();
    const second = await attachOrCreateIssue({
      reportId: reportB,
      projectId,
      signature,
      appVersion: "1.9.0"
    });

    expect(second.regression).toBe(false);
    const [issue] = await db.select().from(issues).where(eq(issues.id, first.issueId));
    expect(issue?.state).toBe("fix_pending");
  });

  it("is idempotent under a retried job for the same report (PLAN.md §7.2: agent crash mid-graph)", async () => {
    const reportId = await insertReport();
    const signature = `sig-${randomUUID()}`;

    const first = await attachOrCreateIssue({ reportId, projectId, signature });
    // Simulates BullMQ redelivering the same job after a crash — dedup reruns
    // from scratch for the identical reportId.
    const retried = await attachOrCreateIssue({ reportId, projectId, signature });

    expect(retried.issueId).toBe(first.issueId);
    expect(retried.isNewIssue).toBe(false); // the issue already exists on the retry

    const issueRows = await db.select().from(issues).where(eq(issues.projectId, projectId));
    expect(issueRows).toHaveLength(1); // no duplicate issue created

    const links = await db.select().from(issueReports).where(eq(issueReports.reportId, reportId));
    expect(links).toHaveLength(1); // no duplicate issueReports attachment
  });

  it("does not reopen an open issue even if it happens to have a stray fixVersion", async () => {
    const signature = `sig-${randomUUID()}`;
    const reportA = await insertReport();
    const first = await attachOrCreateIssue({ reportId: reportA, projectId, signature });

    const reportB = await insertReport();
    const second = await attachOrCreateIssue({
      reportId: reportB,
      projectId,
      signature,
      appVersion: "5.0.0"
    });

    expect(second.regression).toBe(false);
    const [issue] = await db.select().from(issues).where(eq(issues.id, first.issueId));
    expect(issue?.state).toBe("open");
  });
});
