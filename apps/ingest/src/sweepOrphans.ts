import { sweepOrphanReports } from "./orphanSweep.js";
import { sql } from "./db/client.js";

const count = await sweepOrphanReports();
console.log(`Swept ${count} orphaned report(s).`);
await sql.end();
