import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "./env.js";

export const s3 = new S3Client({
  endpoint: env.s3Endpoint,
  region: env.s3Region,
  forcePathStyle: true,
  credentials: {
    accessKeyId: env.s3AccessKeyId,
    secretAccessKey: env.s3SecretAccessKey
  },
  // AWS SDK v3 defaults to signing a placeholder CRC32 checksum into presigned URLs.
  // The browser's plain `fetch(..., { method: "PUT" })` doesn't send a matching
  // x-amz-checksum-crc32 header, so MinIO rejects the mismatch with 400. PutObject
  // doesn't require a checksum, so "WHEN_REQUIRED" stops the SDK from signing one.
  requestChecksumCalculation: "WHEN_REQUIRED"
});

export function replayBlobKey(reportId: string): string {
  return `replays/${reportId}.json.gz`;
}

export async function presignReplayUpload(reportId: string): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: env.s3Bucket,
    Key: replayBlobKey(reportId),
    ContentType: "application/gzip"
  });
  return getSignedUrl(s3, command, { expiresIn: 15 * 60 });
}

/** apps/agent calls this (never touches S3 directly) to read a report's replay blob. */
export async function presignReplayDownload(reportId: string): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: env.s3Bucket,
    Key: replayBlobKey(reportId)
  });
  return getSignedUrl(s3, command, { expiresIn: 5 * 60 });
}
