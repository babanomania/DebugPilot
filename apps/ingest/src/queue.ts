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
  await triageQueue.add(
    "triage-report",
    { reportId },
    {
      jobId: reportId,
      // Bounded retry for a thrown pipeline error (transient LLM/DB blip),
      // distinct from BullMQ's separate stalled-job recovery for an agent
      // process crashing mid-graph (on by default, no config needed here).
      // The deduper's onConflictDoNothing() on issueReports.reportId is what
      // makes either kind of retry safe to re-run (PLAN.md §7.2).
      attempts: 3,
      backoff: { type: "exponential", delay: 2000 }
    }
  );
}
