import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ result: [] as unknown[] }));

vi.mock("./db/client.js", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => state.result
        })
      })
    })
  }
}));

const { requireInternalKey, requireProjectKey } = await import("./auth.js");
// Matches env.ts's INTERNAL_API_KEY fallback default (no env var set in tests).
const REAL_INTERNAL_KEY = "dev-internal-key-change-me";

function fakeReply() {
  const calls: { code?: number; body?: unknown } = {};
  return {
    code(status: number) {
      calls.code = status;
      return this;
    },
    async send(body: unknown) {
      calls.body = body;
      return this;
    },
    calls
  };
}

describe("requireProjectKey", () => {
  beforeEach(() => {
    state.result = [];
  });

  it("rejects with 401 when the project-key header is missing", async () => {
    const request = { headers: {} } as never;
    const reply = fakeReply();
    await requireProjectKey(request, reply as never);
    expect(reply.calls.code).toBe(401);
    expect(reply.calls.body).toEqual({ error: "missing_project_key" });
  });

  it("rejects with 401 when the key does not match any project", async () => {
    state.result = [];
    const request = { headers: { "x-dp-project-key": "dp_live_bogus" } } as never;
    const reply = fakeReply();
    await requireProjectKey(request, reply as never);
    expect(reply.calls.code).toBe(401);
    expect(reply.calls.body).toEqual({ error: "invalid_project_key" });
  });

  it("attaches the project to the request when the key matches", async () => {
    const project = { id: "p1", name: "Demo", apiKey: "dp_live_valid", createdAt: new Date() };
    state.result = [project];
    const request = { headers: { "x-dp-project-key": "dp_live_valid" } } as unknown as {
      headers: Record<string, string>;
      project?: unknown;
    };
    const reply = fakeReply();
    await requireProjectKey(request as never, reply as never);
    expect(reply.calls.code).toBeUndefined();
    expect(request.project).toEqual(project);
  });
});

describe("requireInternalKey", () => {
  it("rejects with 401 when the internal-key header is missing", async () => {
    const request = { headers: {} } as never;
    const reply = fakeReply();
    await requireInternalKey(request, reply as never);
    expect(reply.calls.code).toBe(401);
    expect(reply.calls.body).toEqual({ error: "invalid_internal_key" });
  });

  it("rejects with 401 when the internal-key header does not match", async () => {
    const request = { headers: { "x-dp-internal-key": "wrong-key" } } as never;
    const reply = fakeReply();
    await requireInternalKey(request, reply as never);
    expect(reply.calls.code).toBe(401);
    expect(reply.calls.body).toEqual({ error: "invalid_internal_key" });
  });

  it("lets the request through (no reply sent) when the internal key matches", async () => {
    const request = { headers: { "x-dp-internal-key": REAL_INTERNAL_KEY } } as never;
    const reply = fakeReply();
    await requireInternalKey(request, reply as never);
    expect(reply.calls.code).toBeUndefined();
    expect(reply.calls.body).toBeUndefined();
  });
});
