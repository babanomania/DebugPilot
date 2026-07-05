import { afterEach, describe, expect, it, vi } from "vitest";
import type { NetworkEntry } from "@debugpilot/shared";
import { normalizeUrl, patchNetwork, unpatchNetwork } from "./network.js";

describe("normalizeUrl", () => {
  it("replaces numeric path segments with :id", () => {
    expect(normalizeUrl("https://api.example.com/policy/123")).toBe("/policy/:id");
  });

  it("replaces UUID path segments with :id", () => {
    expect(normalizeUrl("/users/8f14e45f-ceea-467e-9a3c-fc3f4b7f1d1a/profile")).toBe(
      "/users/:id/profile"
    );
  });

  it("leaves non-numeric, non-UUID segments untouched", () => {
    expect(normalizeUrl("/api/v1/submit")).toBe("/api/v1/submit");
  });
});

describe("patchNetwork idempotency", () => {
  afterEach(() => {
    unpatchNetwork();
  });

  it("only wraps fetch once even if patchNetwork is called twice", async () => {
    const originalFetch = window.fetch;
    const entries: NetworkEntry[] = [];

    patchNetwork({ onEntry: (e) => entries.push(e) });
    const patchedOnce = window.fetch;

    patchNetwork({ onEntry: (e) => entries.push(e) });
    const patchedTwice = window.fetch;

    expect(patchedOnce).not.toBe(originalFetch);
    expect(patchedTwice).toBe(patchedOnce);
  });

  it("fully restores the original fetch after a single unpatch, regardless of repeated patch calls", () => {
    const originalFetch = window.fetch;

    patchNetwork({ onEntry: () => {} });
    patchNetwork({ onEntry: () => {} });
    unpatchNetwork();

    expect(window.fetch).toBe(originalFetch);
  });

  it("records exactly one entry per fetch call even after a redundant patch call", async () => {
    const entries: NetworkEntry[] = [];
    const fakeResponse = () => Promise.resolve(new Response("ok", { status: 200 }));
    window.fetch = vi.fn(fakeResponse);

    patchNetwork({ onEntry: (e) => entries.push(e) });
    patchNetwork({ onEntry: (e) => entries.push(e) }); // redundant second call

    await window.fetch("/api/thing");

    expect(entries).toHaveLength(1);
    expect(entries[0]!.normalizedUrl).toBe("/api/thing");
    expect(entries[0]!.status).toBe(200);
  });

  it("excludes fetch calls to an ignored URL prefix (SDK's own heartbeat/upload traffic), but still performs them", async () => {
    const entries: NetworkEntry[] = [];
    const fakeResponse = () => Promise.resolve(new Response("ok", { status: 200 }));
    window.fetch = vi.fn(fakeResponse);

    patchNetwork({
      onEntry: (e) => entries.push(e),
      ignoreUrlPrefixes: ["http://localhost:4000"]
    });

    const response = await window.fetch("http://localhost:4000/v1/heartbeat", { method: "POST" });
    await window.fetch("/api/thing");

    expect(response.status).toBe(200);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.normalizedUrl).toBe("/api/thing");
  });
});
