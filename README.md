# DebugPilot

![DebugPilot architecture](marketing/hero.png)

**The bug report that has its life together.** Consent-based bug capture and AI triage for React apps — it records what actually happened (with the user's permission), writes its own repro steps, drafts its own regression test, and refuses to call anything "fixed" until production agrees.

You know the ticket. Title: "Broken 🙃". Description: a screenshot of a screenshot. Steps to reproduce: "idk, it just happens sometimes." Three Slack threads and one stand-up later, someone finally reproduces it, ships a fix, closes the ticket — and it quietly breaks again two weeks later, because nobody was watching.

DebugPilot exists so that never happens to you again.

| Without DebugPilot | With DebugPilot |
|---|---|
| "it's broken" + a screenshot of a screenshot | A masked replay of the exact session, with network calls and console output lined up on one timeline |
| Steps to reproduce: ??? | Numbered, human-readable repro steps derived from what the user actually did — never invented |
| You'll write the regression test. Eventually. Probably. | A Playwright script generated from the user's real clicks, failing assertion included |
| Severity: whoever shouts loudest in Slack | Severity scored by blast radius: distinct users hit, conversion-critical routes, growth rate |
| Close the ticket. Hope. | The issue stays open until real production traffic on the fixed version proves the bug is gone — and reopens itself, with evidence attached, if it isn't |
| Record everyone, always; let legal find out later | No session data leaves the browser without an explicit, per-incident "yes" from the user |

## The demo, in 23 seconds

https://github.com/babanomania/DebugPilot/raw/main/marketing/product-demo.mp4

*Worst bug ticket ever → user consents → repro steps and a Playwright test write themselves → the fix verifies itself in production.* ([marketing/product-demo.mp4](marketing/product-demo.mp4))

```
"Something went wrong — share the last 2 minutes with the dev team?"
                              │
                    consent (explicit, per-incident)
                              │
                              ▼
              masked replay + timeline + repro steps
                              │
                              ▼
        dev marks it fixed in v1.1.0 → DebugPilot watches
        real traffic on v1.1.0 → auto-verifies or reopens
```

## How it works (the short version)

Session replay tools already exist. Most of them work by recording everything, from everyone, all the time — and hoping the privacy policy covers it. DebugPilot flips the model: a lightweight React SDK (**8.68 kB** brotlied — your analytics script should be so lucky) keeps a rolling buffer of the last two minutes of DOM mutations (via [rrweb](https://github.com/rrweb-io/rrweb)), network activity, console output, and semantic user actions — entirely in the browser's memory, masked *as it's captured*, going nowhere. When something breaks — an API 5xx, an unhandled exception, an error boundary — the buffer freezes and the user gets asked. Decline: discarded, end of story. Accept: an AI agent pipeline dedupes the report against known issues by root-cause signature, writes the repro steps, drafts the Playwright script, scores the severity, and pings Slack.

Then comes the part everyone else skips. Mark the issue fixed in v1.1.0, and DebugPilot watches real traffic on v1.1.0: enough clean sessions over enough time, and the issue closes itself as **verified fixed**. A single recurrence, and it reopens itself with a regression flag and the offending session attached. Your issue tracker stops being a mutual-trust exercise.

## Non-negotiable principles

- **Privacy first, always.** Masking happens client-side, at serialization time — before anything enters the buffer. The backend can assume everything it receives is already safe.
- **Consent is the gate.** No replay, network, or console data leaves the browser without an explicit user action (or a documented "silent" mode that uploads error metadata only, never a replay).
- **SDK size is a feature.** Core bundle target: < 30 kB gzipped (rrweb's record module is lazy-loaded and excluded). Currently **8.68 kB brotli** — see [`packages/sdk/README.md`](packages/sdk/README.md#bundle-size) for the real numbers.
- **One perfect artifact.** v1 does one thing well: masked replay + prose repro steps + a Playwright skeleton for API errors. No dashboards-for-everything.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        SDK["@debugpilot/react\n(rolling buffer, masking, consent UI)"]
    end

    subgraph Backend
        Ingest["apps/ingest\nFastify · Postgres · S3/MinIO"]
        Queue[["Redis / BullMQ\ntriage queue"]]
        Agent["apps/agent\nLangGraph JS pipeline\ndedup → enrich → triage → report → scriptgen → router"]
        Studio["apps/studio\nNext.js dashboard\nissues · replay viewer · verification"]
    end

    SDK -- "consented upload\n(masked replay + metadata)" --> Ingest
    Ingest -- enqueue --> Queue
    Queue --> Agent
    Agent -- "issue + repro steps\n+ Playwright script" --> Ingest
    Agent -- "Slack notification" --> Slack(("Slack"))
    Studio -- reads --> Ingest
    Studio -- "mark fixed(version)" --> Ingest
    Agent -- "verification cron\nwatches sessions ≥ fixVersion" --> Ingest
```

Core loop, end to end:

1. **Capture** — `packages/sdk` buffers rrweb events + network/console/breadcrumb entries in memory, masked as they're written (`packages/masking`).
2. **Consent** — an error trigger (HTTP 5xx, unhandled exception, error boundary, or a manual `reportBug()` call) freezes the buffer and shows a consent prompt. Decline discards it; accept uploads it.
3. **Ingest** — `apps/ingest` (Fastify) validates against the shared wire schema (`packages/shared`), stores metadata in Postgres and the replay blob in S3/MinIO, and enqueues a triage job.
4. **Triage** — `apps/agent` runs a LangGraph JS pipeline: dedupe by root-cause signature → enrich (align breadcrumbs/network/trigger on one timeline) → triage (layer + severity, LLM) → write prose repro steps (LLM, grounded only in real breadcrumbs) → generate a deterministic Playwright skeleton and refine it (LLM) → route to Slack.
5. **Verify** — once a dev marks an issue `fix_pending(version)`, a cron in `apps/agent` watches real traffic (error reports *and* content-free heartbeat pings) on `appVersion ≥ fixVersion`. Enough clean sessions over enough time → `verified_fixed`. Any recurrence → `reopened`, with a regression flag and evidence attached.

## Monorepo layout

```
debugpilot/
├── packages/
│   ├── sdk/            @debugpilot/react   — the browser SDK
│   ├── masking/         @debugpilot/masking — pure masking engine (DOM-free core)
│   ├── shared/          @debugpilot/shared  — zod schemas, wire protocol, single source of truth
│   └── playwright-gen/  @debugpilot/playwright-gen — breadcrumbs → Playwright skeleton
├── apps/
│   ├── ingest/          @debugpilot/ingest — Fastify ingest + API service
│   ├── agent/           @debugpilot/agent  — LangGraph JS triage pipeline (BullMQ worker)
│   ├── studio/          @debugpilot/studio — Next.js dashboard
│   └── demo/            @debugpilot/demo   — instrumented insurance-quote demo app with seeded bugs
├── infra/docker-compose.yml   — postgres, redis, minio for local dev
└── e2e/                 — Playwright tests across demo → ingest → agent → studio
```

## Quickstart

Requires Node ≥ 20, pnpm, and Docker. From `git clone` to watching a bug file itself: about ten minutes, most of which is `pnpm i`.

```bash
pnpm i
docker compose -f infra/docker-compose.yml up -d   # postgres, redis, minio
pnpm db:migrate
pnpm --filter @debugpilot/ingest db:seed           # seeds a demo project + API key
```

Set `OPENAI_API_KEY` for `apps/agent` (see [`.env.example`](.env.example) for every other var — all have local defaults):

```bash
echo "OPENAI_API_KEY=sk-..." >> apps/agent/.env
```

Then start everything:

```bash
pnpm dev
```

This brings up:

| Service | URL | What it's for |
|---|---|---|
| `apps/demo` | http://localhost:5173 | The instrumented insurance-quote flow. Try `?bug=500`, `?bug=timeout`, `?bug=crash`, or `?v=1.1.0` to simulate a fixed deployment. |
| `apps/ingest` | http://localhost:4000 | Report/heartbeat ingestion API. |
| `apps/studio` | http://localhost:3100 | The dashboard. Sign in with any email — the magic link is console-logged in dev. |

Trigger a bug in the demo app (`?bug=500`), accept the consent prompt, and within a few seconds an issue with a masked replay, prose repro steps, and a Playwright script skeleton shows up in studio.

**Want to see the whole lifecycle at once** — a freshly-triaged issue, one mid-verification, and one that closed itself via the real cron — without manually triggering and waiting on each one? Run the seed script (needs `apps/agent`'s `OPENAI_API_KEY` set, and `apps/ingest`'s `db:seed` run first):

```bash
pnpm --filter @debugpilot/agent seed:demo
```

Safe to re-run any time; it reuses the same three issues instead of creating duplicates.

## Commands

```bash
pnpm dev                     # turbo: ingest + agent + studio + demo
pnpm dev:demo                # just the instrumented demo app
pnpm db:migrate              # drizzle migrations (apps/ingest)
pnpm test                    # vitest across the workspace
pnpm test:masking            # masking suite with coverage gate (≥ 95% lines)
pnpm e2e                     # playwright e2e (requires `pnpm dev` running)
pnpm build                   # turbo build all
pnpm size                    # size-limit check on packages/sdk
```

## Self-hosting

DebugPilot has no hosted/SaaS dependency — `infra/docker-compose.yml` is the entire backing-service footprint (Postgres, Redis, MinIO as an S3-compatible blob store). To run it somewhere other than local dev:

1. Point `infra/docker-compose.yml`'s three services at persistent volumes/managed equivalents (RDS/Cloud SQL for Postgres, ElastiCache/Memorystore for Redis, S3 itself instead of MinIO — `apps/ingest`'s `S3_ENDPOINT`/`S3_REGION`/`S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY`/`S3_BUCKET` env vars work against real AWS S3 unchanged, since it's the same API MinIO emulates).
2. Deploy `apps/ingest`, `apps/agent`, and `apps/studio` as three separate long-running Node processes (`pnpm build` then `node dist/...`/`next start` per app — see each app's `package.json` `start` script). `apps/agent` is a BullMQ worker with no HTTP surface; it doesn't need a public URL, only network access to Redis/Postgres and the ingest service's internal API.
3. Set every var in [`.env.example`](.env.example) for `apps/ingest`, plus `apps/agent`'s `OPENAI_API_KEY`/`DP_MODEL`/`SLACK_WEBHOOK_URL`, plus `apps/studio`'s `INGEST_BASE_URL`/`STUDIO_BASE_URL`. `INTERNAL_API_KEY` is a single shared secret between `apps/ingest`, `apps/agent`, and `apps/studio` — generate a real random value for it in any non-local deployment (the `dev-internal-key-change-me` fallback exists purely so local dev works with zero config).
4. Point the SDK's `endpoint` prop at your `apps/ingest` deployment's public URL, and rotate the per-project API key from studio's project settings page if it's ever exposed.

There's no telemetry, license server, or external call-home — the whole system runs on infrastructure you control. If you ever catch DebugPilot phoning home, that's a bug: file it with a replay.

## Docs

- [`packages/sdk/README.md`](packages/sdk/README.md) — SDK install, provider options, masking guide, framework notes.
- [`CLAUDE.md`](CLAUDE.md) — architecture decisions, wire protocol, agent pipeline design, and working agreements for this codebase.
- [`PLAN.md`](PLAN.md) — phase-by-phase build plan and status.
