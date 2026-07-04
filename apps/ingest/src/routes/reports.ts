import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  CompleteReportRequestSchema,
  CreateReportRequestSchema,
  CreateReportResponseSchema
} from "@debugpilot/shared";
import { db } from "../db/client.js";
import { reports } from "../db/schema.js";
import { requireProjectKey } from "../auth.js";
import { presignReplayUpload, replayBlobKey } from "../storage.js";
import { enqueueTriageJob } from "../queue.js";

export const reportRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  const ErrorResponseSchema = z.object({ error: z.string() });

  app.post(
    "/v1/reports",
    {
      preHandler: requireProjectKey,
      schema: {
        body: CreateReportRequestSchema,
        response: { 200: CreateReportResponseSchema, 500: ErrorResponseSchema }
      }
    },
    async (request, reply) => {
      const project = request.project!;
      const body = request.body;

      const [row] = await db
        .insert(reports)
        .values({
          projectId: project.id,
          sdkVersion: body.sdkVersion,
          appVersion: body.appVersion,
          createdAt: new Date(body.createdAt),
          consent: body.consent,
          trigger: body.trigger,
          environment: body.environment,
          userId: body.user?.id,
          userCohort: body.user?.cohort,
          breadcrumbs: body.breadcrumbs,
          network: body.network,
          console: body.console,
          state: body.state ?? null,
          status: "pending_blob"
        })
        .returning();

      if (!row) {
        return reply.code(500).send({ error: "insert_failed" });
      }

      const replayUploadUrl = await presignReplayUpload(row.id);
      return reply.code(200).send({ reportId: row.id, replayUploadUrl });
    }
  );

  app.post(
    "/v1/reports/:id/complete",
    {
      preHandler: requireProjectKey,
      schema: {
        params: z.object({ id: z.string().uuid() }),
        body: CompleteReportRequestSchema,
        response: {
          200: z.object({ ok: z.literal(true) }),
          404: ErrorResponseSchema
        }
      }
    },
    async (request, reply) => {
      const project = request.project!;
      const { id } = request.params;
      const { replayByteSize } = request.body;

      const [existing] = await db
        .select()
        .from(reports)
        .where(eq(reports.id, id))
        .limit(1);

      if (!existing || existing.projectId !== project.id) {
        return reply.code(404).send({ error: "report_not_found" });
      }

      await db
        .update(reports)
        .set({
          status: "complete",
          // Silent-mode (metadata-only) reports never get a blob uploaded — leave the
          // key null rather than pointing at a MinIO object that doesn't exist.
          replayBlobKey: replayByteSize > 0 ? replayBlobKey(id) : null,
          replayByteSize
        })
        .where(eq(reports.id, id));

      await enqueueTriageJob(id);

      return reply.code(200).send({ ok: true });
    }
  );
};
