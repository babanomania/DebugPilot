# CLAUDE.md — DebugPilot

This file is the persistent context for Claude Code working on DebugPilot. Read it fully before making changes. When architecture decisions here conflict with something you'd prefer, follow this file and raise the disagreement in your summary rather than silently diverging.

---

## OpenWiki

This repository has documentation located in the /openwiki directory.

Start here:
- [OpenWiki quickstart](openwiki/quickstart.md)

OpenWiki includes repository overview, architecture notes, workflows, domain concepts, operations, integrations, testing guidance, and source maps.

When working in this repository, read the OpenWiki quickstart first, then follow its links to the relevant architecture, workflow, domain, operation, and testing notes.

---

## 1. What DebugPilot is

DebugPilot is a **consent-based bug capture and AI triage platform** for React applications.

The elevator pitch: *"The user-consented bug report that writes its own repro steps and verifies its own fix."*

Core loop:

1. A lightweight React SDK keeps a **rolling in-memory buffer** of DOM mutations (rrweb events), network activity, console logs, and semantic user actions. Nothing leaves the browser.
2. When an API error (or unhandled exception) occurs, the buffer is **frozen** and the user is shown a consent prompt: "Something went wrong — share the last 2 minutes with the dev team?"
3. On consent, the buffered session (already **masked client-side**) is compressed and uploaded. On decline, it is discarded.
4. The backend ingests the report, and an **AI agent pipeline** deduplicates by root cause, writes human-readable repro steps, generates a Playwright script skeleton, classifies the failure layer, and scores severity by blast radius.
5. When a dev marks an issue as fixed in version X, DebugPilot **watches sessions on ≥ X** for the same error signature and auto-transitions the issue to Verified Fixed — or reopens it with evidence.

### Non-negotiable product principles

- **Privacy first, always.** Masking happens at serialization time in the browser. Raw sensitive data must never reach the backend under any code path. If a change could leak unmasked data, stop and flag it.
- **Consent is the gate.** No session data is uploaded without an explicit user action (or the app being configured in documented "silent technical-context" mode, which uploads *no replay*, only error metadata).
- **SDK bundle size is a feature.** Target < 30 kB gzipped for the core SDK (excluding the rrweb record module, which is lazy-loaded). Every dependency added to `packages/sdk` must be justified in the PR description.
- **One perfect artifact.** v1 optimizes for a single flawless output: masked replay + prose repro steps + Playwright skeleton for API errors. Resist scope creep toward dashboards-for-everything.

---

## 2. Monorepo layout

pnpm workspaces + Turborepo. TypeScript everywhere (strict mode).

```
debugpilot/
├── CLAUDE.md
├── PLAN.md
├── package.json                 # workspace root, scripts via turbo
├── turbo.json
├── pnpm-workspace.yaml
├── packages/
│   ├── sdk/                     # @debugpilot/react — the browser SDK
│   ├── masking/                 # @debugpilot/masking — pure masking engine (no DOM deps where possible)
│   ├── shared/                  # @debugpilot/shared — zod schemas, event types, wire protocol
│   └── playwright-gen/          # @debugpilot/playwright-gen — breadcrumbs → Playwright skeleton
├── apps/
│   ├── ingest/                  # Fastify ingest + API service
│   ├── agent/                   # LangGraph JS triage pipeline (queue worker)
│   ├── studio/                  # Next.js dashboard (issues, replay viewer, verification states)
│   └── demo/                    # Vite React app instrumented with the SDK; includes a buggy mock API
├── infra/
│   └── docker-compose.yml      # postgres, redis, minio for local dev
└── e2e/                         # Playwright tests across demo → ingest → agent → studio
```

### Package boundaries (enforced)

- `packages/sdk` may depend on `masking` and `shared`. It must NOT import from `apps/*`.
- `packages/masking` is pure TypeScript with no React/DOM globals in its core (DOM adapters live in a `dom/` subfolder). This keeps it unit-testable and leaves the door open for a future Rust/WASM port.
- `packages/shared` is the single source of truth for wire types. Both `sdk` and `apps/ingest` validate against the same zod schemas. Never define a payload shape in two places.
- `apps/agent` never touches raw session blobs directly from storage without going through the ingest service's signed-URL API.

---

## 3. Tech stack & key decisions

