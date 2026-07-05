# Shared schemas and masking engine

This repository keeps the contracts and redaction rules in shared packages so the browser, ingest service, and agent do not drift apart.

## `packages/shared`

`packages/shared` is the wire-protocol package. It exports shared report, heartbeat, trigger, notification, timeline, version, and verification types.

This is the package to inspect first when changing any payload shape that crosses a process boundary.

Notable responsibilities:

- shared request/response schemas for report upload and heartbeat traffic
- issue notification payloads
- timeline and version helpers
- verification defaults and shared rules

`packages/shared/src/index.ts` re-exports the package surface, so consumers should import from the package root instead of reaching into internal files unless they are editing the package itself.

## `packages/masking`

`packages/masking` is the client-side redaction engine used by the SDK. Its core design goal is to keep masking deterministic, testable, and independent from React application code.

The package contains:

- field-level masking rules
- free-text masking
- structured-value and JSON-body masking
- DOM adapters for rrweb capture
- token rendering helpers
- region-specific pattern detectors

The current tests show several important guarantees:

- password fields are always masked;
- payment fields are always masked;
- strict mode masks more aggressively than smart mode;
- smart mode can redact value-shaped secrets even outside flagged fields;
- masking preserves structure where possible, rather than blanking everything.

## Why this split matters

This split protects the product’s privacy guarantee:

- the SDK can rely on shared schemas when uploading;
- ingest can validate exactly the same shapes;
- masking rules are defined once and exercised by unit tests before data enters the buffer.

## Change guidance for future agents

When changing a shared type or masking rule, update the consuming runtime and tests together:

1. edit `packages/shared` for protocol changes;
2. edit `packages/masking` for any redaction change;
3. check `packages/sdk` for call sites;
4. confirm `apps/ingest` still validates the same shapes;
5. run the masking and workspace test suites.

Source references: `/packages/shared/src/index.ts`, `/packages/shared/src/verification.ts`, `/packages/masking/src/index.ts`, `/packages/masking/src/engine.ts`, `/packages/masking/src/dom/index.ts`.