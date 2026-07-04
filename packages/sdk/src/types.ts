import type { ComponentType, ReactNode } from "react";
import type { Breadcrumb, ConsoleEntry, Environment, ErrorTrigger, NetworkEntry } from "@debugpilot/shared";
import type { MaskingConfig, MaskingMode } from "@debugpilot/masking";
import type { eventWithTime } from "@rrweb/types";

export type { MaskingConfig, MaskingMode };

export type ConsentMode = "prompt" | "silent" | "manual";

export interface ConsentPromptProps {
  onAccept: () => void;
  onDecline: () => void;
}

export interface ConsentConfig {
  mode?: ConsentMode;
  promptComponent?: ComponentType<ConsentPromptProps>;
}

export interface CaptureConfig {
  network?: boolean;
  console?: boolean;
  replay?: boolean;
}

export interface ErrorTriggersConfig {
  httpStatuses?: number[];
  networkFailures?: boolean;
  unhandledExceptions?: boolean;
  errorBoundaries?: boolean;
}

export interface DebugPilotProviderProps {
  projectKey: string;
  endpoint?: string;
  /** Sent on every report (CLAUDE.md §5); powers the Phase 6 fix-verification loop. */
  appVersion?: string;
  bufferSeconds?: number;
  capture?: CaptureConfig;
  masking?: MaskingConfig;
  consent?: ConsentConfig;
  errorTriggers?: ErrorTriggersConfig;
  onReportCreated?: (reportId: string) => void;
  /** Dev-only debug overlay showing buffer/trigger state (see PLAN.md Phase 1.8). */
  debug?: boolean;
  children: ReactNode;
}

export interface DebugPilotUser {
  id: string;
  cohort?: string;
  /** Explicitly opt back in to email/name/phone keys the PII guard would otherwise drop. */
  allowPII?: boolean;
  [key: string]: unknown;
}

export interface DebugPilotContextValue {
  reportBug: (note?: string) => void;
  addBreadcrumb: (label: string, data?: Record<string, unknown>) => void;
  setUser: (user: DebugPilotUser) => void;
  pause: () => void;
  resume: () => void;
}

/** Internal-only capability surface, consumed by DebugPilotErrorBoundary. Not part of the public API. */
export interface DebugPilotInternalContextValue {
  triggerBoundary: (errorName: string, message: string, componentStack?: string) => void;
}

export const DEFAULT_BUFFER_SECONDS = 120;
export const DEFAULT_MAX_REPLAY_BYTES = 5 * 1024 * 1024;

export const DEFAULT_ERROR_TRIGGERS: Required<ErrorTriggersConfig> = {
  httpStatuses: [500, 502, 503, 504],
  networkFailures: true,
  unhandledExceptions: true,
  errorBoundaries: true
};

export const DEFAULT_CONSENT_MODE: ConsentMode = "prompt";
/** Same signature-ish trigger within this window doesn't re-prompt (PLAN.md §3.4). */
export const DEFAULT_PROMPT_DEBOUNCE_MS = 30_000;

/**
 * The buffer frozen at trigger time. Not uploaded yet (Phase 3 adds consent + upload) —
 * for now it's the unit that the debug overlay renders and future phases consume.
 */
export interface PendingReport {
  reportId: string;
  createdAt: string;
  trigger: ErrorTrigger;
  environment: Environment;
  breadcrumbs: Breadcrumb[];
  network: NetworkEntry[];
  console: ConsoleEntry[];
  replayEvents: eventWithTime[];
}

export type { ErrorTrigger };
