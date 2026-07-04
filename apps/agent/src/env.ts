function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env = {
  // Same Postgres instance as apps/ingest — the agent reads/writes report,
  // issue, and trace-event rows directly via @debugpilot/ingest's drizzle
  // client. Only the replay *blob* goes through ingest's signed-URL API
  // (CLAUDE.md §2 package boundary); structured rows are not "raw blobs".
  databaseUrl: required(
    "DATABASE_URL",
    "postgres://debugpilot:debugpilot@localhost:5432/debugpilot"
  ),
  redisUrl: required("REDIS_URL", "redis://localhost:6379"),
  ingestBaseUrl: required("INGEST_BASE_URL", "http://localhost:4000"),
  internalApiKey: required("INTERNAL_API_KEY", "dev-internal-key-change-me"),
  studioBaseUrl: required("STUDIO_BASE_URL", "http://localhost:3000"),
  openaiApiKey: required("OPENAI_API_KEY"),
  // Model id is config, never hardcoded in node logic (CLAUDE.md §3/§7).
  model: required("DP_MODEL", "gpt-4o"),
  slackWebhookUrl: process.env.SLACK_WEBHOOK_URL,
  // Normalized-endpoint allowlist for blast-radius scoring (CLAUDE.md §7).
  // No per-project settings table exists yet, so this is env-configured.
  conversionCriticalRoutes: (process.env.CONVERSION_CRITICAL_ROUTES ?? "")
    .split(",")
    .map((route) => route.trim())
    .filter((route) => route.length > 0),
  // Verification rule (CLAUDE.md §6): fix_pending -> verified_fixed after
  // N clean sessions on appVersion >= fixVersion over >= 72h.
  verificationMinSessions: Number(process.env.VERIFICATION_MIN_SESSIONS ?? 50),
  verificationMinHours: Number(process.env.VERIFICATION_MIN_HOURS ?? 72)
};
