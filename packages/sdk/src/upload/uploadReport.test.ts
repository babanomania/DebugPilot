import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingReport } from "../types.js";
import { uploadReport } from "./uploadReport.js";

class FakeGzipWorker {
  onmessage: ((event: MessageEvent<Uint8Array>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  postMessage(): void {
    queueMicrotask(() => {
      this.onmessage?.({ data: new Uint8Array([1, 2, 3, 4]) } as MessageEvent<Uint8Array>);
    });
  }
  terminate(): void {}
}

function makeReport(): PendingReport {
  return {
    id: "report-1",
    createdAt: new Date().toISOString(),
    trigger: { kind: "manual", timestamp: 0 },
    environment: { ua: "test", viewport: { width: 0, height: 0 }, locale: "en", timezone: "UTC" },
    breadcrumbs: [],
    network: [],
    console: [],
    replayEvents: []
  } as unknown as PendingReport;
}

const BASE_OPTIONS = {
  endpoint: "http://localhost:4000",
  projectKey: "dp_test",
  consentMode: "prompt" as const
};

describe("uploadReport", () => {
  beforeEach(() => {
    vi.stubGlobal("Worker", FakeGzipWorker);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("happy path: create -> gzip -> PUT -> complete, in order, with the real byte size", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? "GET"} ${url}`);
        if (url.endsWith("/v1/reports")) {
          return new Response(
            JSON.stringify({ reportId: "r1", replayUploadUrl: "http://minio.local/put-url" }),
            { status: 200 }
          );
        }
        if (url === "http://minio.local/put-url") {
          return new Response(null, { status: 200 });
        }
        if (url.endsWith("/v1/reports/r1/complete")) {
          const body = JSON.parse(String(init?.body)) as { replayByteSize: number };
          expect(body.replayByteSize).toBe(4);
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      })
    );

    const promise = uploadReport(makeReport(), BASE_OPTIONS);
    await vi.runAllTimersAsync();
    const reportId = await promise;

    expect(reportId).toBe("r1");
    expect(calls).toEqual([
      "POST http://localhost:4000/v1/reports",
      "PUT http://minio.local/put-url",
      "POST http://localhost:4000/v1/reports/r1/complete"
    ]);
  });

  it("metadataOnly mode skips the blob PUT entirely and completes with a zero byte size", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        urls.push(url);
        if (url.endsWith("/v1/reports")) {
          return new Response(JSON.stringify({ reportId: "r1", replayUploadUrl: "unused" }), {
            status: 200
          });
        }
        if (url.endsWith("/complete")) {
          const body = JSON.parse(String(init?.body)) as { replayByteSize: number };
          expect(body.replayByteSize).toBe(0);
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      })
    );

    const reportId = await uploadReport(makeReport(), { ...BASE_OPTIONS, metadataOnly: true });
    expect(reportId).toBe("r1");
    expect(urls).not.toContain("unused");
  });

  it("ingest fully down: the initial create call retries then rejects, never reaching the blob/complete phase", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);

    const promise = uploadReport(makeReport(), BASE_OPTIONS);
    const assertion = expect(promise).rejects.toThrow();
    await vi.runAllTimersAsync();
    await assertion;

    // Bounded retry (default maxAttempts=3), not unbounded.
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("minio down: blob PUT fails every retry, so the report still completes metadata-only instead of being lost", async () => {
    let putAttempts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith("/v1/reports")) {
          return new Response(
            JSON.stringify({ reportId: "r1", replayUploadUrl: "http://minio.local/put-url" }),
            { status: 200 }
          );
        }
        if (url === "http://minio.local/put-url") {
          putAttempts++;
          throw new TypeError("Failed to fetch");
        }
        if (url.endsWith("/complete")) {
          const body = JSON.parse(String(init?.body)) as { replayByteSize: number };
          expect(body.replayByteSize).toBe(0);
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      })
    );

    const promise = uploadReport(makeReport(), BASE_OPTIONS);
    await vi.runAllTimersAsync();
    const reportId = await promise;

    expect(reportId).toBe("r1");
    expect(putAttempts).toBe(3); // bounded retry on the blob phase, then graceful fallback
  });
});
