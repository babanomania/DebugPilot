import { Queue } from "bullmq";
import { env } from "./env.js";

export interface TriageJobData {
  reportId: string;
}

/** Producer side only — apps/agent (Phase 4) consumes this queue. */
export const triageQueue = new Queue<TriageJobData>("triage", {
  connection: { url: env.redisUrl }
});

export async function enqueueTriageJob(reportId: string): Promise<void> {
  await triageQueue.add("triage-report", { reportId }, { jobId: reportId });
}
