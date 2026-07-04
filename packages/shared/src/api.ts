import { z } from "zod";
import { ReportSchema } from "./report.js";

export const CreateReportRequestSchema = ReportSchema.omit({
  reportId: true,
  replayBlobRef: true
});

export const CreateReportResponseSchema = z.object({
  reportId: z.string().uuid(),
  replayUploadUrl: z.string().url()
});

export const CompleteReportRequestSchema = z.object({
  replayByteSize: z.number().int().nonnegative()
});

export type CreateReportRequest = z.infer<typeof CreateReportRequestSchema>;
export type CreateReportResponse = z.infer<typeof CreateReportResponseSchema>;
export type CompleteReportRequest = z.infer<typeof CompleteReportRequestSchema>;
