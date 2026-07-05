# @debugpilot/react

The browser SDK for [DebugPilot](../../README.md) — a rolling, in-memory buffer of what a user just did, masked as it's captured, uploaded only with explicit consent.

## Install

```bash
npm install @debugpilot/react
```

Peer dependencies: `react` and `react-dom`, `^18.0.0 || ^19.0.0`.

## Quickstart

```tsx
import { DebugPilotProvider, DebugPilotErrorBoundary, useDebugPilot } from "@debugpilot/react";

function App() {
  return (
    <DebugPilotProvider
      projectKey="dp_live_xxx"
      endpoint="https://ingest.example.com"
      appVersion="1.4.2"
    >
      <DebugPilotErrorBoundary>
        <YourApp />
      </DebugPilotErrorBoundary>
    </DebugPilotProvider>
  );
}
```

`DebugPilotErrorBoundary` is optional but recommended — it turns uncaught React render errors into trigger events the same way an HTTP 5xx or an unhandled exception does. It must be rendered *inside* `DebugPilotProvider`.

## Provider options

| Prop | Type | Default | Notes |
|---|---|---|---|
| `projectKey` | `string` | — | Required. Identifies your project to ingest. |
| `endpoint` | `string` | — | Your ingest service's base URL. Omit it and the SDK still captures/freezes locally (useful for the debug overlay) but never uploads. |
| `appVersion` | `string` | — | Sent with every report and heartbeat. Powers the fix-verification loop (mark an issue fixed in a version, DebugPilot watches for it to actually ship). |
| `bufferSeconds` | `number` | `120` | Rolling window size for the in-memory buffer. |
| `capture` | `{ network?, console?, replay? }` | all `true` | Toggle each capture source independently. |
| `masking` | `MaskingConfig` | see below | Masking mode, custom selectors, region-specific PII patterns. |
| `consent` | `{ mode?, promptComponent? }` | `{ mode: "prompt" }` | See **Consent modes** below. |
| `errorTriggers` | `{ httpStatuses?, networkFailures?, unhandledExceptions?, errorBoundaries? }` | `{ httpStatuses: [500,502,503,504], ...true }` | What counts as "something went wrong". |
| `onReportCreated` | `(reportId: string) => void` | — | Fires after a successful upload. |
| `debug` | `boolean` | `false` | Renders an on-page debug overlay (buffer/trigger state) and surfaces upload-failure warnings to the console. Dev only — leave this off in production; without it, network failures degrade silently rather than spamming the host app's console. |

### Consent modes

- **`"prompt"`** (default) — shows a consent card ("Something went wrong — share the last 2 minutes with the dev team?"). Accept uploads the masked replay + metadata; decline discards everything. Pass your own `promptComponent` to replace the default card with your app's own UI — it receives `{ onAccept, onDecline }`.
- **`"silent"`** — uploads error *metadata* immediately, with no prompt and no replay blob. Use this for a "technical context only" integration where you want error signatures and repro steps but never want to ask end users for their session.
- **`"manual"`** — automatic triggers (HTTP errors, exceptions, boundaries) do nothing. Only an explicit `reportBug()` call starts the freeze → prompt → upload flow. Useful for a "Report a problem" button rather than automatic error catching.

### Hook surface

```ts
const { reportBug, addBreadcrumb, setUser, pause, resume } = useDebugPilot();
```

- `reportBug(note?)` — manually trigger a report (same consent + upload path as an automatic trigger).
- `addBreadcrumb(label, data?)` — record a semantic action, e.g. `addBreadcrumb("Submitted claim", { policyId })`. `data` passes through masking too.
- `setUser({ id, cohort })` — pseudonymous identifiers only. The SDK dev-warns and drops any key literally named `email`, `name`, or `phone` unless you pass `allowPII: true` explicitly.
- `pause()` / `resume()` — temporarily stop all capture (e.g. during a sensitive flow you don't want in the buffer at all).

## Masking guide

Masking runs **before** data enters the buffer, not at upload time — the backend never receives anything the browser hasn't already redacted.

```tsx
<DebugPilotProvider
  /* ... */
  masking={{
    mode: "smart",                    // "smart" | "strict" | "off"
    maskSelectors: ["[data-mask]"],    // always mask matching elements' text
    allowSelectors: ["[data-allow]"],  // exempt matching elements (never overrides unconditional rules below)
    patterns: "in"                     // region pack: Aadhaar, PAN, IFSC, Indian mobile numbers
  }}
/>
```

- **`mode: "off"`** disables the extra heuristics below, not the unconditional rules — password fields and payment autocomplete fields are *always* masked, with no configuration that turns that off.
- **`"strict"`** additionally masks any `input[type="email"]` or `input[type="tel"]`, even without a matching selector.
- **`"smart"`** (default) adds attribute/label/name-based heuristics for card numbers, CVV, and SSNs, plus **value-shape detection on free text** — a Luhn-valid 13–19 digit sequence, an email-shaped string, or a JWT-shaped string (`eyJ...`) gets masked wherever it appears, not just in flagged fields.
- Masked values render as `●●●●`, length-bucketed (short/medium/long) — never a partial reveal.

Unconditional, mode-independent rules: password inputs, and any field with `autocomplete="cc-number"`/`"cc-csc"`/etc.

## Bundle size

Core SDK (everything except the lazily-loaded pieces below): **8.68 kB gzipped+brotlied**, against a 30 kB budget (`pnpm size`, backed by `size-limit`).

Kept out of the core bundle on purpose:
- **rrweb's record module** — dynamically imported, only paid for once replay capture actually starts.
- **fflate** (gzip) — lives in a separate Web Worker chunk, only loaded when an upload actually happens; compression never runs on the main thread.
- **The default consent card and "report sent" toast** — `React.lazy()`-wrapped, code-split into their own chunks. A user who never hits an error never downloads this UI at all.

## Framework notes

- **Next.js (App Router)** — `DebugPilotProvider` must be a Client Component (mount it in a `"use client"` wrapper near the root of your app tree, e.g. inside `app/layout.tsx`'s client boundary). It reads `window`/`document` on mount only, inside effects, so it's safe under SSR — nothing runs during the server render pass.
- **React Router** (or any client-rendered SPA) — mount the provider once, above your router, the same as any other top-level context provider. No special handling needed since there's no server-render pass to worry about.
- In both cases, `DebugPilotErrorBoundary` only catches errors in the subtree it wraps — place it around your route tree (or per-route) depending on how granular you want error isolation to be.
