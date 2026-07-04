function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required(
    "DATABASE_URL",
    "postgres://debugpilot:debugpilot@localhost:5432/debugpilot"
  ),
  s3Endpoint: required("S3_ENDPOINT", "http://localhost:9000"),
  s3Region: required("S3_REGION", "us-east-1"),
  s3AccessKeyId: required("S3_ACCESS_KEY_ID", "debugpilot"),
  s3SecretAccessKey: required("S3_SECRET_ACCESS_KEY", "debugpilot-secret"),
  s3Bucket: required("S3_BUCKET", "debugpilot"),
  redisUrl: required("REDIS_URL", "redis://localhost:6379"),
  bodyLimitBytes: Number(process.env.BODY_LIMIT_BYTES ?? 2 * 1024 * 1024),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX ?? 120),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS ?? 60_000),
  orphanSweepIntervalMs: Number(process.env.ORPHAN_SWEEP_INTERVAL_MS ?? 5 * 60_000),
  orphanMaxAgeMs: Number(process.env.ORPHAN_MAX_AGE_MS ?? 15 * 60_000),
  // Shared secret between ingest and apps/agent — gates the internal blob-url
  // endpoint so the agent never needs its own S3 credentials (CLAUDE.md §2).
  internalApiKey: required("INTERNAL_API_KEY", "dev-internal-key-change-me")
};
