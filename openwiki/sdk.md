# SDK and masking

`packages/sdk` publishes `@debugpilot/react`, the browser-side runtime that captures, freezes, and uploads reports. It is designed to stay small on the initial page load and to keep sensitive data redacted before it reaches the buffer.

## Public surface

From `packages/sdk/package.json` and `packages/sdk/src/context.tsx`, the main entry points are:

- `DebugPilotProvider`
- `DebugPilotErrorBoundary`
- `useDebugPilot()`

The provider accepts project identity, ingest endpoint, app version, capture toggles, masking configuration, consent mode, error trigger configuration, and a report callback.

## Consent modes

The current implementation supports three modes:

- `prompt` — freeze locally, then show a consent prompt before upload
- `silent` — upload metadata only, with no replay blob or prompt
- `manual` — ignore automatic triggers; only an explicit `reportBug()` call proceeds

The default consent UI is lazy-loaded so it does not affect the initial bundle when no error path is taken.

## Capture and upload flow

`packages/sdk/src/context.tsx` wires together:

- network capture
- console capture
- breadcrumb capture
- replay capture
- trigger detection and debounce
- upload handling
- heartbeat sending

Important behavior:

- the SDK keeps its own traffic out of the user’s network buffer;
- triggers freeze the current buffers before deciding whether to upload;
- upload is two-phase: metadata first, then replay blob, then completion;
- on blob failure, the report still completes metadata-only instead of disappearing entirely;
- compression runs in a Web Worker.

`packages/sdk/src/upload/uploadReport.ts` contains the upload sequence and retry behavior. It builds the shared report payload, calls `/v1/reports`, uploads the compressed replay blob to the returned URL, and finalizes the report with `/v1/reports/:id/complete`.

## Masking rules

The SDK delegates redaction to `packages/masking` and applies those rules at capture time. The README in this package is the best source for practical usage, but the implementation shows the actual rule order:

1. unconditional masking for passwords and payment fields;
2. strict mode masks more aggressively;
3. smart mode adds selector and heuristic-based detection;
4. structured and free-text masking are applied before values are buffered.

`packages/masking` also handles shape-based detection for cards, emails, JWT-like strings, and region-specific patterns.

## Bundle-size constraints

`packages/sdk/package.json` shows the core size target: 30 kB for `dist/index.js` excluding `react`, `react-dom`, and `rrweb`. The package deliberately keeps heavy pieces out of the initial bundle:

- rrweb record module is lazy-loaded;
- gzip compression is isolated in a worker chunk;
- default consent UI is code-split with `React.lazy()`.

## Change guidance for future agents

When editing SDK behavior, check the following in this order:

1. `packages/sdk/src/types.ts` for the public props and hook types.
2. `packages/sdk/src/context.tsx` for capture/trigger/consent behavior.
3. `packages/sdk/src/upload/uploadReport.ts` for transport semantics.
4. `packages/masking/src/*` for redaction guarantees.

Any change that affects capture, consent, or upload should be validated against the SDK tests and the workspace e2e coverage.

Source references: `/packages/sdk/README.md`, `/packages/sdk/src/context.tsx`, `/packages/sdk/src/upload/uploadReport.ts`, `/packages/sdk/package.json`, `/packages/masking/src/index.ts`.