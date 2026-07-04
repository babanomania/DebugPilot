import "dotenv/config";
import { startWorker } from "./worker.js";

const worker = startWorker();
console.log("@debugpilot/agent: triage worker started");

const shutdown = () => {
  // worker.close() alone left the process hanging in manual testing — the
  // Redis connections it holds don't get released promptly enough for the
  // event loop to drain on its own, so exit explicitly once it resolves.
  void worker.close().finally(() => process.exit(0));
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
