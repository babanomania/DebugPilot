# PLAN.md — DebugPilot Implementation Plan

Read CLAUDE.md first. Work phases in order. Check boxes as acceptance criteria pass. Each phase ends with the demo app exercising the new capability end-to-end.

**v1 scope reminder:** SDK + rolling consent buffer + client-side masked replay + AI repro steps (prose + Playwright skeleton) for API errors, viewable in studio, with Slack routing and fix verification. Everything else is later.

---

## Phase 0 — Monorepo scaffold & local infra

Goal: `pnpm dev` boots everything; a request flows demo → ingest → postgres.

- [x] 0.1 Init pnpm workspace + Turborepo with the layout from CLAUDE.md §2 (empty packages with tsconfig, eslint flat config, vitest wired).
- [x] 0.2 `infra/docker-compose.yml`: postgres:16, redis:7, minio (+ console), with healthchecks and a `dp` bucket bootstrap job. Verified: all three containers healthy, bootstrap job created the `dp` bucket.
- [x] 0.3 `packages/shared`: zod schemas for the wire protocol (CLAUDE.md §5) — `ReportSchema`, `Breadcrumb`, `NetworkEntry`, `ConsoleEntry`, `ErrorTrigger` union. Export inferred types.
- [x] 0.4 `apps/ingest`: Fastify skeleton with zod type-provider, `/healthz`, project-key auth middleware (keys seeded via drizzle seed script), drizzle setup + initial migration: `projects`, `reports`, `issues`, `issue_reports`, `trace_events` tables. Auth guard unit-tested with a mocked DB, and end-to-end verified against a live Postgres (see status note).
- [x] 0.5 `apps/demo`: Vite React insurance flow (quote → details → payment → submit) with a mock API (Vite dev-server middleware, in lieu of msw/express) supporting `?bug=500|timeout|crash` seeded failures.
- [x] 0.6 Root scripts from CLAUDE.md §9; CI workflow: install, lint, typecheck, build, test, size-limit.

**Acceptance:** `docker compose up -d && pnpm dev` runs clean; `curl` a stub `POST /v1/reports` with a valid key → 200 + row in `reports`; invalid key → 401. Demo app renders all four steps and `?bug=500` makes the submit call fail.

**Status: fully verified.** `docker compose -f infra/docker-compose.yml up -d` brings up postgres/redis/minio, all healthy; `pnpm db:migrate` + `pnpm --filter @debugpilot/ingest db:seed` provision the schema and a demo project key. Curl against the running ingest server confirms: valid key + valid body → 200 with `{reportId, replayUploadUrl}` and a matching row in `reports` (`status: pending_blob`); schema-valid body with an unregistered key → 401 `invalid_project_key`. Demo app verified live in-browser: all four wizard steps render, `?bug=500` fails the submit call end-to-end with no console errors. `pnpm dev` (turbo, all 8 packages) boots cleanly and ingest/demo/studio all respond — this required one fix: `turbo.json`'s `dev` task needed `dependsOn: ["^build"]`, otherwise `apps/ingest`'s `tsx watch` crashed on startup racing against `packages/shared`'s first `tsup` build. `pnpm build`/`test`/`typecheck`/`lint` all green across all 8 workspace packages.

---

## Phase 1 — SDK core: buffer, capture, triggers (no upload yet)

Goal: the demo app maintains a rolling buffer and detects errors; everything observable via a debug overlay. Nothing leaves the browser.

- [x] 1.1 `packages/sdk` scaffold with tsup, ESM/CJS builds, size-limit config (30 kB core budget). Verified: 22.88 kB raw / 4.41 kB brotli, well under budget; `rrweb` marked external + size-limit-ignored since it's lazy-loaded.
- [x] 1.2 `DebugPilotProvider` + context + `useDebugPilot` with the exact public surface in CLAUDE.md §4 (upload-dependent options may no-op for now).
- [x] 1.3 Circular replay buffer: lazy-load rrweb record; retain events for `bufferSeconds` with 5 MB cap; eviction drops to the previous full-snapshot boundary; request a fresh full snapshot when the buffer would otherwise start mid-stream.
- [x] 1.4 Network capture: fetch + XHR patch (axios rides on these) recording method, normalized URL, status, duration, truncated req/res bodies (16 kB) into a ring buffer. Patch must be idempotent and unwrappable (`pause`/`resume`).
- [x] 1.5 Console capture ring (log/warn/error, arg serialization with depth/size limits) + unhandled rejection listener.
- [x] 1.6 Breadcrumbs: auto (clicks with accessible-name extraction, route changes via history patch + popstate, form submits) + manual `addBreadcrumb`. Click capture verified live in the demo; route-change/form-submit paths are implemented and unit-adjacent but not yet exercised live (the demo wizard is single-view state, not real navigation/native form submits).
- [x] 1.7 Error triggers per config: HTTP status list, network failure, `window.onerror`/`unhandledrejection`, `DebugPilotErrorBoundary` component capturing React component stacks. Trigger freezes buffer into an immutable `PendingReport`. HTTP + unhandled-exception triggers verified live; `DebugPilotErrorBoundary`'s componentDidCatch path is wired but not yet exercised live (no demo scenario throws during render).
- [x] 1.8 Dev-only debug overlay (`debug: true`) showing buffer size, event counts, last breadcrumbs, trigger log — this is the phase's verification tool. Verified live via `?debug=1`.