| Area | Choice | Notes |
|---|---|---|
| Language | TypeScript strict, ESM only | No CommonJS output except SDK's legacy build |
| SDK recording | `rrweb` (record only), lazy-loaded | Record module dynamically imported on init |
| SDK bundling | tsup | ESM + CJS + `.d.ts`; size-limit CI check at 30 kB core |
| Buffer | Circular buffer of rrweb events + ring of network/console/breadcrumb entries, default 120 s / 5 MB cap | Memory-bounded; drop oldest full snapshot boundary first |
| Compression | `fflate` gzip in a Web Worker before upload | Never compress on main thread |
| Backend | Fastify + zod type-provider | |
| DB | Postgres 16 via Drizzle ORM | Migrations in `apps/ingest/drizzle/` |
| Object storage | S3 API (MinIO locally) | Session blobs; DB stores metadata + pointers only |
| Queue | BullMQ on Redis | `triage` queue: ingest → agent |
| Agent | LangGraph JS, OpenAI API (`gpt-4o` via env `DP_MODEL`) | Model id is config, never hardcoded in node logic. Switched from Anthropic 2026-07-04 at user request. |
| Dashboard | Next.js (App Router) + Tailwind | Replay via `rrweb-player` |
| Auth (v1) | Project API keys (SDK) + email magic-link (studio) | JWT/JWKS pluggability deferred, mirror Alpona's auth interface shape |
| Tests | Vitest (unit), Playwright (e2e) | Masking engine requires ≥ 95% line coverage |

### Decisions already made — do not relitigate in code

- **rrweb over video/canvas capture.** DOM serialization is smaller, maskable, and searchable.
- **Rolling buffer + consent-on-error**, not always-on recording. This is the product.
- **Masking client-side at serialization time.** The backend must be able to run with the assumption that everything it receives is already safe.
- **Dedup key = root-cause signature**, not stack-trace hash. See §6.
- **Playwright skeleton generation is deterministic** (template from breadcrumbs); the LLM only *refines* selectors/assertions and writes prose. Never let the LLM invent steps not present in breadcrumbs.

---

## 4. The SDK public API (stable surface — changes need explicit approval)

```tsx
import { DebugPilotProvider, useDebugPilot } from "@debugpilot/react";

<DebugPilotProvider
  projectKey="dp_live_xxx"
  endpoint="https://ingest.example.com"
  bufferSeconds={120}
  capture={{ network: true, console: true, replay: true }}
  masking={{
    mode: "smart",                 // "smart" | "strict" | "off" (off = structure only in strict envs? NO — off disables extra heuristics, defaults still apply)
    maskSelectors: ["[data-dp-mask]"],
    allowSelectors: ["[data-dp-allow]"],
    patterns: "in",                // region pack: adds aadhaar/PAN/IFSC heuristics
  }}
  consent={{
    mode: "prompt",                // "prompt" | "silent" | "manual"
    promptComponent: MyPrompt,     // optional custom UI
  }}
  errorTriggers={{
    httpStatuses: [500, 502, 503, 504],
    networkFailures: true,
    unhandledExceptions: true,
    errorBoundaries: true,
  }}
  onReportCreated={(reportId) => {}}
>
  <App />
</DebugPilotProvider>
```

Hook surface:

```ts
const { reportBug, addBreadcrumb, setUser, pause, resume } = useDebugPilot();
```

- `reportBug(note?)` — manual trigger, same consent + upload path.
- `addBreadcrumb(label, data?)` — semantic action, e.g. `addBreadcrumb("Submitted claim", { policyId })`. Data passes through masking patterns too.
- `setUser({ id, cohort })` — pseudonymous ids only; the SDK must refuse (dev-warn and drop) keys named email/name/phone unless `allowPII: true` is set explicitly.

Password inputs are masked unconditionally. There is no configuration that disables password masking. Same for `input[autocomplete="cc-number"]` and friends.

---

## 5. Wire protocol (owned by `packages/shared`)

A **Report** upload consists of:

```ts
{
  reportId: uuid,
  projectKey: string,
  sdkVersion: string,
  appVersion?: string,          // from provider config
  createdAt: iso8601,
  consent: { mode: "prompt" | "manual", grantedAt: iso8601 },
  trigger: ErrorTrigger,        // discriminated union: http | exception | boundary | manual
  environment: { ua, viewport, locale, timezone, connection? },
  user?: { id, cohort },
  breadcrumbs: Breadcrumb[],    // semantic actions with monotonic timestamps
  network: NetworkEntry[],      // sanitized; bodies truncated at 16 kB, masked
  console: ConsoleEntry[],
  state?: StateSnapshot[],      // opt-in redux/zustand/react-query snapshots, masked
  replayBlobRef: null,          // replay uploaded separately as compressed blob; ingest links them
}
```

Replay blob = gzipped JSON array of rrweb events, uploaded via pre-signed PUT obtained from ingest (`POST /v1/reports` returns `{ reportId, replayUploadUrl }`). Two-phase so metadata lands even if the blob upload fails.

---

## 6. Root-cause signature (dedup)

```
signature = hash(
  trigger.kind,
  normalizedEndpoint,      // /policy/123 → /policy/:id (path params normalized)
  httpStatus | errorName,
  topAppFrame,             // first stack frame inside app code, not node_modules
  semanticActionHead       // last 3 breadcrumb labels before trigger
)
```

