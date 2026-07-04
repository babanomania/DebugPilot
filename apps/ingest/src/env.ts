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
  s3Bucket: required("S3_BUCKET", "dp")
};
