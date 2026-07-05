# Agent pipeline

`apps/agent` is the asynchronous intelligence layer. It runs as a BullMQ worker and periodically checks whether issues marked `fix_pending` have enough clean traffic to be verified fixed.

## Runtime shape

`apps/agent/src/index.ts` does two things at startup:

- starts the triage worker;
- starts a verification sweep interval.

The package also ships scripts for running live fixtures, seeding demo issues, and executing verification sweeps directly.

## Pipeline stages

The main pipeline lives under `apps/agent/src/pipeline/` and is intentionally split into stages:

- `deduper` — computes the root-cause signature and attaches the report to an existing issue or creates a new one
- `enricher` — aligns breadcrumbs, network, and trigger data onto a single timeline
- `triager` — classifies layer and severity with an LLM-backed structured output
- `reporter` — writes the human-readable repro summary and steps
- `scriptgen` — produces the deterministic Playwright skeleton and refines it
- `router` — sends notifications outward, currently Slack in v1
- `verification` — checks whether `fix_pending` issues have crossed the traffic/time threshold for `verified_fixed`

This pipeline is grounded in shared schema and repository comments rather than free-form LLM output.

## Verification loop

`apps/agent/src/pipeline/verification.ts` contains the loop that matters most for product correctness:

- it fetches only issues in `fix_pending` with a `fixVersion` and `fixPendingAt` timestamp;
- it counts clean traffic using ingest’s verification query helper;
- it compares the count and elapsed time against project-specific thresholds;
- it marks issues `verified_fixed` when the threshold is met;
- it sends a notification when verification succeeds.

This is the code path that closes the loop after a developer marks an issue fixed in Studio.

## Supporting scripts

The agent package includes scripts for the operational phases of the product:

- `agent:live` — run fixtures against live infrastructure
- `verify:fixes` — execute the verification sweep directly
- `seed:demo` — seed sample issues for demoing the dashboard

## Change guidance for future agents

If you change the pipeline, be careful about these contracts:

- `deduper` controls issue identity and regression reopening behavior;
- `verification` must stay aligned with ingest’s session-count query;
- `router` determines what notification payloads escape the system;
- any new LLM stage should continue to use structured output and repository-grounded data.

Source references: `/apps/agent/package.json`, `/apps/agent/src/index.ts`, `/apps/agent/src/pipeline/verification.ts`, `/apps/agent/src/scripts/runVerificationSweep.ts`, `/apps/agent/src/scripts/seedDemoIssues.ts`.