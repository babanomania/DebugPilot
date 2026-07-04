import type { TimelineLine } from "../pipeline/enricher.js";

export interface ReporterPromptInput {
  timeline: TimelineLine[];
}

export function reporterSystemPrompt(): string {
  return [
    "You are the reporter step of an automated bug-report pipeline for a React application.",
    "Write a short prose summary and numbered reproduction steps for a developer reading this issue for the first time.",
    "CRITICAL RULE: every step must cite the exact timeline line number (from the numbered list you're given) of the breadcrumb, network call, or trigger entry it describes.",
    "You MUST NOT invent a step that isn't backed by one of those timeline lines — inventing a step the user didn't actually take is a critical failure of this pipeline.",
    "Do not cite console-log lines as steps; console output is context, not a user action.",
    "Respond with ONLY a JSON object matching the required schema. No prose outside the JSON."
  ].join("\n");
}

export function reporterUserPrompt(input: ReporterPromptInput): string {
  const timelineText = input.timeline
    .map((line) => `${line.line}. [${line.kind}] ${line.text}`)
    .join("\n");

  return [
    "## Timeline",
    timelineText,
    "",
    'Return JSON: { "summary": "<1-3 sentences>", "steps": [{ "step": 1, "description": "...", "timelineLine": <line number> }, ...] }'
  ].join("\n");
}
