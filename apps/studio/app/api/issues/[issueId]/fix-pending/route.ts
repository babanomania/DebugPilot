import { eq } from "drizzle-orm";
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
    .set({ state: "fix_pending", fixVersion, updatedAt: new Date() })
    .where(eq(issues.id, params.issueId))
    .returning({ id: issues.id });

  if (!updated) {
    return NextResponse.json({ error: "issue_not_found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
