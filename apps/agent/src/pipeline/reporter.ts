import { z } from "zod";
import { callStructured } from "../llm/client.js";
import { reporterSystemPrompt, reporterUserPrompt } from "../prompts/reporter.js";
import type { TimelineLine } from "./enricher.js";

export const ReproStepSchema = z.object({
  step: z.number().int().positive(),
  description: z.string().min(1).max(500),
  timelineLine: z.number().int().positive()
});

export const ReporterResultSchema = z.object({
  summary: z.string().min(1).max(2000),
  steps: z.array(ReproStepSchema).min(1).max(20)
});

export type ReporterResult = z.infer<typeof ReporterResultSchema>;

export interface ReporterInput {
  timeline: TimelineLine[];
}

/**
 * A repro step is only trustworthy if it points at something that actually
 * happened. console lines are deliberately excluded — they're context, not
 * user actions the LLM is allowed to turn into a "step".
 */
const CITABLE_KINDS = new Set<TimelineLine["kind"]>(["breadcrumb", "network", "trigger"]);

function findInvalidSteps(result: ReporterResult, timeline: TimelineLine[]): number[] {
  return result.steps
    .filter((step) => {
      const entry = timeline[step.timelineLine - 1];
      return !entry || entry.line !== step.timelineLine || !CITABLE_KINDS.has(entry.kind);
    })
    .map((step) => step.step);
}

function deterministicFallback(timeline: TimelineLine[]): ReporterResult {
  const citable = timeline.filter((line) => CITABLE_KINDS.has(line.kind));
  const steps = citable.map((line, index) => ({
    step: index + 1,
    description: line.text,
    timelineLine: line.line
  }));

  return {
    summary:
      "Automatic prose summary was unavailable after retrying; the steps below are the recorded timeline entries verbatim.",
    steps:
      steps.length > 0
        ? steps
        : [
            {
              step: 1,
              description: "No breadcrumb, network, or trigger activity was recorded for this report.",
              timelineLine: timeline[0]?.line ?? 1
            }
          ]
  };
}

/**
 * Reporter node (CLAUDE.md §7): prose + repro steps derived ONLY from the
 * timeline. Zod validates shape; findInvalidSteps additionally rejects any
 * step whose cited line isn't a real breadcrumb/network/trigger entry —
 * that's the "never invented" guarantee zod alone can't express. One retry
 * with the validation error, then a deterministic (LLM-free) fallback.
 */
export async function reportIssue(input: ReporterInput): Promise<ReporterResult> {
  const { timeline } = input;

  const attempt = async (extraUser?: string): Promise<ReporterResult> => {
    const result = await callStructured({
      system: reporterSystemPrompt(),
      user: extraUser
        ? `${reporterUserPrompt({ timeline })}\n\n${extraUser}`
        : reporterUserPrompt({ timeline }),
      schema: ReporterResultSchema
    });

    const invalidSteps = findInvalidSteps(result, timeline);
    if (invalidSteps.length > 0) {
      throw new Error(
        `Steps ${invalidSteps.join(", ")} cite a timeline line that isn't a real breadcrumb/network/trigger entry. Only cite line numbers that appear in the timeline provided, and never invent a step.`
      );
    }

    return result;
  };

  try {
    return await attempt();
  } catch (firstError) {
    const message = firstError instanceof Error ? firstError.message : String(firstError);
    try {
      return await attempt(
        `Your previous response was invalid: ${message}\nEvery step's "timelineLine" must be a line number from the timeline above pointing at a breadcrumb, network, or trigger entry.`
      );
    } catch {
      return deterministicFallback(timeline);
    }
  }
}
