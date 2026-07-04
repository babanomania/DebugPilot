import { NextResponse } from "next/server";
import { createMagicLink } from "@/lib/auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const email = typeof (body as { email?: unknown })?.email === "string" ? (body as { email: string }).email.trim() : "";

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }

  const link = await createMagicLink(email);
  // Dev-only "email service" (PLAN.md 5.1): no mailer is wired up yet, so the
  // link is logged server-side. Swap this line for a real send in production.
  console.log(`[studio] magic link for ${email}: ${link}`);

  return NextResponse.json({ ok: true });
}