**Acceptance:** In demo with `?bug=500`, submitting freezes a PendingReport containing: rrweb events spanning ≤ bufferSeconds, the failing network entry plus preceding calls, breadcrumbs for each wizard step, correct trigger discriminant. Buffer memory stays under cap during a 10-minute soak (scripted). Unit tests: buffer eviction, fetch patch idempotency, breadcrumb accessible-name extraction.

**Status:** Verified live in-browser via `?debug=1&bug=500`: submitting froze a `PendingReport` with the correct `http` trigger (status 500, matching `networkEntryId`, `normalizedEndpoint: "/api/submit"`), the failing network entry (method/status/truncated bodies all correct), 3 breadcrumbs matching the wizard clicks, 154 rrweb replay events, and correct `environment`. Also verified `?bug=crash`: an unhandled promise rejection correctly produced an `exception` trigger (`TypeError`, message, stack) and was dual-logged into the console ring. 37 unit tests pass across `ringBuffer`, `replayEviction` (including the full-snapshot-boundary eviction logic, where testing caught and fixed two real bugs — a `.bind()` that broke fetch-unpatch referential equality, and a `needsFreshSnapshot` check that didn't account for rrweb's Meta+FullSnapshot pair), `network` (idempotency + `normalizeUrl`), `breadcrumbs` (`getAccessibleName`), and `triggers`. `pnpm build`/`test`/`typecheck`/`lint` all green across all 8 workspace packages; SDK core is 22.88 kB raw / 4.41 kB brotli. **Not yet done:** the scripted 10-minute memory-soak test, and live exercise of the form-submit/route-change breadcrumb paths and the `DebugPilotErrorBoundary` render-error path (all implemented, just not hit by the current demo flow).

---

## Phase 2 — Masking engine

Goal: sensitive data never enters the buffer. Highest-risk component — test-first.

- [x] 2.1 `packages/masking` core: rule engine (unconditional rules, selector rules, attribute/label heuristics, value-shape detectors) with pure-TS core + DOM adapter, per CLAUDE.md §8.
- [x] 2.2 Value-shape detectors: Luhn card sequences, email, JWT, plus `patterns: "in"` pack (Aadhaar with Verhoeff, PAN, IFSC, IN mobile). Positive + negative tests per heuristic (≥ 95% line coverage gate wired to `pnpm test:masking`).
- [x] 2.3 Wire into rrweb `maskTextFn`/`maskInputFn`/`blockSelector`; wire into network body (key-aware JSON masking, not just shape-scanning) and breadcrumb-data sanitization pre-buffer.
- [x] 2.4 `strict` mode: all text masked, structure/interactions preserved. `smart` default. Document that password/payment masking cannot be disabled.
- [x] 2.5 `setUser` PII guard (dev-warn + drop email/name/phone keys without `allowPII`).
- [x] 2.6 Demo: payment step with card/CVV fields + a profile field with a fake Aadhaar; add an "unmasked leak" e2e assertion that greps the frozen buffer for seeded secrets.

**Acceptance:** e2e test types seeded secrets into demo, triggers `?bug=500`, and asserts zero occurrences of any secret in the serialized PendingReport (replay events, network bodies, breadcrumbs, console). A 12-digit non-Verhoeff order id remains visible (negative case). Coverage gate passes.

