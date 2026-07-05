# Ingest service

`apps/ingest` is the API boundary between the browser/agent/studio world and the persistent backend. It owns report ingestion, heartbeat ingestion, project lookup, storage writes, and several project-scoped operational helpers.

## Responsibilities

From `apps/ingest/package.json` and `apps/ingest/src/server.ts`, the service:

- serves Fastify on port 4000 in development;
- validates request/response payloads with shared Zod schemas;
- applies CORS and project-scoped rate limiting;
- registers report, internal, and heartbeat routes;
- runs an orphan sweep timer for unfinished reports.

## Core routes

The source tree currently exposes three route groups:

- `src/routes/reports.ts` — report creation, blob upload, completion, and related report lifecycle behavior
- `src/routes/internal.ts` — internal APIs used by the agent and studio
- `src/routes/heartbeat.ts` — lightweight session pings used for fix verification

The heartbeat route is intentionally content-free: it only records `projectId` and `appVersion`, and is used as a denominator for the verification loop.

## Database model

`apps/ingest/src/db/schema.ts` is the canonical schema definition for the backend. The important tables are:

- `projects` — API key and project-level verification settings
- `reports` — report metadata and replay references
- `issues` — deduped issue clusters and pipeline outputs
- `issue_reports` — report-to-issue attachment table
- `heartbeats` — clean session traffic for verification
- `trace_events` — agent execution trace records
- `magic_links` / `studio_sessions` — studio auth state

The schema also records issue state transitions such as `open`, `triaged`, `fix_pending`, `verified_fixed`, and `reopened`.

## Verification support

`apps/ingest/src/db/verificationQueries.ts` is shared with the agent’s verification loop. It counts qualifying sessions by combining heartbeats and reports, filtered by project, app version, and time window. This keeps the verification rule aligned between ingest and agent code.

## Auth and access control

`apps/ingest/src/auth.ts` holds the project-key gate used by client uploads and heartbeat pings. Project API keys are stored in the `projects` table and are used to authorize report traffic.

## Operational scripts

The package scripts show the service’s operational tasks:

- `db:generate`
- `db:migrate`
- `db:seed`
- `sweep:orphans`

## Change guidance for future agents

When modifying ingest:

1. check the request schemas in `packages/shared` first;
2. keep the project key and rate-limit behavior aligned with report/heartbeat traffic;
3. update the schema and migration together when introducing new persisted fields;
4. confirm the agent’s verification query still matches the ingest-side data model.

Source references: `/apps/ingest/src/server.ts`, `/apps/ingest/src/routes/heartbeat.ts`, `/apps/ingest/src/db/schema.ts`, `/apps/ingest/src/db/verificationQueries.ts`, `/apps/ingest/package.json`.