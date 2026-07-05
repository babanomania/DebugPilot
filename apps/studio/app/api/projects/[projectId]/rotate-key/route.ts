import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db, projects } from "@/lib/db";

/**
 * Key rotation (CLAUDE.md §10 security review trigger list — "widens CORS/auth
 * on ingest" is the trigger being *defended against* here): lets a project
 * owner invalidate a leaked/compromised key without deleting the project.
 * The old key stops authenticating the instant this commits, since
 * requireProjectKey (apps/ingest/src/auth.ts) looks up projects by the exact
 * apiKey value on every request — there's no grace-period/dual-key window.
 */
export async function POST(
  request: Request,
  { params }: { params: { projectId: string } }
): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const newApiKey = `dp_live_${randomBytes(16).toString("hex")}`;

  const [updated] = await db
    .update(projects)
    .set({ apiKey: newApiKey })
    .where(eq(projects.id, params.projectId))
    .returning({ id: projects.id, apiKey: projects.apiKey });

  if (!updated) {
    return NextResponse.json({ error: "project_not_found" }, { status: 404 });
  }

  return NextResponse.json({ apiKey: updated.apiKey });
}
