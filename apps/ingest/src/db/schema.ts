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
  reportId: uuid("report_id")
    .notNull()
    .references(() => reports.id),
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
