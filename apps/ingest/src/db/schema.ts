import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid
} from "drizzle-orm/pg-core";

export const reportStatusEnum = pgEnum("report_status", [
  "pending_blob",
  "complete"
]);

export const issueStateEnum = pgEnum("issue_state", [
  "open",
  "triaged",
  "fix_pending",
  "verified_fixed",
  "reopened"
]);

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  apiKey: text("api_key").notNull().unique(),
  // Per-project agent config (PLAN.md §5.6). Null/empty means "fall back to
  // the apps/agent env-var default" (CLAUDE.md §7 blast radius / router) —
  // these columns let a project override that default, they don't replace it.
  conversionCriticalRoutes: jsonb("conversion_critical_routes").$type<string[]>(),
  slackWebhookUrl: text("slack_webhook_url"),
  verificationMinSessions: integer("verification_min_sessions"),
  verificationMinHours: integer("verification_min_hours"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});

export const reports = pgTable("reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  sdkVersion: text("sdk_version").notNull(),
  appVersion: text("app_version"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  consent: jsonb("consent").notNull(),
  trigger: jsonb("trigger").notNull(),
  environment: jsonb("environment").notNull(),
  userId: text("user_id"),
  userCohort: text("user_cohort"),
  breadcrumbs: jsonb("breadcrumbs").notNull(),
  network: jsonb("network").notNull(),
  console: jsonb("console").notNull(),
  state: jsonb("state"),
  status: reportStatusEnum("status").notNull().default("pending_blob"),
  replayBlobKey: text("replay_blob_key"),
  replayByteSize: integer("replay_byte_size"),
  receivedAt: timestamp("received_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});

export const issues = pgTable("issues", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  signature: text("signature").notNull(),
  state: issueStateEnum("state").notNull().default("open"),
  layer: text("layer"),
  severity: text("severity"),
  fixVersion: text("fix_version"),
  regression: boolean("regression").notNull().default(false),
  // Set when studio marks the issue fix_pending (PLAN.md §6.2/§6.4) — distinct
  // from updatedAt, which every triage re-run also overwrites, so this is the
  // only reliable "how long has this been fix_pending" anchor.
  fixPendingAt: timestamp("fix_pending_at", { withTimezone: true }),
  // Latest agent-pipeline output for this issue (CLAUDE.md §7 Reporter/ScriptGen).
  // Overwritten on every re-run, not versioned per-report — the studio issue
  // page always shows the pipeline's most recent read on the cluster.
  summary: text("summary"),
  reproSteps: jsonb("repro_steps"),
  deterministicScript: text("deterministic_script"),
  refinedScript: text("refined_script"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});

export const issueReports = pgTable("issue_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  issueId: uuid("issue_id")
    .notNull()
    .references(() => issues.id),
  // Unique, not just indexed: a report belongs to exactly one issue in this
  // dedup model, and this is the idempotency key that makes a retried triage
  // job (PLAN.md §7.2: agent crash mid-graph) safe to re-run — the deduper's
  // insert uses onConflictDoNothing() against this constraint so a retry
  // never attaches the same report to an issue twice.
  reportId: uuid("report_id")
    .notNull()
    .unique()
    .references(() => reports.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});

// Lightweight session ping (PLAN.md §6.1) — a traffic denominator for the fix
// verification loop that doesn't require an actual error to occur. No content
// beyond project + version: this is deliberately not a full report.
export const heartbeats = pgTable("heartbeats", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id),
  appVersion: text("app_version").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});

export const traceEvents = pgTable("trace_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  reportId: uuid("report_id")
    .notNull()
    .references(() => reports.id),
  node: text("node").notNull(),
  status: text("status").notNull(),
  durationMs: integer("duration_ms"),
  output: jsonb("output"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});

// --- apps/studio auth (CLAUDE.md §3: "email magic-link (studio)") ---
// v1 design: opaque, DB-backed tokens rather than JWTs — CLAUDE.md explicitly
// defers JWT/JWKS pluggability, and an opaque token is revocable by deleting
// the row (a self-signed JWT session can't be revoked without a blocklist).
// There's no separate "studio user" table: any email that redeems a valid
// magic link gets a session and can see every project (no per-user project
// ACLs in v1 — this is a small internal dashboard, not a multi-tenant SaaS).

export const magicLinks = pgTable("magic_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  // sha256 of the raw token; only the hash is stored so a DB read alone
  // can't be used to forge a login (mirrors how project API keys work).
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});

export const studioSessions = pgTable("studio_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  email: text("email").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});
