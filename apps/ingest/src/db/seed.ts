import { randomBytes } from "node:crypto";
import { db, sql } from "./client.js";
import { projects } from "./schema.js";

const DEMO_API_KEY = process.env.DEMO_PROJECT_API_KEY ?? `dp_live_${randomBytes(16).toString("hex")}`;

const [project] = await db
  .insert(projects)
  .values({ name: "Demo Insurance App", apiKey: DEMO_API_KEY })
  .onConflictDoNothing({ target: projects.apiKey })
  .returning();

if (project) {
  console.log(`Seeded project "${project.name}" with API key: ${project.apiKey}`);
} else {
  console.log(`Project with API key ${DEMO_API_KEY} already exists.`);
}

await sql.end();
