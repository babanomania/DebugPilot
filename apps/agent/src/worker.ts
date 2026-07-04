import { Worker } from "bullmq";
import { env } from "./env.js";
import { runTriagePipeline } from "./pipeline/graph.js";

export interface TriageJobData {
  reportId: string;
}

export function startWorker(): Worker<TriageJobData> {
  const worker = new Worker<TriageJobData>(
    "triage",
    async (job) => {
      await runTriagePipeline(job.data.reportId);
    },
    { connection: { url: env.redisUrl } }
  );

  worker.on("failed", (job, err) => {
    console.error(`triage job ${job?.id ?? "?"} failed:`, err);
  });

  return worker;
}
