import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db, issues } from "@/lib/db";

/**
 * The only issue-state transition studio triggers directly (PLAN.md 5.5).
 * `verified_fixed` and `reopened` are agent-driven (CLAUDE.md §6) — studio
 * only ever displays those, it doesn't set them.
 */
export async function POST(
  request: Request,
  { params }: { params: { issueId: string } }
): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  const fixVersion =
    typeof (body as { fixVersion?: unknown })?.fixVersion === "string"
      ? (body as { fixVersion: string }).fixVersion.trim()
      : "";

  if (!fixVersion) {
    return NextResponse.json({ error: "fix_version_required" }, { status: 400 });
  }

  const [updated] = await db
    .update(issues)
    .set({
      state: "fix_pending",
      fixVersion,
      // sql`now()` rather than `new Date()`: apps/agent's verification cron
      // compares this against heartbeats.created_at / reports.received_at,
      // which are both Postgres-side `now()` defaults. Stamping this with
      // the Node process's own clock instead risks a session landing just
      // after fixPendingAt (by wall-clock) but with a DB timestamp that
      // reads earlier, if the two clocks disagree by even a few ms — so
      // every timestamp in this comparison has to come from the same clock.
      fixPendingAt: sql`now()`,
      updatedAt: sql`now()`
    })
    .where(eq(issues.id, params.issueId))
    .returning({ id: issues.id });

  if (!updated) {
    return NextResponse.json({ error: "issue_not_found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
