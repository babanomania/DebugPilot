// Re-exported rather than duplicated: apps/ingest owns the drizzle schema
// and migrations (single source of truth), exposed via its package.json
// `exports` map so this workspace can import it without a second copy.
export { db, sql } from "@debugpilot/ingest/db/client";
export * from "@debugpilot/ingest/db/schema";
