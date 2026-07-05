import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { HeartbeatRequestSchema, HeartbeatResponseSchema } from "@debugpilot/shared";
import { db } from "../db/client.js";
import { heartbeats } from "../db/schema.js";
import { requireProjectKey } from "../auth.js";

/**
 * Session ping with no error content (PLAN.md §6.1) — gives the fix
 * verification loop (apps/agent) a traffic denominator so it can count
 * "N clean sessions on appVersion >= fixVersion" without requiring an
 * actual bug report to occur.
 */
export const heartbeatRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.post(
    "/v1/heartbeat",
    {
      preHandler: requireProjectKey,
      schema: {
        body: HeartbeatRequestSchema,
        response: { 200: HeartbeatResponseSchema }
      }
    },
    async (request, reply) => {
      const project = request.project!;
      await db.insert(heartbeats).values({
        projectId: project.id,
        appVersion: request.body.appVersion
      });
      return reply.code(200).send({ ok: true });
    }
  );
};
