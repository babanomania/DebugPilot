import { z } from "zod";

/**
 * Lightweight session ping (PLAN.md §6.1): version + project, no content.
 * Gives the verification loop a traffic denominator ("N sessions on
 * appVersion >= fixVersion") without requiring an actual error to occur.
 */
export const HeartbeatRequestSchema = z.object({
  appVersion: z.string().min(1)
});

export const HeartbeatResponseSchema = z.object({
  ok: z.literal(true)
});

export type HeartbeatRequest = z.infer<typeof HeartbeatRequestSchema>;
export type HeartbeatResponse = z.infer<typeof HeartbeatResponseSchema>;
