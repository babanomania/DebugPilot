# Studio dashboard

`apps/studio` is the operator-facing dashboard. It is a Next.js app that handles login, lists projects and issues, shows replay and pipeline output, and lets users move issues into the fix-verification loop.

## What the dashboard does

From the current app routes and components, Studio provides:

- magic-link login and logout
- project switching
- issue lists and issue detail pages
- project settings, including API key rotation
- replay viewing and pipeline trace inspection
- issue state changes such as marking an issue `fix_pending`
- verification progress visualization

## Main routes

The important App Router routes are:

- `app/page.tsx` — redirects authenticated users to the first project’s issue list
- `app/login/page.tsx` — login form
- `app/p/[projectId]/issues/page.tsx` — issue list
- `app/p/[projectId]/issues/[issueId]/page.tsx` — issue detail
- `app/p/[projectId]/settings/page.tsx` — project settings
- `app/api/...` — auth, project, issue, and replay APIs

## UI components

The `components/` directory contains the display and interaction pieces used by those routes:

- issue lists and filters
- replay section and pipeline trace
- project switcher and settings form
- verification progress, sparkline, and timeline UI
- theme toggle and navigation

## Product flow inside Studio

Studio is where a human operator turns the agent’s output into a product decision:

1. inspect the issue cluster and replay;
2. review the summary, repro steps, and script;
3. mark the issue `fix_pending` with a version when a fix is underway;
4. watch the verification widgets until the issue becomes `verified_fixed` or reopens.

The fix-pending route is especially important because it sets the state and timestamps that the verification loop later consumes.

## Authentication model

Studio uses email magic links rather than project API keys. The database schema stores magic links and sessions as opaque, revocable records, which matches the current v1 internal-dashboard model.

## Change guidance for future agents

When changing Studio, check:

- route handlers in `app/api/` for server-side state changes;
- shared data access helpers in `lib/` before editing page components;
- the ingest schema whenever you add or rename persisted issue fields;
- the verification flow whenever you touch the issue state machine.

Source references: `/apps/studio/package.json`, `/apps/studio/app/page.tsx`, `/apps/studio/app/p/[projectId]/issues/page.tsx`, `/apps/studio/app/p/[projectId]/issues/[issueId]/page.tsx`, `/apps/studio/app/p/[projectId]/settings/page.tsx`, `/apps/studio/components/ProjectSettingsForm.tsx`.