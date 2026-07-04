import type { SessionStats, TimelineLine } from "../pipeline/enricher.js";
import type { BlastRadiusResult } from "../pipeline/blastRadius.js";

export interface TriagerPromptInput {
  timeline: TimelineLine[];
  stats: SessionStats;
  blastRadius: BlastRadiusResult;
}

export function triagerSystemPrompt(): string {
  return [
    "You are the triage step of an automated bug-report pipeline for a React application.",
    "You classify a single clustered issue given a derived event timeline. You never see raw replay video/DOM events — only the summarized timeline below.",
    "Classify `layer` as one of: frontend, backend, third_party, user_env.",
    "Classify `severity` as one of: low, medium, high, critical, using blast radius (distinct affected users, whether the failing route is conversion-critical, and 24h growth rate) — not just the HTTP status code.",
    "Respond with ONLY a JSON object matching the required schema. No prose outside the JSON."
  ].join("\n");
}

export function triagerUserPrompt(input: TriagerPromptInput): string {
  const { timeline, stats, blastRadius } = input;

  const timelineText = timeline
    .map((line) => `${line.line}. [${line.kind}] ${line.text}`)
    .join("\n");

  const growthText = Number.isFinite(blastRadius.growthRatio)
    ? blastRadius.growthRatio.toFixed(2)
    : "new (no reports in the prior 24h)";

  return [
    "## Timeline",
    timelineText,
    "",
    "## Session stats",
    `- Breadcrumbs: ${stats.breadcrumbCount}`,
    `- Network calls: ${stats.networkCount} (${stats.networkFailureCount} failed)`,
    `- Console errors: ${stats.consoleErrorCount}`,
    `- Replay events captured: ${stats.replayEventCount ?? "none (no replay blob for this report)"}`,
    "",
    "## Blast radius (across all reports on this issue)",
    `- Distinct affected users: ${blastRadius.distinctUserCount}`,
    `- Total reports: ${blastRadius.totalReportCount}`,
    `- Reports in last 24h: ${blastRadius.last24hCount} (previous 24h: ${blastRadius.previous24hCount}, growth: ${growthText})`,
    `- Conversion-critical route: ${blastRadius.isConversionCriticalRoute ? "yes" : "no"}`,
    "",
    'Return JSON: { "layer": ..., "severity": ..., "reasoning": "<1-2 sentences>" }'
  ].join("\n");
}
