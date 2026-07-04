import { z } from "zod";

export const ConsoleEntrySchema = z.object({
  id: z.string().uuid(),
  timestamp: z.number().int().nonnegative(),
  level: z.enum(["log", "info", "warn", "error", "debug"]),
  args: z.array(z.string())
});

export type ConsoleEntry = z.infer<typeof ConsoleEntrySchema>;
