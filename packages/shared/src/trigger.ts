import { z } from "zod";

const TriggerBase = {
  timestamp: z.number().int().nonnegative()
};

export const HttpTriggerSchema = z.object({
  kind: z.literal("http"),
  ...TriggerBase,
  networkEntryId: z.string().uuid(),
  status: z.number().int(),
  normalizedEndpoint: z.string()
});

export const ExceptionTriggerSchema = z.object({
  kind: z.literal("exception"),
  ...TriggerBase,
  errorName: z.string(),
  message: z.string(),
  stack: z.string().optional()
});

export const BoundaryTriggerSchema = z.object({
  kind: z.literal("boundary"),
  ...TriggerBase,
  errorName: z.string(),
  message: z.string(),
  componentStack: z.string().optional()
});

export const ManualTriggerSchema = z.object({
  kind: z.literal("manual"),
  ...TriggerBase,
  note: z.string().optional()
});

export const ErrorTriggerSchema = z.discriminatedUnion("kind", [
  HttpTriggerSchema,
  ExceptionTriggerSchema,
  BoundaryTriggerSchema,
  ManualTriggerSchema
]);

export type HttpTrigger = z.infer<typeof HttpTriggerSchema>;
export type ExceptionTrigger = z.infer<typeof ExceptionTriggerSchema>;
export type BoundaryTrigger = z.infer<typeof BoundaryTriggerSchema>;
export type ManualTrigger = z.infer<typeof ManualTriggerSchema>;
export type ErrorTrigger = z.infer<typeof ErrorTriggerSchema>;
