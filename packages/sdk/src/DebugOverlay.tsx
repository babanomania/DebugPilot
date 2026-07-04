import { useEffect, useState } from "react";
import type { Breadcrumb, ConsoleEntry, NetworkEntry } from "@debugpilot/shared";
import type { PendingReport } from "./types.js";

export interface DebugOverlaySnapshot {
  network: NetworkEntry[];
  console: ConsoleEntry[];
  breadcrumbs: Breadcrumb[];
  replayEventCount: number;
  pendingReports: PendingReport[];
}

export interface DebugOverlayProps {
  getSnapshot: () => DebugOverlaySnapshot;
}

const POLL_MS = 500;

/** Dev-only verification tool for Phase 1 (PLAN.md §1.8) — buffer sizes, breadcrumbs, trigger log. */
export function DebugOverlay({ getSnapshot }: DebugOverlayProps) {
  const [snapshot, setSnapshot] = useState<DebugOverlaySnapshot>(getSnapshot);

  useEffect(() => {
    const id = window.setInterval(() => setSnapshot(getSnapshot()), POLL_MS);
    return () => window.clearInterval(id);
  }, [getSnapshot]);

  const latest = snapshot.pendingReports[0];

  return (
    <div
      data-testid="dp-debug-overlay"
      style={{
        position: "fixed",
        bottom: 8,
        right: 8,
        zIndex: 2147483647,
        width: 340,
        maxHeight: "60vh",
        overflow: "auto",
        background: "rgba(20, 20, 24, 0.92)",
        color: "#e5e7eb",
        font: "11px/1.4 ui-monospace, Menlo, monospace",
        padding: 10,
        borderRadius: 6
      }}
    >
      <strong>DebugPilot</strong>
      <div data-testid="dp-debug-counts">
        network: {snapshot.network.length} · console: {snapshot.console.length} · breadcrumbs:{" "}
        {snapshot.breadcrumbs.length} · replay events: {snapshot.replayEventCount}
      </div>

      <div style={{ marginTop: 6 }}>
        <strong>last breadcrumbs</strong>
        <ul data-testid="dp-debug-breadcrumbs" style={{ margin: "4px 0", paddingLeft: 16 }}>
          {snapshot.breadcrumbs.slice(-5).map((crumb) => (
            <li key={crumb.id}>{crumb.label}</li>
          ))}
        </ul>
      </div>

      <div style={{ marginTop: 6 }}>
        <strong>trigger log</strong>
        <ul data-testid="dp-debug-triggers" style={{ margin: "4px 0", paddingLeft: 16 }}>
          {snapshot.pendingReports.map((report) => (
            <li key={report.reportId}>
              {report.trigger.kind} @ {new Date(report.createdAt).toLocaleTimeString()}
            </li>
          ))}
        </ul>
      </div>

      {latest ? (
        <pre
          data-testid="dp-debug-pending-report"
          style={{ whiteSpace: "pre-wrap", marginTop: 6, maxHeight: 160, overflow: "auto" }}
        >
          {JSON.stringify(latest, null, 2)}
        </pre>
      ) : null}
    </div>
  );
}