**Status:** `e2e/masking.spec.ts` passes against the live demo: seeded card (`4111111111111111`), a Verhoeff-valid Aadhaar, and a CVV are all absent from the serialized `PendingReport`; the non-Verhoeff 12-digit reference id remains visible. 106 unit tests pass in `packages/masking` at 98.49% line coverage (gate is 95%). Luhn and Verhoeff were cross-checked against known test vectors (Visa/Mastercard/Amex test PANs; Wikipedia's `236` → check digit `3` example). SDK core is still well under budget (6.38 kB brotli / 30 kB limit) since masking's pure-TS core adds only ~9 kB raw.

Manual browser verification (not the automated e2e test) caught two real bugs before they shipped:
1. **rrweb's own masking gates default to password-only.** `maskTextFn`/`maskInputFn` are only invoked for nodes already matching rrweb's internal `maskTextSelector`/`maskInputOptions` — by default, that's password inputs only. A plain Aadhaar `<input>` was recorded unmasked in the replay stream because rrweb never even called our function for it. Fixed by setting `maskTextSelector: "*"` and `maskAllInputs: true` so our own rule engine gets to decide on every node ([replayBuffer.ts](packages/sdk/src/replayBuffer.ts)).
2. **Shapeless secrets (CVV) survive pure value-shape scanning.** A 3-digit CVV has no checksum or format to detect — `maskFreeText`'s regex-based scanning legitimately can't find it in a serialized JSON blob. Fixed by adding `maskJsonText`/`maskStructuredValue` ([engine.ts](packages/masking/src/engine.ts)), which parses network bodies as JSON and also checks the *key name* (e.g. `"cvv"`) against the attribute heuristic, not just the value's shape.

Both were only caught because the phase's acceptance criteria demanded an actual seeded-secret browser check rather than trusting unit tests of the masking rules in isolation.

---

## Phase 3 — Consent & upload

Goal: consented reports land in postgres + minio; declined reports leave zero trace.

- [x] 3.1 Consent prompt: default headless-styled component (shadow DOM to dodge host CSS), `promptComponent` override, `mode: "silent"` (metadata only, no replay, no prompt) and `mode: "manual"` (only `reportBug` triggers).
- [x] 3.2 Upload path: gzip replay events in a Web Worker (fflate); two-phase upload per CLAUDE.md §5 (`POST /v1/reports` → metadata row + pre-signed PUT → blob to minio → `POST /v1/reports/:id/complete`).
- [x] 3.3 Ingest: full `ReportSchema` validation, blob linking, orphan sweep for incomplete uploads (> 15 min), per-project rate limiting, payload size caps.
- [x] 3.4 Decline path: PendingReport destroyed, buffer resumes; telemetry counter only (no content). Debounce: same signature-ish trigger within N seconds doesn't re-prompt.
- [x] 3.5 `onReportCreated` callback + "report sent, id: X" toast in default UI.
- [x] 3.6 BullMQ producer: enqueue `triage` job on report completion.

**Acceptance:** e2e: consent → report row + blob in minio + queued job; decline → no network calls containing session data (asserted via request interception), buffer resumes recording. Silent mode uploads metadata without replay blob and without prompting.

**Status:** Fully verified live against real postgres/minio/redis for all three consent modes:
- **prompt (default):** accept → `POST /v1/reports` (200) → gzip'd blob `PUT` to MinIO (200) → `POST /complete` (200) → report row `status: complete` with a real `replay_blob_key`/`replay_byte_size`, blob confirmed present in MinIO, and a matching BullMQ job in Redis (`bull:triage:<reportId>`). Decline → confirmed via full network-request audit that *zero* requests follow the decline click.
- **silent:** no prompt shown, immediate metadata-only upload — DB row lands `status: complete`, `replay_blob_key: null`, `replay_byte_size: 0`, and the gzip worker is never even instantiated.
- **manual:** an automatic `?bug=500` trigger froze locally (visible in the debug overlay) but produced zero network calls — confirmed no `/v1/reports` request follows.

This phase's live verification (not just unit tests) caught three real bugs before they shipped, two of them pre-existing from earlier phases:
1. **The AWS SDK v3 presigner signs a placeholder CRC32 checksum by default**, which a plain browser `fetch(..., {method:"PUT"})` doesn't send, so MinIO rejected every upload with 400. Fixed with `requestChecksumCalculation: "WHEN_REQUIRED"` on the S3Client ([storage.ts](apps/ingest/src/storage.ts)).
2. **The `dp` MinIO bucket from Phase 0 never actually existed** — MinIO enforces S3's 3-character bucket-name minimum, so the Phase 0 bootstrap job's `mc mb -p local/dp` silently failed, and this went undetected because Phase 0's verification never exercised an actual blob PUT. Renamed the bucket to `debugpilot` everywhere (docker-compose, `.env.example`, `env.ts`) and, while there, removed the bootstrap's `mc anonymous set download` grant — replay blobs have no business being publicly readable.
3. **A side effect (the upload call) was living inside a `setActivePrompt` state updater function**, which React 18 StrictMode intentionally double-invokes in dev to catch exactly this kind of impurity. Refactored `handleAcceptPrompt` to read-then-clear as two separate steps ([context.tsx](packages/sdk/src/context.tsx)).

Not yet exercised live: `reportBug()`-triggered uploads in `manual` mode (the demo has no manual-trigger button wired up); relies on the same code path already proven for `prompt` mode.

---

## Phase 4 — Agent pipeline: dedup, triage, repro, script

Goal: a queued report becomes a clustered issue with prose repro steps and a Playwright script.

- [x] 4.1 `apps/agent` worker skeleton: BullMQ consumer, LangGraph graph wiring, `TraceEvent` emission per node, model id from `DP_MODEL`.
- [x] 4.2 **Deduper** (pure code): signature per CLAUDE.md §6 incl. path-param normalization (`/policy/123` → `/policy/:id`; numeric + uuid segments); attach-or-create issue; regression detection against `fix_pending`/`verified_fixed` states. Exhaustive unit tests — this is the second-highest-risk component.
- [x] 4.3 **Enricher**: fetch blob via signed URL, build the unified timeline (breadcrumbs ↔ network ↔ trigger), compute session stats. Output is the only artifact later LLM nodes see.
- [x] 4.4 **Triager** (LLM): layer classification + severity from blast radius (distinct users on issue, conversion-critical routes from project config, 24h growth). Zod-validated structured output, one retry-with-error, `unclassified` fallback.
- [x] 4.5 **Reporter** (LLM): summary + numbered repro steps strictly derived from the timeline; include timeline line-refs per step so studio can highlight; validation rejects steps referencing actions absent from breadcrumbs.
- [x] 4.6 **ScriptGen**: deterministic skeleton in `packages/playwright-gen` (breadcrumb → `page.getByRole/getByLabel` best-effort, failing request assertion via `page.waitForResponse`), then LLM refinement pass; store both variants.
- [x] 4.7 **Router**: Slack webhook (issue created / regression reopened) with summary, severity, studio deep link.
- [x] 4.8 Golden-path fixture tests: recorded real reports from the demo's three bug flags checked into `apps/agent/fixtures/`, pipeline snapshot-tested against them (LLM nodes mocked in CI; a `pnpm agent:live` script runs them against the real API locally).

**Status:** All acceptance criteria verified live against real Postgres/Redis/MinIO and the real OpenAI API (not just unit tests) — see below. LLM provider is OpenAI (`gpt-4o` via `DP_MODEL`), not Anthropic — CLAUDE.md's tech-stack table was updated 2026-07-04 at explicit user request after the originally-planned `ANTHROPIC_API_KEY` wasn't available; the user supplied an OpenAI key instead and confirmed the provider switch. `packages/shared` gained a project-config-free stand-in: conversion-critical routes for blast-radius scoring are env-configured (`CONVERSION_CRITICAL_ROUTES`) since there's no per-project settings table yet — revisit if/when one is added.

Real bugs found and fixed during this phase's live verification (unit tests alone missed all of these):
- LangGraph rejects a node name that collides with a state-channel name (`blastRadius` used for both) — renamed the node id to `blast_radius`; caught immediately on first live worker boot.
- `extractTopAppFrame` (dedup signature) was treating a stack trace's "Name: message" header line as if it were a real frame — two different errors with an identical header collided into one signature. Fixed by requiring a line look like an actual frame (`at .../in ...` or a `file:line:col` location) before it counts.
- `compareVersions` used lenient `parseInt` on version segments, so `"0-alpha"` and `"0-beta"` both parsed as numeric `0` and compared equal instead of falling back to string comparison. Fixed with a strict all-digits check before treating a segment as numeric.
- `index.ts`'s SIGTERM/SIGINT handler called `worker.close()` but never exited — the process hung indefinitely in manual testing instead of shutting down; fixed by calling `process.exit(0)` once `close()` resolves.
- Test hygiene: the deduper/graph test suites hit the real dev Postgres with no isolation, and initially left ~90 throwaway `projects` rows behind across runs (and, separately, orphaned `trace_events` rows that then blocked cleanup via a FK violation) — both suites now track and delete everything they create in `afterAll`.

Live verification performed (via curl against a running `apps/ingest` + `apps/agent`, real OpenAI calls, no mocks):
- Fired the same `bug=500` signature twice → confirmed exactly one issue, two rows in `issue_reports`, satisfying the acceptance criterion directly.
- Confirmed the issue's `layer`/`severity`/`summary` were populated by real LLM output, repro steps cited real timeline lines, and both the deterministic and LLM-refined Playwright scripts were stored and asserted on the seeded 500.
- Confirmed the enricher's blob path end-to-end: uploaded a real gzip blob to MinIO via the presigned URL, and the resulting `replayEventCount` in the trace matched the blob's actual event count.
- Confirmed the no-blob path (silent/`replayByteSize: 0`) is handled without erroring.
- Confirmed an `exception`-kind trigger (frontend crash, no network entries) classifies as `frontend` layer and produces a `page.on('pageerror')`-based script instead of a `waitForResponse` one.
- Stood up a local mock HTTP receiver and confirmed the Slack webhook actually fires on `issue_created`, with the summary, layer, severity, and studio deep link all present in the payload.
- **Not yet verified:** actually running a generated script through `@playwright/test` against a live demo browser session — there's no `e2e:generated` script yet (only the existing `pnpm e2e` for the hand-written suite), and wiring generated scripts into the `e2e/` app is arguably Phase 5+ territory. The script content was verified by direct inspection instead (matches the seeded bug's real assertion).
- Synthetic smoke-test issues/reports created against the seeded "Demo Insurance App" project during verification were intentionally left in place (unlike the throwaway dedup-test rows above) as real example data for the future Phase 5 studio.

