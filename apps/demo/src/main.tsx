import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DebugPilotErrorBoundary, DebugPilotProvider } from "@debugpilot/react";
import { App } from "./App";

const debug = new URLSearchParams(window.location.search).get("debug") === "1";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DebugPilotProvider
      projectKey="dp_live_demo123"
      bufferSeconds={120}
      debug={debug}
      masking={{ mode: "smart", patterns: "in" }}
      errorTriggers={{
        httpStatuses: [500, 502, 503, 504],
        networkFailures: true,
        unhandledExceptions: true,
        errorBoundaries: true
      }}
    >
      <DebugPilotErrorBoundary>
        <App />
      </DebugPilotErrorBoundary>
    </DebugPilotProvider>
  </StrictMode>
);
