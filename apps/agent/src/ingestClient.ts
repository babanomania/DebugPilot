import { env } from "./env.js";

/**
 * The only way apps/agent reaches a replay blob: a signed GET URL minted by
 * apps/ingest. The agent never holds S3 credentials (CLAUDE.md §2).
 */
export async function fetchBlobUrl(reportId: string): Promise<string | null> {
  const response = await fetch(`${env.ingestBaseUrl}/v1/internal/reports/${reportId}/blob-url`, {
    headers: { "x-dp-internal-key": env.internalApiKey }
  });
  if (!response.ok) {
    throw new Error(`blob-url fetch failed with status ${response.status}`);
  }
  const body = (await response.json()) as { blobUrl: string | null };
  return body.blobUrl;
}