---

## Phase 5 — Studio (dashboard)

Goal: a dev can go from Slack link → watch the masked replay → copy the script.

- [x] 5.1 Next.js app scaffold, magic-link auth (dev: console-logged link), project switcher.
- [x] 5.2 Issues list: state, severity, layer, user count, sparkline of report frequency, regression badge. Filters by state/layer/severity.
- [x] 5.3 Issue detail: AI summary, repro steps with timeline highlighting, script viewer (refined ⇄ deterministic toggle, copy button), pipeline trace (per-node status/duration), attached reports list.
- [x] 5.4 Replay viewer: unified timeline as a scrubber track — breadcrumbs, network calls, and the trigger marked; clicking a repro step seeks the player.
- [x] 5.5 State transitions UI: mark `fix_pending` with a version input; reopen/verified badges render from agent-driven transitions.
- [x] 5.6 Project settings: API keys, conversion-critical routes, Slack webhook URL, verification thresholds (N sessions / window).

**Status:** All acceptance criteria verified live: real magic-link login, real issues from the seeded demo project, a real rrweb replay recorded via an actual browser session through `apps/demo` (not synthetic test data — see below), seeking via a repro step, `mark fix_pending("1.1.0")` persisting to Postgres and reflected immediately in the UI, and a production-build Lighthouse performance run on the issues list scoring **99/100** (via Playwright's bundled Chrome for Testing, since no system Chrome was available) — well above the ≥85 bar. Tailwind v4, matching apps/demo's dark-mode approach (class-based, localStorage-persisted, system-preference default).

Auth is a standard opaque-token/session-cookie design (magic_links + studio_sessions tables, sha256-hashed tokens, no JWT) — CLAUDE.md's note to "mirror Alpona's auth interface shape" couldn't be followed since no Alpona reference is accessible from this repo or elsewhere; the user confirmed proceeding with a standard design instead.

5.6 also required a small Phase-4 amendment: `apps/agent`'s blast-radius/router nodes previously read `CONVERSION_CRITICAL_ROUTES`/`SLACK_WEBHOOK_URL` only from env vars (flagged as a known gap in Phase 4's status notes). They now read per-project overrides from new `projects` columns first, falling back to the env vars as a global default — `apps/agent/src/pipeline/projectSettings.ts`.

