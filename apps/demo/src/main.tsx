import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DebugPilotErrorBoundary, DebugPilotProvider } from "@debugpilot/react";
import type { ConsentMode } from "@debugpilot/react";
import { App } from "./App";
import { getAppVersion } from "./version";
import "./index.css";

const params = new URLSearchParams(window.location.search);
const debug = params.get("debug") === "1";
const consentParam = params.get("consent");
const consentMode: ConsentMode =
  consentParam === "silent" || consentParam === "manual" ? consentParam : "prompt";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DebugPilotProvider
      projectKey="dp_live_demo123"
      endpoint="http://localhost:4000"
      appVersion={getAppVersion()}
      bufferSeconds={120}
      debug={debug}
      masking={{ mode: "smart", patterns: "in" }}
      consent={{ mode: consentMode }}
      errorTriggers={{
        httpStatuses: [500, 502, 503, 504],
        networkFailures: true,
        unhandledExceptions: true,
        errorBoundaries: true
      }}
      onReportCreated={(reportId) => {
        console.log(`[demo] report created: ${reportId}`);
      }}
    >
      <DebugPilotErrorBoundary>
        <App />
      </DebugPilotErrorBoundary>
    </DebugPilotProvider>
  </StrictMode>
);