Issues are clusters of reports sharing a signature. New report → existing open issue: attach. New report → issue in `verified_fixed` or `fixed_pending` on appVersion ≥ fixVersion: **reopen** with a `regression` flag.

Issue states: `open → triaged → fix_pending(version) → verified_fixed | reopened`.

Verification rule (v1, keep simple): `fix_pending` transitions to `verified_fixed` when the project has seen ≥ N sessions (default 50, configurable) on appVersion ≥ fixVersion over ≥ 72h with zero matching signatures; a cron in `apps/agent` evaluates this.

---

## 7. Agent pipeline (apps/agent)

LangGraph JS graph, one run per ingested report. Nodes:

1. **Deduper** — compute signature (pure code, no LLM), attach-or-create issue.
2. **Enricher** — pull replay blob via signed URL, extract event stats, align breadcrumbs ↔ network waterfall ↔ trigger on a single timeline.
3. **Triager** (LLM) — classify layer: `frontend | backend | third_party | user_env`; severity from blast radius (distinct users, conversion-critical route list from project config, growth rate). Output MUST validate against `TriageSchema` (zod); on validation failure retry once with the error, then fall back to `unclassified`.
4. **Reporter** (LLM) — prose summary + numbered repro steps derived ONLY from breadcrumbs/network timeline. Prompt includes the instruction that inventing steps is a critical failure.
5. **ScriptGen** — deterministic Playwright skeleton from breadcrumbs (in `packages/playwright-gen`), then one LLM pass to refine selectors and add the failing assertion. Both raw skeleton and refined script stored; studio shows refined with a "deterministic version" toggle.
6. **Router** — webhook fan-out (Slack/Linear/Jira payloads defined in shared; v1 ships Slack only).

Agent conventions:

- Every LLM node: structured output via zod schema, `temperature ≤ 0.3`, model id from env.
- Never send raw replay events to the LLM. Send the derived timeline summary. (Cost + privacy.)
- All prompts live in `apps/agent/src/prompts/*.ts` as exported template functions — never inline strings in node logic.
- Each node emits a `TraceEvent` row for observability; the studio issue page shows the pipeline trace.

---

## 8. Masking engine rules (packages/masking)

- Runs against rrweb's `maskTextFn` / `maskInputFn` hooks and against network bodies/breadcrumb data before buffering — **masking happens before data enters the buffer**, not at upload time.
- Built-in unconditional rules: password inputs, `autocomplete` payment fields, `type=email|tel` in strict mode.
- `smart` mode heuristics: attribute/label/name regexes for card numbers, CVV, SSN; `patterns: "in"` region pack adds Aadhaar (12-digit with Verhoeff check), PAN (`[A-Z]{5}[0-9]{4}[A-Z]`), IFSC, Indian mobile formats.
- Value-shape detection on free text: Luhn-valid 13–19 digit sequences, email shapes, JWT shapes (`eyJ` prefix base64 triplets) are masked even outside flagged fields.
- Masked output format: `●●●●` preserving length bucket (short/medium/long), never partial reveals by default.
- Every heuristic must have positive AND negative unit tests (e.g., a 12-digit order number that fails Verhoeff must NOT be masked as Aadhaar).

---

## 9. Commands

```bash
pnpm i                       # install
pnpm dev                     # turbo: infra check + ingest + agent + studio + demo
pnpm dev:demo                # just the instrumented demo app
docker compose -f infra/docker-compose.yml up -d
pnpm db:migrate              # drizzle migrations (apps/ingest)
pnpm test                    # vitest across workspace
pnpm test:masking            # masking suite with coverage gate
pnpm e2e                     # playwright e2e (requires pnpm dev running)
pnpm build                   # turbo build all
pnpm size                    # size-limit check on packages/sdk
```

---

## 10. Working agreements for Claude Code

- **Follow PLAN.md phases in order.** Do not start a later phase's tasks early unless a current task is blocked; note blockages in the phase checklist.
- Update the checkboxes in PLAN.md as tasks complete. Keep it honest — a task is done when its acceptance criteria pass, not when the code compiles.
- Prefer small vertical slices that keep `pnpm dev` + the demo app working end-to-end over broad horizontal scaffolding.
- Any schema change touches `packages/shared` first, then consumers, with a migration if the DB is affected.
- No new runtime dependency in `packages/sdk` without a comment block in package.json explaining why and its gzipped cost.
- Security review triggers — stop and flag before proceeding if a change: sends data pre-consent, bypasses masking, logs request bodies server-side, or widens CORS/auth on ingest.
- Write tests alongside features, not as a cleanup phase. The masking engine and the deduper are the two highest-risk components; treat their tests as part of the feature.
- Demo app (`apps/demo`) is the living spec: an insurance-flavored form flow (quote → details → payment → submit) with seeded bugs behind flags (`?bug=500`, `?bug=timeout`, `?bug=crash`). Every new SDK capability must be demonstrable there.
