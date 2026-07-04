import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db, projects } from "@/lib/db";

interface SettingsBody {
  conversionCriticalRoutes: string[];
  slackWebhookUrl: string | null;
  verificationMinSessions: number | null;
  verificationMinHours: number | null;
}

function parseBody(body: unknown): SettingsBody | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;

  const routes = Array.isArray(b.conversionCriticalRoutes)
    ? b.conversionCriticalRoutes.filter((r): r is string => typeof r === "string")
    : [];

  const slackWebhookUrl = typeof b.slackWebhookUrl === "string" && b.slackWebhookUrl.trim() ? b.slackWebhookUrl.trim() : null;

  const minSessions = typeof b.verificationMinSessions === "number" ? b.verificationMinSessions : null;
  const minHours = typeof b.verificationMinHours === "number" ? b.verificationMinHours : null;

  return {
    conversionCriticalRoutes: routes,
    slackWebhookUrl,
    verificationMinSessions: minSessions,
    verificationMinHours: minHours
  };
}

export async function POST(
  request: Request,
  { params }: { params: { projectId: string } }
): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const raw: unknown = await request.json().catch(() => null);
  const body = parseBody(raw);
  if (!body) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const [updated] = await db
    .update(projects)
    .set({
      conversionCriticalRoutes: body.conversionCriticalRoutes,
      slackWebhookUrl: body.slackWebhookUrl,
      verificationMinSessions: body.verificationMinSessions,
      verificationMinHours: body.verificationMinHours
    })
    .where(eq(projects.id, params.projectId))
    .returning({ id: projects.id });

  if (!updated) {
    return NextResponse.json({ error: "project_not_found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
