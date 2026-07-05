# Testing and operations

This repository has both product tests and operational scripts. Future changes are easiest to make safely when you know which layer owns the check.

## Test surfaces

From the root `package.json` and the package manifests:

- `pnpm test` runs the workspace test suite via Turborepo
- `pnpm test:masking` runs the masking package with coverage enabled
- `pnpm e2e` runs Playwright end-to-end tests from `e2e/`
- each package also has its own local `test`, `lint`, `build`, and `typecheck` scripts

The e2e directory currently contains product-flows that exercise masking, verification, and the consent/upload path.

## Local infrastructure

`infra/docker-compose.yml` provides the backing services used in development:

- Postgres
- Redis
- MinIO

The root README and quickstart show the expected local bootstrap sequence:

1. install dependencies;
2. start the backing services;
3. run migrations;
4. seed the ingest database;
5. start the workspace dev servers.

## Environment and secrets

The repository uses a checked-in `.env.example` for documented placeholders. The important runtime variables include:

- ingest storage and auth settings
- agent model and notification settings
- studio base URLs and internal shared secret
- SDK endpoint and project key per deployment

Do not document live secret values in OpenWiki; only describe what configuration exists and where it is consumed.

## Operational scripts worth knowing

- `apps/ingest` — database migration, seed, and orphan sweep scripts
- `apps/agent` — live fixture runner, verification sweep, demo seeding
- `packages/sdk` — size check for the core client bundle

## Change guidance for future agents

Before touching a major area, decide which check should prove the change:

- SDK behavior or masking rules → package unit tests plus `pnpm test:masking`
- ingest schema or API changes → ingest tests and migration review
- agent pipeline changes → agent unit tests and verification-focused e2e
- studio UI changes → Studio tests plus the relevant Playwright flow
- cross-package contract changes → workspace tests and at least one e2e path

Source references: `/package.json`, `/infra/docker-compose.yml`, `/e2e/`, `/packages/sdk/package.json`, `/apps/agent/package.json`, `/apps/ingest/package.json`, `/apps/studio/package.json`.