Real bugs found and fixed via live verification (again, unit tests alone missed all of these):
- `useState(() => getInitialTheme())`'s lazy initializer touched `window` during Next.js's server-render pass of the "use client" ThemeToggle — crashed every page load. Fixed by defaulting state to a fixed SSR-safe value and reading the real theme only inside a client-only `useEffect`, never writing back to localStorage until the user actually toggles.
- The dark-mode init script mutating `<html class="dark">` before hydration triggered a "extra attributes from the server" hydration warning — fixed with `suppressHydrationWarning` on `<html>` (the standard, intentional fix for this exact pattern).
- **`rrweb-player` (the Svelte-compiled wrapper) never actually initializes its internal Controller/Replayer bindings in this Next.js/React embedding** — every imperative call (`.goto()`) threw `Cannot read properties of undefined`, reproducibly, including against a real recording captured through a real browser session (not just malformed test data — this was checked explicitly by recording a genuine session and confirming the failure persisted). Root-caused by inspecting the compiled Svelte output and the live component's internal `$$.ctx` array to confirm the `replayer`/`controller` bindings were simply never set. Fixed by dropping `rrweb-player` entirely and driving the framework-agnostic `rrweb` `Replayer` class directly (`root` config option, `.play()`/`.pause(offset)`), with a small hand-built play/pause control and scrubber replacing rrweb-player's non-functional built-in UI.
- Test-suite hygiene debris (found via studio's own project switcher, which surfaced ~90 leftover `dedup-test-*`/`golden-path-*` projects from earlier Phase 4 runs whose cleanup hooks hadn't run to completion) was purged from the dev database.
- Verified per-project critical-route override end-to-end against the real running agent worker — first attempt showed `isConversionCriticalRoute: false` even after saving the setting in studio; root cause was a stale compiled `dist/` and an already-running worker process that predated the code change, not a logic bug. Rebuilding and restarting the worker resolved it, confirmed via a fresh fixture report.

