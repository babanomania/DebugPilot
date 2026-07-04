import { z } from "zod";
import { BreadcrumbSchema } from "./breadcrumb.js";
import { NetworkEntrySchema } from "./network.js";
import { ConsoleEntrySchema } from "./console.js";
import { ErrorTriggerSchema } from "./trigger.js";

export const ConsentSchema = z.object({
  mode: z.enum(["prompt", "silent", "manual"]),
  grantedAt: z.string().datetime()
});

export const EnvironmentSchema = z.object({
  ua: z.string(),
  viewport: z.object({ width: z.number().int(), height: z.number().int() }),
  locale: z.string(),
  timezone: z.string(),
  connection: z.string().optional()
});

export const ReportUserSchema = z.object({
  id: z.string(),
  cohort: z.string().optional()
});

export const StateSnapshotSchema = z.object({
  timestamp: z.number().int().nonnegative(),
  label: z.string(),
  data: z.record(z.string(), z.unknown())
});

export const ReportSchema = z.object({
  reportId: z.string().uuid(),
  projectKey: z.string().min(1),
  sdkVersion: z.string(),
  appVersion: z.string().optional(),
  createdAt: z.string().datetime(),
  consent: ConsentSchema,
  trigger: ErrorTriggerSchema,
  environment: EnvironmentSchema,
  user: ReportUserSchema.optional(),
  breadcrumbs: z.array(BreadcrumbSchema),
  network: z.array(NetworkEntrySchema),
  console: z.array(ConsoleEntrySchema),
  state: z.array(StateSnapshotSchema).optional(),
  replayBlobRef: z.null()
});

export type Consent = z.infer<typeof ConsentSchema>;
export type Environment = z.infer<typeof EnvironmentSchema>;
export type ReportUser = z.infer<typeof ReportUserSchema>;
export type StateSnapshot = z.infer<typeof StateSnapshotSchema>;
export type Report = z.infer<typeof ReportSchema>;
