import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { ConsentPromptProps } from "../types.js";

const HOST_ID = "debugpilot-consent-host";

// Scoped inside the shadow root so the host page's CSS can never leak in or bleed out
// (CLAUDE.md §3.1: "shadow DOM to dodge host CSS").
const CONSENT_STYLES = `
  .dp-consent-card {
    position: fixed;
    bottom: 16px;
    right: 16px;
    z-index: 2147483647;
    background: #111827;
    color: #f9fafb;
    font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    padding: 14px 16px;
    border-radius: 10px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
    max-width: 320px;
  }
  .dp-consent-actions {
    margin-top: 10px;
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }
  .dp-consent-actions button {
    font: inherit;
    padding: 6px 12px;
    border-radius: 6px;
    border: none;
    cursor: pointer;
  }
  .dp-consent-actions button.dp-decline {
    background: transparent;
    color: #9ca3af;
  }
  .dp-consent-actions button.dp-accept {
    background: #3b82f6;
    color: white;
    font-weight: 600;
  }
`;

/** Default headless-styled consent prompt (see PLAN.md §3.1). Overridable via consent.promptComponent. */
export function DefaultConsentPrompt({ onAccept, onDecline }: ConsentPromptProps) {
  const [mountNode, setMountNode] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = document.createElement("div");
    host.id = HOST_ID;
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CONSENT_STYLES;
    shadow.appendChild(style);

    const mount = document.createElement("div");
    shadow.appendChild(mount);
    setMountNode(mount);

    return () => {
      host.remove();
    };
  }, []);

  if (!mountNode) return null;

  return createPortal(
    <div className="dp-consent-card" role="dialog" aria-live="polite" data-testid="dp-consent-prompt">
      <p>Something went wrong — share the last 2 minutes with the dev team?</p>
      <div className="dp-consent-actions">
        <button type="button" className="dp-decline" onClick={onDecline} data-testid="dp-consent-decline">
          Not now
        </button>
        <button type="button" className="dp-accept" onClick={onAccept} data-testid="dp-consent-accept">
          Share
        </button>
      </div>
    </div>,
    mountNode
  );
}
