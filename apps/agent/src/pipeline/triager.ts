import { z } from "zod";
import { callStructured } from "../llm/client.js";
import { triagerSystemPrompt, triagerUserPrompt } from "../prompts/triager.js";
import type { BlastRadiusResult } from "./blastRadius.js";
import type { SessionStats, TimelineLine } from "./enricher.js";

export const TriageResultSchema = z.object({
  layer: z.enum(["frontend", "backend", "third_party", "user_env"]),
  severity: z.enum(["low", "medium", "high", "critical"]),
  reasoning: z.string().max(1000)
});
export type TriageResult = z.infer<typeof TriageResultSchema>;

export interface TriageOutcome {
  layer: TriageResult["layer"] | "unclassified";
  severity: TriageResult["severity"] | "unclassified";
  reasoning: string;
}

export interface TriagerInput {
  timeline: TimelineLine[];
  stats: SessionStats;
  blastRadius: BlastRadiusResult;
}

/**
 * callStructured already retries once with the validation error fed back
 * (CLAUDE.md §7). If that retry also fails, this node — not the LLM client —
 * owns the `unclassified` fallback so a flaky model never blocks the pipeline.
 */
export async function triageIssue(input: TriagerInput): Promise<TriageOutcome> {
  try {
    return await callStructured({
      system: triagerSystemPrompt(),
      user: triagerUserPrompt(input),
      schema: TriageResultSchema
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      layer: "unclassified",
      severity: "unclassified",
      reasoning: `Automatic classification failed after retry: ${reason}`
    };
  }
}
