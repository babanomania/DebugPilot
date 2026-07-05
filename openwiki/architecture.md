# Architecture overview

DebugPilot is a small monorepo with a clear runtime split:

- **Browser SDK** (`packages/sdk`) captures and freezes user activity in memory.
- **Masking engine** (`packages/masking`) redacts sensitive data before anything leaves the browser.
- **Ingest API** (`apps/ingest`) validates reports, stores metadata and blobs, and serves project/report APIs.
- **Agent worker** (`apps/agent`) deduplicates, enriches, triages, and verifies reports.
- **Studio** (`apps/studio`) is the human-facing dashboard for issues and project administration.
- **Demo app** (`apps/demo`) is a seeded app used to exercise the full bug-report loop.

## End-to-end flow

1. The SDK keeps a rolling buffer of replay events, network requests, console logs, and breadcrumbs.
2. When a trigger fires, the buffer is frozen into a pending report.
3. Consent determines whether the report is discarded, uploaded with replay, or uploaded metadata-only.
4. Ingest persists the report and replay blob separately and enqueues work for the agent.
5. The agent groups reports by root-cause signature, adds timeline context, classifies severity/layer, writes repro prose, and generates a Playwright skeleton.
6. Studio presents the issue cluster, associated reports, replay, and verification state.
7. A verification sweep later uses heartbeats plus error traffic to decide whether a fix is truly verified.

## Runtime boundaries

### Browser

The browser boundary is intentionally privacy-first:

- masking happens before data enters the buffer;
- replay capture is lazy-loaded;
- upload is two-phase so metadata can land even if the blob upload fails;
- the SDK ignores its own ingest traffic so heartbeats and uploads do not contaminate the user timeline.

### Ingest service

`apps/ingest/src/server.ts` registers report, internal, and heartbeat routes, applies per-project rate limiting, and runs an orphan-sweep timer. The service uses Fastify, Zod type-provider integration, Postgres via Drizzle, and S3-compatible blob storage.

### Agent worker

`apps/agent/src/index.ts` starts a worker and a verification sweep timer. The worker is a BullMQ consumer, while verification is also exposed as a standalone script for direct execution. The agent depends on shared schemas and on ingest’s verification query helper rather than re-implementing those rules.

### Studio

Studio is a Next.js App Router app. It redirects authenticated users to the first project’s issue list, and its API routes mutate project settings, auth state, issue state, and replay access.

## Primary data objects

The shared and ingest schemas model the product around a few central entities:

- `projects` — API key, project settings, and verification thresholds
- `reports` — uploaded session reports and replay pointers
- `issues` — deduped clusters and agent outputs
- `issue_reports` — many-to-one attachment between reports and issues
- `heartbeats` — content-free traffic counts used for verification
- `magic_links` / `studio_sessions` — studio auth state
- `trace_events` — agent execution traces

See [Ingest service](backend/ingest.md) and [Shared schemas and masking engine](shared-and-masking.md) for the canonical field-level details.

## Change guidance for future agents

When changing the architecture, start with the contracts that cross runtime boundaries:

- shared request/response schemas in `packages/shared`
- masking behavior in `packages/masking`
- upload behavior in `packages/sdk`
- ingest validation and persistence in `apps/ingest`
- agent pipeline state transitions in `apps/agent`

If a change touches the verification loop, check both the heartbeat route in ingest and the sweep logic in the agent.

Source references: `/README.md`, `/CLAUDE.md`, `/apps/ingest/src/server.ts`, `/apps/agent/src/index.ts`, `/packages/shared/src/index.ts`.