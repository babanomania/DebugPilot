import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import { env } from "./env.js";
import { reportRoutes } from "./routes/reports.js";
import { internalRoutes } from "./routes/internal.js";
import { heartbeatRoutes } from "./routes/heartbeat.js";
import { sweepOrphanReports } from "./orphanSweep.js";

const app = Fastify({ logger: true, bodyLimit: env.bodyLimitBytes });

app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

await app.register(cors, { origin: true });

// Per-project rate limiting (PLAN.md §3.3): keyed on the project-key header itself
// (not request.project, which isn't set until the route's own auth preHandler runs).
await app.register(rateLimit, {
  max: env.rateLimitMax,
  timeWindow: env.rateLimitWindowMs,
  keyGenerator: (request) => {
    const key = request.headers["x-dp-project-key"];
    return typeof key === "string" ? key : request.ip;
  }
});

app.get("/healthz", async () => ({ ok: true }));

await app.register(reportRoutes);
await app.register(internalRoutes);
await app.register(heartbeatRoutes);

const orphanSweepTimer = setInterval(() => {
  sweepOrphanReports().catch((err) => app.log.error(err, "orphan sweep failed"));
}, env.orphanSweepIntervalMs);
orphanSweepTimer.unref();

app
  .listen({ port: env.port, host: "0.0.0.0" })
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });

export { app };
