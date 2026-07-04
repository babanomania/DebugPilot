import { z } from "zod";

export const NetworkEntrySchema = z.object({
  id: z.string().uuid(),
  timestamp: z.number().int().nonnegative(),
  method: z.string(),
  url: z.string(),
  normalizedUrl: z.string(),
  status: z.number().int().nullable(),
  durationMs: z.number().nonnegative(),
  requestBody: z.string().max(16_384).nullable(),
  responseBody: z.string().max(16_384).nullable(),
  failed: z.boolean(),
  errorMessage: z.string().optional()
});

export type NetworkEntry = z.infer<typeof NetworkEntrySchema>;
