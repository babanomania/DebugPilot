import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const HOST_ID = "debugpilot-toast-host";
const TOAST_STYLES = `
  .dp-toast {
    position: fixed;
    bottom: 16px;
    right: 16px;
    z-index: 2147483647;
    background: #111827;
    color: #f9fafb;
    font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    padding: 10px 14px;
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
  }
`;

export interface ReportSentToastProps {
  reportId: string;
  onDismiss: () => void;
  durationMs?: number;
}

/** "Report sent, id: X" toast shown after a successful upload via the default consent UI (PLAN.md §3.5). */
export function ReportSentToast({ reportId, onDismiss, durationMs = 4000 }: ReportSentToastProps) {
  const [mountNode, setMountNode] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = document.createElement("div");
    host.id = HOST_ID;
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = TOAST_STYLES;
    shadow.appendChild(style);

    const mount = document.createElement("div");
    shadow.appendChild(mount);
    setMountNode(mount);

    return () => {
      host.remove();
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [onDismiss, durationMs]);

  if (!mountNode) return null;

  return createPortal(
    <div className="dp-toast" role="status" data-testid="dp-report-sent-toast">
      Report sent — id: {reportId.slice(0, 8)}
    </div>,
    mountNode
  );
}
