import { gunzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { env } from "@/lib/env";

/**
 * Studio never holds S3 credentials (CLAUDE.md §2) — it resolves the replay
 * blob the same way apps/agent does, via ingest's internal signed-URL
 * endpoint, then decompresses it server-side and hands the browser plain
 * JSON. The internal API key never reaches the client.
 */
export async function GET(
  request: Request,
  { params }: { params: { reportId: string } }
): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const blobUrlResponse = await fetch(
    `${env.ingestBaseUrl}/v1/internal/reports/${params.reportId}/blob-url`,
    { headers: { "x-dp-internal-key": env.internalApiKey } }
  );
  if (!blobUrlResponse.ok) {
    return NextResponse.json({ error: "blob_lookup_failed" }, { status: 502 });
  }

  const { blobUrl } = (await blobUrlResponse.json()) as { blobUrl: string | null };
  if (!blobUrl) {
    return NextResponse.json({ error: "no_replay_blob" }, { status: 404 });
  }

  const compressed = await fetch(blobUrl).then((r) => r.arrayBuffer());
  const decompressed = gunzipSync(Buffer.from(compressed));
  const events: unknown = JSON.parse(decompressed.toString("utf-8"));

  return NextResponse.json({ events });
}
