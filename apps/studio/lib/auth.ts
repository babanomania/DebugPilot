import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, magicLinks, studioSessions } from "./db";
import { env } from "./env";

const SESSION_COOKIE = "dp_studio_session";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * v1 auth (CLAUDE.md §3): opaque, DB-backed tokens rather than JWTs — see the
 * schema comment in apps/ingest/src/db/schema.ts for why. In dev there's no
 * email service wired up, so the link is console-logged (PLAN.md 5.1); a real
 * mailer is a drop-in swap for whatever calls createMagicLink's caller.
 */
export async function createMagicLink(email: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + env.magicLinkTtlMinutes * 60_000);
  await db.insert(magicLinks).values({ email, tokenHash: hashToken(token), expiresAt });
  return `${env.studioBaseUrl}/api/auth/verify?token=${token}`;
}

/** Redeems a magic-link token: consumes it and starts a session. Returns the email on success. */
export async function redeemMagicLink(token: string): Promise<string | null> {
  const tokenHash = hashToken(token);
  const [link] = await db
    .select()
    .from(magicLinks)
    .where(eq(magicLinks.tokenHash, tokenHash))
    .limit(1);

  if (!link || link.consumedAt || link.expiresAt.getTime() < Date.now()) {
    return null;
  }

  await db.update(magicLinks).set({ consumedAt: new Date() }).where(eq(magicLinks.id, link.id));

  const sessionToken = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + env.sessionTtlDays * 24 * 60 * 60_000);
  await db
    .insert(studioSessions)
    .values({ tokenHash: hashToken(sessionToken), email: link.email, expiresAt });

  const cookieStore = cookies();
  cookieStore.set(SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
    path: "/"
  });

  return link.email;
}

export interface StudioSession {
  email: string;
}

export async function getSession(): Promise<StudioSession | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const [session] = await db
    .select()
    .from(studioSessions)
    .where(eq(studioSessions.tokenHash, hashToken(token)))
    .limit(1);

  if (!session || session.expiresAt.getTime() < Date.now()) return null;

  return { email: session.email };
}

export async function destroySession(): Promise<void> {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.delete(studioSessions).where(eq(studioSessions.tokenHash, hashToken(token)));
  }
  cookieStore.delete(SESSION_COOKIE);
}
