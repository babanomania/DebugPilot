import type { Plugin } from "vite";

function randomPolicyId(): string {
  return `POL-${Math.floor(100000 + Math.random() * 900000)}`;
}

/**
 * Dev-only mock backend for the demo insurance flow. Lives as Vite middleware
 * (rather than a separate express process) so `pnpm dev:demo` stays single-process.
 * Bug behavior is driven by `?bug=` on the submit request itself, mirroring the
 * page's own `?bug=` query param (see PLAN.md Phase 0.5).
 */
export function mockApiPlugin(): Plugin {
  return {
    name: "debugpilot-mock-api",
    configureServer(server) {
      server.middlewares.use("/api/submit", (req, res, next) => {
        if (req.method !== "POST") {
          next();
          return;
        }

        const url = new URL(req.url ?? "", "http://localhost");
        const bug = url.searchParams.get("bug");

        if (bug === "500") {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: "internal_server_error" }));
          return;
        }

        if (bug === "timeout") {
          // Deliberately never respond within any reasonable client timeout.
          setTimeout(() => {
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ status: "ok", policyId: randomPolicyId() }));
          }, 30_000);
          return;
        }

        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ status: "ok", policyId: randomPolicyId() }));
      });
    }
  };
}