---

## Phase 6 — Fix verification loop

Goal: the differentiator — issues close themselves honestly.

- [x] 6.1 SDK sends `appVersion` on every report (already in schema); ingest also accepts lightweight `POST /v1/heartbeat` session pings (version + project, no content) so verification has traffic denominators without requiring errors.
- [x] 6.2 Verification cron in `apps/agent`: per CLAUDE.md §6 rule — ≥ N sessions on ≥ fixVersion over ≥ 72h with zero signature matches → `verified_fixed`; any match → `reopened` + regression flag + Slack notification with the new report attached.
- [x] 6.3 Version comparison: semver when parseable, else lexicographic with a project-level override hook. Unit-test the ugly cases (`2.4.10` vs `2.4.9`, build hashes).
- [x] 6.4 Studio: verification progress on `fix_pending` issues ("31/50 sessions on ≥ 1.1.0, 0 recurrences, 41h elapsed").
- [x] 6.5 Demo support: version switcher in demo app (`?v=1.1.0&bug=none`) to simulate a fixed deployment; e2e drives the full loop with shortened thresholds via test config.

**Acceptance:** e2e (thresholds N=3, window=0 for test): create issue on v1.0.0 → mark fix_pending 1.1.0 → 3 clean heartbeat/sessions on 1.1.0 → cron run → `verified_fixed` + Slack "verified" message. Then re-trigger bug on 1.1.0 → `reopened` with regression flag.

**Status:** `countQualifyingSessions` lives in `apps/ingest/src/db/verificationQueries.ts` (exported via `@debugpilot/ingest/db/verification`) so apps/agent's cron and apps/studio's progress display read the exact same query, not two independently-drifting implementations. `compareVersions`/`isVersionAtLeast` and the verification-threshold defaults moved to `packages/shared` for the same reason. The acceptance scenario above is encoded as a real-DB vitest integration test (`apps/agent/src/pipeline/verification.test.ts`, run repeatedly with no flakes after the clock-skew fix below) and the progress UI was verified live in the studio browser preview against seeded DB rows (light and dark mode), rendering "3/10 sessions on ≥ 1.1.0, 0 recurrences, 10h elapsed" exactly per the spec text. The demo's `?v=` version switcher (`apps/demo/src/version.ts`) and its wiring into the SDK's heartbeat + report uploads is covered by a new Playwright spec (`e2e/verification-loop.spec.ts`), run 4× clean.

Three non-obvious bugs found only through repeated live/real-DB/e2e runs, not a single run or code review:
- `elapsedHours >= 0` could fail on a hair-negative float from Date-precision rounding when `verificationMinHours` is set to `0` to disable the time gate for tests — fixed by explicitly treating `verificationMinHours <= 0` as "always pass" rather than relying on the boundary comparison.
- **Real clock-skew bug, not just test flakiness:** `fixPendingAt` was stamped with the Node process's own clock (`new Date()`) while `heartbeats.created_at`/`reports.received_at` use Postgres-side `.defaultNow()` — comparing these via `>=` is unsafe under real clock skew (confirmed via a direct `psql now()` vs. `node -e "new Date()"` comparison showing tens-of-ms drift). This was a genuine bug in the live `apps/studio` fix-pending route, not just the test — fixed there first (`sql\`now()\`` instead of `new Date()` for `fixPendingAt`/`updatedAt`), then mirrored in the test.
- **The heartbeat ping was polluting the user's own network buffer:** the SDK's fetch/XHR patch (`packages/sdk/src/capture/network.ts`) records every outgoing request indiscriminately, so the heartbeat call fired on mount (and, in principle, any report/replay upload call) was itself being captured as a `NetworkEntry` — shifting indices a caller might reasonably assume ("the first network entry is the failing request") and putting SDK-internal traffic into what's supposed to be the user's own masked replay data. Caught only by a real e2e run against the live demo app (`e2e/masking.spec.ts` started failing after the heartbeat effect shipped, because `network[0]` became the heartbeat call instead of the real `/api/submit` failure). Fixed by adding `ignoreUrlPrefixes` to `patchNetwork`, set to the configured ingest `endpoint` in `context.tsx`, so the SDK's own traffic to its own backend is never recorded — the request still goes out, it's just excluded from the buffer.

---

## Phase 7 — Hardening & DX polish (pre-release gate)

- [x] 7.1 SDK size audit vs 30 kB budget; lazy-load consent UI; document real numbers in README.
- [x] 7.2 Failure-mode soak: ingest down (SDK degrades silently, no console spam, bounded retry with jitter), minio down (metadata-only fallback + blob retry), agent crash mid-graph (job retry idempotent — dedup must not double-create issues).
- [x] 7.3 Security pass against CLAUDE.md §10 triggers: pre-consent traffic audit (network interception test proving zero session-content requests before consent), server-side log scrubbing, CORS lockdown, key rotation endpoint.
- [x] 7.4 Docs: root README (pitch + architecture diagram), `packages/sdk/README` (install, provider options table, masking guide, framework notes for Next.js/React Router), self-hosting guide (compose file).
- [x] 7.5 Seed script: one command populates a fresh install with the three demo issues in varied states for instant evaluation.

