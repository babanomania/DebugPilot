import { db, sql } from "./client.js";
import { projects } from "./schema.js";

// Fixed, not random: apps/demo/src/main.tsx and apps/agent/fixtures/*.json both
// hardcode this key already, so a fresh clone's first `db:seed` run has to
// produce the same key those already assume, or the demo app's SDK simply
// won't authenticate against a freshly seeded project. Override via
// DEMO_PROJECT_API_KEY only if you need a non-default key for some reason.
const DEMO_API_KEY = process.env.DEMO_PROJECT_API_KEY ?? "dp_live_demo123";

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
