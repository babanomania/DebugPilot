import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client.js";
import { reports } from "../db/schema.js";
import { requireInternalKey } from "../auth.js";
import { presignReplayDownload } from "../storage.js";

/**
 * Internal-only routes for apps/agent. Gated by a shared secret (never a
 * project key) so the agent can resolve a replay blob URL without holding
 * its own S3 credentials (CLAUDE.md §2 package boundary).
 */
export const internalRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  const ErrorResponseSchema = z.object({ error: z.string() });

  app.get(
    "/v1/internal/reports/:id/blob-url",
    {
      preHandler: requireInternalKey,
      schema: {
        params: z.object({ id: z.string().uuid() }),
        response: {
          200: z.object({ blobUrl: z.string().nullable() }),
          404: ErrorResponseSchema
        }
      }
    },
    async (request, reply) => {
      const { id } = request.params;

      const [report] = await db
        .select({ replayBlobKey: reports.replayBlobKey })
        .from(reports)
        .where(eq(reports.id, id))
        .limit(1);

      if (!report) {
        return reply.code(404).send({ error: "report_not_found" });
      }

      if (!report.replayBlobKey) {
        return reply.code(200).send({ blobUrl: null });
      }

      const blobUrl = await presignReplayDownload(id);
      return reply.code(200).send({ blobUrl });
    }
  );
};
