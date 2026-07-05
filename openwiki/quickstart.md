# OpenWiki quickstart

DebugPilot is a consent-based bug capture and AI triage platform for React apps. The product loop is:

1. The browser SDK captures a rolling in-memory buffer of replay, network, console, and breadcrumb data.
2. On a trigger, the SDK freezes the buffer and asks for explicit consent.
3. If consent is granted, the report is uploaded in two phases to ingest.
4. The agent deduplicates and enriches the report, writes repro steps, generates a Playwright script skeleton, and routes the issue.
5. Studio lets a human inspect issues, mark fixes, and watch verification progress.
6. Verification sweeps later watch real traffic and heartbeats to confirm a fix actually shipped.

## Start here

- [Architecture overview](architecture.md)
- [SDK and masking](sdk.md)
- [Ingest service](backend/ingest.md)
- [Agent pipeline](backend/agent.md)
- [Studio dashboard](studio.md)
- [Shared schemas and masking engine](shared-and-masking.md)
- [Testing and operations](testing-and-ops.md)

## What lives where

- `packages/sdk` — React browser SDK (`@debugpilot/react`)
- `packages/masking` — client-side masking engine used by the SDK
- `packages/shared` — shared wire schemas, enums, and product defaults
- `packages/playwright-gen` — deterministic Playwright skeleton generator
- `apps/ingest` — Fastify API, report ingestion, heartbeat ingestion, DB access
- `apps/agent` — BullMQ worker and LangGraph pipeline
- `apps/studio` — Next.js dashboard for issues, replay, settings, and verification
- `apps/demo` — instrumented demo app used for testing the product loop
- `e2e/` — Playwright tests that exercise the full flow
- `infra/docker-compose.yml` — local Postgres, Redis, and MinIO

## Repository signals

The current source and recent commits show a product that has moved through these major phases:

- Phase 0: monorepo scaffold, shared schemas, ingest, demo, and dashboard skeleton
- Phase 1: SDK core buffer, capture, and triggers
- Phase 2: masking engine and SDK wiring
- Phase 3: consent and upload flow, plus local infra
- Phase 4: agent pipeline for dedup/enrich/triage/report/scriptgen/router
- Phase 5: studio dashboard and auth
- Later work added heartbeat-based verification and replay/issue workflow refinements

Recent commits are especially useful when you need to understand why a file exists rather than just what it does:

- `f6dd0a3` added heartbeat tracking for verification
- `b7135a2` introduced the main agent pipeline
- `fa701f0` added consent and upload behavior
- `e525718` added the masking engine
- `cf88b6b` added the SDK core buffer and capture stack

## Runtime expectations

- Node 20+ and pnpm are required.
- Docker is required for the local backing services.
- `OPENAI_API_KEY` is required for the agent in development.
- `apps/ingest` serves the API and writes metadata to Postgres and replay blobs to S3-compatible storage.
- `apps/agent` is a worker; it has no public HTTP surface.
- `apps/studio` is the human dashboard and uses email magic-link auth.

## Local bootstrap

From the repository root:

```bash
pnpm i
docker compose -f infra/docker-compose.yml up -d
pnpm db:migrate
pnpm --filter @debugpilot/ingest db:seed
```

Then start the workspace with:

```bash
pnpm dev
```

Helpful URLs while developing:

- `http://localhost:5173` — demo app
- `http://localhost:4000` — ingest API
- `http://localhost:3100` — studio

## Canonical references

- Root README: `/README.md`
- Working agreements and product rules: `/CLAUDE.md`
- Phase plan: `/PLAN.md`
- SDK-specific docs: `/packages/sdk/README.md`
