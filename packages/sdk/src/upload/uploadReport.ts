import type { CreateReportRequest, CreateReportResponse } from "@debugpilot/shared";
import type { ConsentMode, PendingReport } from "../types.js";

const SDK_VERSION = "0.1.0";

export interface UploadReportOptions {
  endpoint: string;
  projectKey: string;
  consentMode: ConsentMode;
  appVersion?: string;
  userId?: string;
  userCohort?: string;
  /** Silent mode: metadata only, no replay blob upload (CLAUDE.md §4). */
  metadataOnly?: boolean;
}

/** Gzips replay events in a Web Worker — CLAUDE.md §3: "Never compress on main thread." */
function gzipReplayEvents(events: unknown[]): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    // Path is relative to the *bundled* dist/index.js (tsup inlines this file's code
    // there), not this source file's own location — hence "./upload/..." not "./...".
    const worker = new Worker(new URL("./upload/gzip.worker.js", import.meta.url), {
      type: "module"
    });
    worker.onmessage = (event: MessageEvent<Uint8Array>) => {
      resolve(event.data);
      worker.terminate();
    };
    worker.onerror = (event) => {
      reject(new Error(event.message || "gzip_worker_error"));
      worker.terminate();
    };
    worker.postMessage(events);
  });
}

async function postJson<T>(url: string, projectKey: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-dp-project-key": projectKey },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    throw new Error(`debugpilot_upload_failed_${response.status}`);
  }
  return (await response.json()) as T;
}

/**
 * Two-phase upload per CLAUDE.md §5: POST /v1/reports (metadata) -> presigned PUT
 * (replay blob) -> POST /v1/reports/:id/complete. `metadataOnly` (silent mode) skips
 * the blob phase entirely and completes immediately with a zero byte size.
 */
export async function uploadReport(
  report: PendingReport,
  options: UploadReportOptions
): Promise<string> {
  const createBody: CreateReportRequest = {
    projectKey: options.projectKey,
    sdkVersion: SDK_VERSION,
    appVersion: options.appVersion,
    createdAt: report.createdAt,
    consent: { mode: options.consentMode, grantedAt: new Date().toISOString() },
    trigger: report.trigger,
    environment: report.environment,
    user: options.userId ? { id: options.userId, cohort: options.userCohort } : undefined,
    breadcrumbs: report.breadcrumbs,
    network: report.network,
    console: report.console
  };

  const { reportId, replayUploadUrl } = await postJson<CreateReportResponse>(
    `${options.endpoint}/v1/reports`,
    options.projectKey,
    createBody
  );

  if (options.metadataOnly) {
    await postJson(`${options.endpoint}/v1/reports/${reportId}/complete`, options.projectKey, {
      replayByteSize: 0
    });
    return reportId;
  }

  const gzipped = await gzipReplayEvents(report.replayEvents);

  const putResponse = await fetch(replayUploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "application/gzip" },
    // fflate's gzipSync always returns a Uint8Array over a plain ArrayBuffer (never
    // SharedArrayBuffer); lib.dom's BlobPart typing is just overly strict here.
    body: new Blob([gzipped as BlobPart], { type: "application/gzip" })
  });
  if (!putResponse.ok) {
    throw new Error(`debugpilot_blob_upload_failed_${putResponse.status}`);
  }

  await postJson(`${options.endpoint}/v1/reports/${reportId}/complete`, options.projectKey, {
    replayByteSize: gzipped.byteLength
  });

  return reportId;
}
