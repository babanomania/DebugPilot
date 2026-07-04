import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "./env.js";

export const s3 = new S3Client({
  endpoint: env.s3Endpoint,
  region: env.s3Region,
  forcePathStyle: true,
  credentials: {
    accessKeyId: env.s3AccessKeyId,
    secretAccessKey: env.s3SecretAccessKey
  }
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
