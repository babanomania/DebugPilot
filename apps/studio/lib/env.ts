function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env = {
  databaseUrl: required(
    "DATABASE_URL",
    "postgres://debugpilot:debugpilot@localhost:5432/debugpilot"
  ),
  studioBaseUrl: required("STUDIO_BASE_URL", "http://localhost:3100"),
  ingestBaseUrl: required("INGEST_BASE_URL", "http://localhost:4000"),
  internalApiKey: required("INTERNAL_API_KEY", "dev-internal-key-change-me"),
  magicLinkTtlMinutes: Number(process.env.MAGIC_LINK_TTL_MINUTES ?? 15),
  sessionTtlDays: Number(process.env.SESSION_TTL_DAYS ?? 30)
};
