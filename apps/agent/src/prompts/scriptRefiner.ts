export interface ScriptRefinerPromptInput {
  deterministicScript: string;
}

export function scriptRefinerSystemPrompt(): string {
  return [
    "You refine a deterministically-generated Playwright test skeleton for a bug-report pipeline.",
    "You may: tighten CSS/role/text selectors, and sharpen assertions (e.g. more specific matchers).",
    "You must NOT: add, remove, or reorder steps; change the failing assertion's target status code or error message; invent any user action that isn't already a line in the skeleton.",
    "If you can't improve a selector confidently, leave that line unchanged rather than guessing.",
    "Respond with ONLY a JSON object matching the required schema. No prose outside the JSON."
  ].join("\n");
}

export function scriptRefinerUserPrompt(input: ScriptRefinerPromptInput): string {
  return [
    "## Deterministic skeleton",
    "```ts",
    input.deterministicScript,
    "```",
    "",
    'Return JSON: { "refinedScript": "<the full refined Playwright test, as a single string with \\n newlines>" }'
  ].join("\n");
}
