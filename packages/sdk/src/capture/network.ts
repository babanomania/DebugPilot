import type { NetworkEntry } from "@debugpilot/shared";

const MAX_BODY_CHARS = 16 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC_RE = /^\d+$/;

/** `/policy/123` -> `/policy/:id`; numeric and UUID path segments are normalized (CLAUDE.md §5/§6). */
export function normalizeUrl(rawUrl: string): string {
  let pathname: string;
  try {
    pathname = new URL(rawUrl, typeof window !== "undefined" ? window.location.origin : "http://localhost").pathname;
  } catch {
    pathname = rawUrl;
  }
  return pathname
    .split("/")
    .map((segment) => (NUMERIC_RE.test(segment) || UUID_RE.test(segment) ? ":id" : segment))
    .join("/");
}

function truncateBody(body: string | null): string | null {
  if (body === null) return null;
  return body.length > MAX_BODY_CHARS ? body.slice(0, MAX_BODY_CHARS) : body;
}

function stringifyRequestBody(body: BodyInit | null | undefined): string | null {
  if (body === null || body === undefined) return null;
  if (typeof body === "string") return body;
  try {
    return String(body);
  } catch {
    return null;
  }
}

export interface NetworkCaptureOptions {
  onEntry: (entry: NetworkEntry) => void;
  /**
   * URL prefixes to exclude from capture entirely — the SDK's own traffic
   * (heartbeat pings, report/replay uploads) to its own ingest endpoint.
   * Without this, those calls end up in the user's network buffer/timeline
   * alongside their real app traffic, which is both a privacy surface (SDK
   * internals showing up in a bug report) and a correctness bug (shifts
   * indices callers may rely on, e.g. "network[0] is the failing request").
   */
  ignoreUrlPrefixes?: string[];
}

interface PatchState {
  originalFetch: typeof fetch;
  originalXhrOpen: typeof XMLHttpRequest.prototype.open;
  originalXhrSend: typeof XMLHttpRequest.prototype.send;
}

let state: PatchState | null = null;

/** Applies the fetch + XHR patch. Idempotent: a second call is a no-op and returns the same unpatch function. */
export function patchNetwork(options: NetworkCaptureOptions): () => void {
  if (state) return unpatchNetwork;

  // Keep the raw (unbound) reference so unpatchNetwork() restores exact referential
  // equality; invoke it via .call(window, ...) below since native fetch requires
  // its `this` to be the global object ("Illegal invocation" otherwise).
  const originalFetch = window.fetch;
  const originalXhrOpen = XMLHttpRequest.prototype.open;
  const originalXhrSend = XMLHttpRequest.prototype.send;
  state = { originalFetch, originalXhrOpen, originalXhrSend };

  const ignoreUrlPrefixes = options.ignoreUrlPrefixes ?? [];
  const isIgnored = (url: string): boolean => ignoreUrlPrefixes.some((prefix) => url.startsWith(prefix));

  window.fetch = async function patchedFetch(
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> {
    const startedAt = Date.now();
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const url = input instanceof Request ? input.url : input.toString();
    const requestBody = truncateBody(stringifyRequestBody(init?.body ?? null));

    if (isIgnored(url)) {
      return originalFetch.call(window, input, init);
    }

    try {
      const response = await originalFetch.call(window, input, init);
      let responseBody: string | null = null;
      try {
        responseBody = await response.clone().text();
      } catch {
        responseBody = null;
      }

      options.onEntry({
        id: crypto.randomUUID(),
        timestamp: startedAt,
        method,
        url,
        normalizedUrl: normalizeUrl(url),
        status: response.status,
        durationMs: Date.now() - startedAt,
        requestBody,
        responseBody: truncateBody(responseBody),
        failed: !response.ok
      });

      return response;
    } catch (err) {
      options.onEntry({
        id: crypto.randomUUID(),
        timestamp: startedAt,
        method,
        url,
        normalizedUrl: normalizeUrl(url),
        status: null,
        durationMs: Date.now() - startedAt,
        requestBody,
        responseBody: null,
        failed: true,
        errorMessage: err instanceof Error ? err.message : String(err)
      });
      throw err;
    }
  };

  interface XhrMeta {
    method: string;
    url: string;
    startedAt: number;
    requestBody: string | null;
  }
  const metaByXhr = new WeakMap<XMLHttpRequest, XhrMeta>();

  XMLHttpRequest.prototype.open = function patchedOpen(
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    async?: boolean,
    username?: string | null,
    password?: string | null
  ) {
    metaByXhr.set(this, { method: method.toUpperCase(), url: url.toString(), startedAt: 0, requestBody: null });
    return originalXhrOpen.call(this, method, url, async ?? true, username, password);
  };

  XMLHttpRequest.prototype.send = function patchedSend(
    this: XMLHttpRequest,
    body?: Document | XMLHttpRequestBodyInit | null
  ) {
    const meta = metaByXhr.get(this);
    if (meta && isIgnored(meta.url)) {
      return originalXhrSend.call(this, body ?? null);
    }
    if (meta) {
      meta.startedAt = Date.now();
      meta.requestBody = truncateBody(typeof body === "string" ? body : body ? String(body) : null);

      const finalize = (failed: boolean, errorMessage?: string) => {
        options.onEntry({
          id: crypto.randomUUID(),
          timestamp: meta.startedAt,
          method: meta.method,
          url: meta.url,
          normalizedUrl: normalizeUrl(meta.url),
          status: this.status || null,
          durationMs: Date.now() - meta.startedAt,
          requestBody: meta.requestBody,
          responseBody: truncateBody(typeof this.responseText === "string" ? this.responseText : null),
          failed,
          errorMessage
        });
      };

      this.addEventListener("load", () => finalize(this.status === 0 || this.status >= 400));
      this.addEventListener("error", () => finalize(true, "network_error"));
      this.addEventListener("timeout", () => finalize(true, "timeout"));
      this.addEventListener("abort", () => finalize(true, "aborted"));
    }
    return originalXhrSend.call(this, body ?? null);
  };

  return unpatchNetwork;
}

export function unpatchNetwork(): void {
  if (!state) return;
  window.fetch = state.originalFetch;
  XMLHttpRequest.prototype.open = state.originalXhrOpen;
  XMLHttpRequest.prototype.send = state.originalXhrSend;
  state = null;
}
