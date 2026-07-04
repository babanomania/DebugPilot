import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ErrorTrigger } from "@debugpilot/shared";
import { generatePlaywrightSkeleton, type ScriptGenInput } from "@debugpilot/playwright-gen";

const { callStructured } = vi.hoisted(() => ({ callStructured: vi.fn() }));
vi.mock("../llm/client.js", () => ({ callStructured }));

const { generateScripts } = await import("./scriptgen.js");

beforeEach(() => {
  callStructured.mockReset();
});

const trigger: ErrorTrigger = {
  kind: "http",
  timestamp: 300,
  networkEntryId: "22222222-2222-2222-2222-222222222222",
  status: 500,
  normalizedEndpoint: "/policy/:id"
};

const input: ScriptGenInput = {
  breadcrumbs: [
    {
      id: "11111111-1111-1111-1111-111111111111",
      timestamp: 100,
      label: 'Clicked "Submit quote"',
      kind: "click"
    }
  ],
  network: [
    {
      id: "22222222-2222-2222-2222-222222222222",
      timestamp: 200,
      method: "POST",
      url: "https://api.example.com/policy/123",
      normalizedUrl: "/policy/:id",
      status: 500,
      durationMs: 90,
      requestBody: null,
      responseBody: null,
      failed: false
    }
  ],
  trigger
};

const deterministicScript = generatePlaywrightSkeleton(input);

describe("generateScripts", () => {
  it("accepts a refinement that preserves the action count and assertion", async () => {
    const refined = deterministicScript.replace(
      "getByText('Submit quote', { exact: true })",
      "getByText('Submit quote')"
    );
    callStructured.mockResolvedValueOnce({ refinedScript: refined });

    const result = await generateScripts(input);
    expect(result.deterministicScript).toBe(deterministicScript);
    expect(result.refinedScript).toBe(refined);
    expect(result.refinedScript).not.toBe(result.deterministicScript);
  });

  it("falls back to the deterministic script when the refinement drops a step", async () => {
    callStructured.mockResolvedValueOnce({
      refinedScript:
        "import { test, expect } from '@playwright/test';\ntest('x', async ({ page }) => {\n  await page.goto('/');\n});\n"
    });

    const result = await generateScripts(input);
    expect(result.refinedScript).toBe(result.deterministicScript);
  });

  it("falls back to the deterministic script when the refinement changes the failing assertion", async () => {
    const tampered = deterministicScript.replace(/500/g, "404");
    callStructured.mockResolvedValueOnce({ refinedScript: tampered });

    const result = await generateScripts(input);
    expect(result.refinedScript).toBe(result.deterministicScript);
  });

  it("falls back to the deterministic script when the LLM call throws", async () => {
    callStructured.mockRejectedValueOnce(new Error("boom"));
    const result = await generateScripts(input);
    expect(result.refinedScript).toBe(result.deterministicScript);
  });
});
