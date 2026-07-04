// Re-exported rather than duplicated, same pattern as apps/agent/src/db.ts:
// apps/ingest owns the drizzle schema/migrations; this workspace imports it
// via its package.json `exports` map.
export { db, sql } from "@debugpilot/ingest/db/client";
export * from "@debugpilot/ingest/db/schema";
