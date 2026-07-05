import "dotenv/config";
import { startWorker } from "./worker.js";
import { env } from "./env.js";
import { runVerificationSweep } from "./pipeline/verification.js";

const worker = startWorker();
console.log("@debugpilot/agent: triage worker started");

const verificationSweepTimer = setInterval(() => {
  runVerificationSweep().catch((err: unknown) => console.error("verification sweep failed:", err));
}, env.verificationSweepIntervalMs);
verificationSweepTimer.unref();

const shutdown = () => {
  // worker.close() alone left the process hanging in manual testing — the
  // Redis connections it holds don't get released promptly enough for the
  // event loop to drain on its own, so exit explicitly once it resolves.
  clearInterval(verificationSweepTimer);
  void worker.close().finally(() => process.exit(0));
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
