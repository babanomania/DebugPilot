import { z } from "zod";
import { generatePlaywrightSkeleton, type ScriptGenInput } from "@debugpilot/playwright-gen";
import { callStructured } from "../llm/client.js";
import { scriptRefinerSystemPrompt, scriptRefinerUserPrompt } from "../prompts/scriptRefiner.js";

export const ScriptRefinerResultSchema = z.object({
  refinedScript: z.string().min(1)
});

export interface ScriptGenResult {
  /** Deterministic breadcrumb -> skeleton, template-only, no LLM involved. */
  deterministicScript: string;
  /** LLM-tightened selectors/assertions; falls back to the deterministic script if refinement fails validation. */
  refinedScript: string;
}

function countActionLines(script: string): number {
  return (script.match(/await page\./g) ?? []).length;
}

/**
 * The refined script is only trusted if it still looks like the same test:
 * same rough number of page actions (refinement may tighten a selector, not
 * add/drop a step) and it still carries the deterministic script's failing
 * assertion evidence (status code / error message) verbatim. If either
 * check fails, we fall back to the deterministic script unmodified rather
 * than risk shipping a script that asserts something that didn't happen.
 */
function isRefinementTrustworthy(deterministicScript: string, refinedScript: string): boolean {
  if (!refinedScript.includes("test(") || !refinedScript.includes("page.goto(")) return false;

  const deterministicActionCount = countActionLines(deterministicScript);
  const refinedActionCount = countActionLines(refinedScript);
  if (refinedActionCount !== deterministicActionCount) return false;

  const assertionLines = deterministicScript
    .split("\n")
    .filter((line) => line.includes("expect(") || line.includes(".toBe("));
  return assertionLines.every((line) => refinedScript.includes(line.trim()));
}

async function refineScript(deterministicScript: string): Promise<string> {
  try {
    const result = await callStructured({
      system: scriptRefinerSystemPrompt(),
      user: scriptRefinerUserPrompt({ deterministicScript }),
      schema: ScriptRefinerResultSchema
    });

    if (!isRefinementTrustworthy(deterministicScript, result.refinedScript)) {
      return deterministicScript;
    }

    return result.refinedScript;
  } catch {
    return deterministicScript;
  }
}

export async function generateScripts(input: ScriptGenInput): Promise<ScriptGenResult> {
  const deterministicScript = generatePlaywrightSkeleton(input);
  const refinedScript = await refineScript(deterministicScript);
  return { deterministicScript, refinedScript };
}
