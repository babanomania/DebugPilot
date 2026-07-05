import type { FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { db } from "./db/client.js";
import { projects } from "./db/schema.js";
import { env } from "./env.js";

export type AuthedProject = typeof projects.$inferSelect;

declare module "fastify" {
  interface FastifyRequest {
    project?: AuthedProject;
  }
}

export async function findProjectByApiKey(
  apiKey: string
): Promise<AuthedProject | undefined> {
  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.apiKey, apiKey))
    .limit(1);
  return project;
}

export async function requireProjectKey(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const apiKey = request.headers["x-dp-project-key"];
  if (typeof apiKey !== "string" || apiKey.length === 0) {
    await reply.code(401).send({ error: "missing_project_key" });
    return;
  }

  const project = await findProjectByApiKey(apiKey);

  if (!project) {
    await reply.code(401).send({ error: "invalid_project_key" });
    return;
  }

  request.project = project;
}

/**
 * Gates internal-only routes (e.g. the replay blob-url endpoint) that
 * apps/agent calls. Separate from project-key auth: this is a single shared
 * secret between our own services, never issued to SDK customers.
 */
export async function requireInternalKey(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const key = request.headers["x-dp-internal-key"];
  if (typeof key !== "string" || key.length === 0 || key !== env.internalApiKey) {
    await reply.code(401).send({ error: "invalid_internal_key" });
    return;
  }
}