**Acceptance:** All e2e suites green; soak tests pass; a newcomer following the README gets demo → issue → replay → verified-fixed in under 15 minutes.

**Status (7.1–7.2):** SDK core is 8.68 kB brotli (29% of the 30kB budget). `DefaultConsentPrompt`/`ReportSentToast` are `React.lazy()`-wrapped (`packages/sdk/src/context.tsx`); tsup/esbuild code-splits them into their own chunks in the ESM build automatically (no `splitting` config needed), and this was verified live in the demo app — the consent-card chunk only fetches after an error trigger fires, the toast chunk only after upload completes, confirmed via the browser network log. This is a deferred-cost win, not a size-limit win: splitting's own chunk-loader boilerplate costs a little more than these small components did inline (8.26kB → 8.68kB across this phase's changes).

For 7.2, all three failure modes were reproduced against real infrastructure (not mocked):
- **Ingest down** (`packages/sdk/src/upload/retry.ts`, new): `uploadReport`'s three network calls (create, blob PUT, complete) each get bounded retry with full jitter (`RetryableError` marks 5xx/network-level failures as retryable, 4xx as not). Verified live by stopping the real ingest process and driving the demo's full consent flow — confirmed exactly 3 retry attempts on `POST /v1/reports` in the browser network log, zero console output (the failure-path `console.warn` in `context.tsx` is now gated behind `debug: true`, silent by default), and no page crash.
- **MinIO down**: rather than losing the whole report when the blob PUT exhausts its retries, `uploadReport` now falls back to completing the report metadata-only (`replayByteSize: 0`) instead of throwing — the breadcrumbs/network/console timeline already landed safely in the first call and has diagnostic value even without a replay. Verified live by stopping the real `infra-minio-1` container mid-flow: 3 bounded PUT retries against the real presigned URL, then `POST /complete` succeeded, confirmed directly in Postgres (`status: complete, replay_byte_size: 0, replay_blob_key: null`) — the report survives instead of being lost or orphan-swept.
- **Agent crash mid-graph**: found a real idempotency gap — `issue_reports` had no unique constraint, so a retried triage job (BullMQ's default stalled-job recovery, now also explicit `attempts: 3` + exponential backoff on thrown errors in `apps/ingest/src/queue.ts`) would silently insert a second identical `(issueId, reportId)` row on rerun. Fixed with a unique constraint on `issue_reports.reportId` (migration `0005_careful_shape.sql`) plus `.onConflictDoNothing()` in `attachOrCreateIssue` — a report belongs to exactly one issue by construction, so `reportId` alone is the natural idempotency key. Verified via a real-DB test calling `attachOrCreateIssue` twice for the same `reportId` and asserting exactly one issue and one attachment row exist afterward (`deduper.test.ts`). The regression-reopen branch was already naturally idempotent since it re-reads current issue state on every call.

**Status (7.3), against CLAUDE.md §10's four triggers:**
- **Pre-consent traffic audit**: new `e2e/pre-consent-audit.spec.ts` intercepts every request from page load through the full quote→details→payment→error flow and asserts no `POST /v1/reports` fires before the consent card is accepted, and that the one request type that *does* fire pre-consent (the heartbeat) carries only `{appVersion}` — no breadcrumbs/network/console/replay content. Passed 3/3 repeat runs.
- **Server-side log scrubbing**: audited — Fastify's default request logger (`Fastify({ logger: true })`) only serializes method/url/hostname/remoteAddress, never the body; no custom serializer or explicit `console.log`/`app.log` call anywhere in `apps/ingest` or `apps/agent` logs a request body, header, or session content. No changes needed; this was already correct.
- **CORS**: `origin: true` on `apps/ingest`'s CORS registration is intentional, not an oversight — the SDK is embedded on arbitrary customer domains unknown in advance, so origin-allowlisting isn't viable for this product (unlike a same-origin dashboard). Auth is by project API key via a custom header, not cookies, so no `credentials: true` is set and none is needed.
- **Key rotation endpoint**: added `POST /api/projects/[projectId]/rotate-key` in `apps/studio` plus a "Rotate" button in `ProjectSettingsForm` (confirm-gated, since the old key stops authenticating immediately with no grace period). Verified live: rotated the demo project's real key via the studio UI, confirmed via `curl` that the old key now gets 401 and the new key gets 200 from the real ingest server, then restored the demo project's key to `dp_live_demo123` afterward since `apps/demo`'s `main.tsx` hardcodes it.
- Also found and fixed a latent (not currently exploitable, but inconsistent) bug while auditing auth: `requireInternalKey` sent its 401 but didn't `return` afterward, unlike `requireProjectKey`. Confirmed via `curl` against the real internal blob-url endpoint that Fastify's `reply.sent` check already prevents the route handler from running either way, but fixed the inconsistency and added unit tests (`auth.test.ts`) so this can't regress silently if Fastify's internals ever change.

**Status (7.5):** `apps/agent/src/scripts/seedDemoIssues.ts` (`pnpm --filter @debugpilot/agent seed:demo`) runs the three golden-path fixtures (the same ones `apps/demo`'s `?bug=500/timeout/crash` reproduce) through the real triage pipeline against the project `apps/ingest`'s `db:seed` creates, then spreads them across `triaged` (bug-crash), `fix_pending` with partial verification progress (bug-timeout), and `verified_fixed` via a real cron run, not a hand-set state (bug-500). Idempotent — dedup attaches each fixture to the same issue on re-run rather than creating duplicates. Verified live end-to-end in the studio UI (screenshot-checked issues list and the fix_pending issue's real "1/3 sessions on ≥ 1.1.0, 0 recurrences, 0h elapsed" progress bar).

Getting this actually working live surfaced four more real bugs, all now fixed:
- **`apps/ingest/src/db/seed.ts` defaulted to a random API key** unless `DEMO_PROJECT_API_KEY` was explicitly set — but `apps/demo/src/main.tsx` and `apps/agent/fixtures/*.json` both hardcode `dp_live_demo123`. A genuinely fresh clone's first `db:seed` run would produce a project the demo app's SDK couldn't authenticate against. Fixed the default to the fixed key those already assume.
- **A dead/misconfigured Slack webhook could fail an entire triage job**, discarding already-persisted work: `persistAndRouteNode` (`apps/agent/src/pipeline/graph.ts`) calls `db.update(issues)` (persisting layer/severity/summary/repro steps/scripts) *before* `sendSlackNotification`, but an unreachable webhook threw past that point uncaught — every BullMQ retry would fail identically forever on a permanently-dead webhook, even though the real work had already succeeded. Found via this exact scenario: a stale mock webhook URL (`http://localhost:5099/webhook`) left on the demo project from earlier Phase 7 manual testing. Fixed by wrapping the Slack call in try/catch (log, don't throw) — Slack is a notification side-channel (CLAUDE.md §7: "v1 ships Slack only"), never the core deliverable. Added a real-webhook-unreachable test to `graph.test.ts`.
- **A crashed standalone script hung indefinitely at 0% CPU instead of exiting** (discovered because the seed script above did exactly this for 14+ minutes before being killed): `main().catch((error) => { console.error(error); process.exitCode = 1; })` logs and swallows the error but never calls `sql.end()`, and postgres.js's open pool connections keep the Node process alive with nothing left to do. This exact pattern existed in three scripts (`seedDemoIssues.ts`, and pre-existing `runFixturesLive.ts`/`runVerificationSweep.ts`) — fixed all three with `try { ... } finally { await sql.end(); }`.
- **The seed script's own heartbeat-sequencing bug**: heartbeats are project-wide traffic (not scoped to an issue), so marking both target issues `fix_pending` up front and only then inserting heartbeats let the earlier-marked issue's `fixPendingAt` see the later issue's heartbeats too — verifying both instead of leaving one at partial progress. Fixed by fully completing bug-500's fix_pending → heartbeats → verify sequence *before* marking bug-timeout fix_pending at all, so its own single heartbeat is the only one timestamped after its `fixPendingAt`.

---

## Deferred (explicitly out of v1 — do not build)

- Jira/Linear routing (Slack only in v1; payload types may exist in shared).
- Redux/Zustand/React Query state snapshots (schema slot exists; capture deferred).
- Rust/WASM masking engine port (keep `packages/masking` core DOM-free to enable it later).
- Suspect-commit correlation via GitHub integration.
- Multi-framework SDKs (Vue/Svelte), mobile/React Native.
- Auto-running generated Playwright scripts against staging on deploy.
- Billing, orgs/teams, RBAC beyond project keys + magic link.

## Open questions (decide when reached, note decisions here)

- [ ] Consent prompt copy & default styling direction (needs a design pass; shadow-DOM constraint noted).
- [ ] Whether `silent` mode should still show a passive "report sent" indicator for compliance transparency.
- [ ] Retention defaults for blobs (proposal: 30 days, per-project override) and the deletion API shape.
- [ ] Heartbeat sampling rate defaults to avoid ingest volume issues on high-traffic apps.
