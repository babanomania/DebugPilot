import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import type { Breadcrumb, ConsoleEntry, ErrorTrigger, NetworkEntry } from "@debugpilot/shared";
import {
  guardUserPII,
  maskFreeText,
  maskJsonText,
  maskStructuredValue,
  resolveMaskingConfig
} from "@debugpilot/masking";
import { RingBuffer } from "./ringBuffer.js";
import { ReplayBuffer } from "./replayBuffer.js";
import { patchNetwork } from "./capture/network.js";
import { patchConsole } from "./capture/console.js";
import { patchBreadcrumbs } from "./capture/breadcrumbs.js";
import { installGlobalErrorListeners, matchNetworkTrigger, triggerSignature } from "./triggers.js";
import { buildEnvironment } from "./environment.js";
import { DebugOverlay } from "./DebugOverlay.js";
import { TriggerDebouncer } from "./debounce.js";
import { uploadReport } from "./upload/uploadReport.js";
import { sendHeartbeat } from "./upload/heartbeat.js";
// Lazy-loaded (PLAN.md §7.1): most sessions never trigger an error, so the
// default consent card / toast markup shouldn't cost bytes on the initial
// parse. Only downloaded the moment a prompt actually needs to render.
const DefaultConsentPrompt = lazy(() =>
  import("./consent/DefaultConsentPrompt.js").then((m) => ({ default: m.DefaultConsentPrompt }))
);
const ReportSentToast = lazy(() =>
  import("./consent/ReportSentToast.js").then((m) => ({ default: m.ReportSentToast }))
);
import {
  DEFAULT_BUFFER_SECONDS,
  DEFAULT_CONSENT_MODE,
  DEFAULT_ERROR_TRIGGERS,
  DEFAULT_MAX_REPLAY_BYTES,
  DEFAULT_PROMPT_DEBOUNCE_MS
} from "./types.js";
import type {
  DebugPilotContextValue,
  DebugPilotInternalContextValue,
  DebugPilotProviderProps,
  DebugPilotUser,
  PendingReport
} from "./types.js";

export const DebugPilotInternalContext = createContext<DebugPilotInternalContextValue | null>(null);
const DebugPilotContext = createContext<DebugPilotContextValue | null>(null);

export function useDebugPilot(): DebugPilotContextValue {
  const ctx = useContext(DebugPilotContext);
  if (!ctx) {
    throw new Error("useDebugPilot() must be called within a <DebugPilotProvider>.");
  }
  return ctx;
}

const MAX_PENDING_REPORTS = 20;

export function DebugPilotProvider(props: DebugPilotProviderProps) {
  const { children, bufferSeconds = DEFAULT_BUFFER_SECONDS } = props;

  const captureConfig = useMemo(
    () => ({ network: true, console: true, replay: true, ...props.capture }),
    [props.capture]
  );

  const errorTriggersConfigRef = useRef({ ...DEFAULT_ERROR_TRIGGERS, ...props.errorTriggers });
  errorTriggersConfigRef.current = { ...DEFAULT_ERROR_TRIGGERS, ...props.errorTriggers };

  const maskingConfigRef = useRef(resolveMaskingConfig(props.masking));
  maskingConfigRef.current = resolveMaskingConfig(props.masking);

  const consentConfigRef = useRef({ mode: DEFAULT_CONSENT_MODE, ...props.consent });
  consentConfigRef.current = { mode: DEFAULT_CONSENT_MODE, ...props.consent };

  const uploadOptionsRef = useRef({
    endpoint: props.endpoint,
    projectKey: props.projectKey,
    appVersion: props.appVersion,
    onReportCreated: props.onReportCreated,
    debug: props.debug
  });
  uploadOptionsRef.current = {
    endpoint: props.endpoint,
    projectKey: props.projectKey,
    appVersion: props.appVersion,
    onReportCreated: props.onReportCreated,
    debug: props.debug
  };

  const networkBufferRef = useRef<RingBuffer<NetworkEntry>>();
  const consoleBufferRef = useRef<RingBuffer<ConsoleEntry>>();
  const breadcrumbBufferRef = useRef<RingBuffer<Breadcrumb>>();
  const replayBufferRef = useRef<ReplayBuffer>();
  const debouncerRef = useRef<TriggerDebouncer>();
  const userRef = useRef<DebugPilotUser | null>(null);
  const pendingReportsRef = useRef<PendingReport[]>([]);
  /** Telemetry counter only — never sent with content (CLAUDE.md §3.4). */
  const declinedCountRef = useRef(0);
  const [, forceTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const [activePrompt, setActivePrompt] = useState<PendingReport | null>(null);
  const [sentToastReportId, setSentToastReportId] = useState<string | null>(null);

  if (!networkBufferRef.current) {
    networkBufferRef.current = new RingBuffer<NetworkEntry>({ maxAgeMs: bufferSeconds * 1000 });
  }
  if (!consoleBufferRef.current) {
    consoleBufferRef.current = new RingBuffer<ConsoleEntry>({ maxAgeMs: bufferSeconds * 1000 });
  }
  if (!breadcrumbBufferRef.current) {
    breadcrumbBufferRef.current = new RingBuffer<Breadcrumb>({ maxAgeMs: bufferSeconds * 1000 });
  }
  if (!replayBufferRef.current) {
    replayBufferRef.current = new ReplayBuffer({
      bufferSeconds,
      maxBytes: DEFAULT_MAX_REPLAY_BYTES,
      maskingConfig: maskingConfigRef.current
    });
  }
  if (!debouncerRef.current) {
    debouncerRef.current = new TriggerDebouncer(DEFAULT_PROMPT_DEBOUNCE_MS);
  }

  const freeze = useCallback((trigger: ErrorTrigger): PendingReport => {
    const report: PendingReport = {
      reportId: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      trigger,
      environment: buildEnvironment(),
      breadcrumbs: breadcrumbBufferRef.current!.snapshot(),
      network: networkBufferRef.current!.snapshot(),
      console: consoleBufferRef.current!.snapshot(),
      replayEvents: replayBufferRef.current!.snapshot()
    };
    pendingReportsRef.current = [report, ...pendingReportsRef.current].slice(0, MAX_PENDING_REPORTS);
    forceTick((t) => t + 1);
    return report;
  }, []);

  const doUpload = useCallback(async (report: PendingReport, metadataOnly: boolean) => {
    const options = uploadOptionsRef.current;
    if (!options.endpoint) {
      console.warn("[DebugPilot] No `endpoint` configured — report was frozen locally but not uploaded.");
      return;
    }
    try {
      const reportId = await uploadReport(report, {
        endpoint: options.endpoint,
        projectKey: options.projectKey,
        consentMode: consentConfigRef.current.mode ?? DEFAULT_CONSENT_MODE,
        appVersion: options.appVersion,
        userId: userRef.current?.id,
        userCohort: userRef.current?.cohort,
        metadataOnly
      });
      options.onReportCreated?.(reportId);
      if (!consentConfigRef.current.promptComponent) {
        setSentToastReportId(reportId);
      }
    } catch (err) {
      // Degrade silently by default (PLAN.md §7.2: ingest down shouldn't spam
      // the host app's console) — uploadReport already retries transient
      // failures internally, so anything reaching here survived those retries
      // and genuinely couldn't be delivered. Only surface it in debug mode.
      if (options.debug) {
        console.warn("[DebugPilot] report upload failed:", err);
      }
    }
  }, []);

  /**
   * Single entry point for every trigger (automatic or manual). Always freezes locally
   * first (local state / debug overlay always reflect the latest trigger), then decides
   * whether to prompt/auto-upload/do-nothing based on consent.mode (PLAN.md §3.1/§3.4):
   * - "manual": automatic (non-reportBug) triggers stop here — no prompt, no upload.
   * - "silent": uploads metadata immediately, no replay blob, no prompt.
   * - "prompt" (default): shows the consent prompt (custom or default UI).
   * A debounce window prevents re-prompting/re-uploading for the same signature-ish
   * trigger firing repeatedly in a short window.
   */
  const processTrigger = useCallback(
    (trigger: ErrorTrigger) => {
      const report = freeze(trigger);
      const mode = consentConfigRef.current.mode ?? DEFAULT_CONSENT_MODE;

      if (mode === "manual" && trigger.kind !== "manual") {
        return;
      }

      if (!debouncerRef.current!.shouldFire(triggerSignature(trigger))) {
        return;
      }

      if (mode === "silent") {
        void doUpload(report, true);
        return;
      }

      setActivePrompt((current) => current ?? report);
    },
    [freeze, doUpload]
  );

  useEffect(() => {
    if (paused) return undefined;

    const cleanups: Array<() => void> = [];

    if (captureConfig.network) {
      cleanups.push(
        patchNetwork({
          // The SDK's own traffic to its own ingest endpoint (heartbeat,
          // report/replay uploads) must never show up in the user's own
          // network buffer/timeline — see the comment on ignoreUrlPrefixes.
          ignoreUrlPrefixes: uploadOptionsRef.current.endpoint
            ? [uploadOptionsRef.current.endpoint]
            : [],
          onEntry: (entry) => {
            const maskedEntry: NetworkEntry = {
              ...entry,
              requestBody:
                entry.requestBody !== null
                  ? maskJsonText(entry.requestBody, maskingConfigRef.current)
                  : null,
              responseBody:
                entry.responseBody !== null
                  ? maskJsonText(entry.responseBody, maskingConfigRef.current)
                  : null
            };
            networkBufferRef.current!.push(maskedEntry);
            const trigger = matchNetworkTrigger(maskedEntry, errorTriggersConfigRef.current);
            if (trigger) processTrigger(trigger);
          }
        })
      );
    }

    if (captureConfig.console) {
      cleanups.push(
        patchConsole({
          onEntry: (entry) => {
            consoleBufferRef.current!.push({
              ...entry,
              args: entry.args.map((arg) => maskFreeText(arg, maskingConfigRef.current))
            });
          }
        })
      );
    }

    cleanups.push(
      patchBreadcrumbs({
        onBreadcrumb: (crumb) => {
          breadcrumbBufferRef.current!.push({
            ...crumb,
            label: maskFreeText(crumb.label, maskingConfigRef.current),
            data: crumb.data
              ? (maskStructuredValue(crumb.data, maskingConfigRef.current) as Record<string, unknown>)
              : crumb.data
          });
        }
      })
    );

    if (errorTriggersConfigRef.current.unhandledExceptions) {
      cleanups.push(
        installGlobalErrorListeners({
          onException: (trigger, message) => {
            consoleBufferRef.current!.push({
              id: crypto.randomUUID(),
              timestamp: Date.now(),
              level: "error",
              args: [maskFreeText(message, maskingConfigRef.current)]
            });
            processTrigger(trigger);
          }
        })
      );
    }

    if (captureConfig.replay) {
      void replayBufferRef.current!.start();
      cleanups.push(() => replayBufferRef.current!.stop());
    }

    return () => cleanups.forEach((cleanup) => cleanup());
  }, [paused, captureConfig.network, captureConfig.console, captureConfig.replay, processTrigger]);

  // One ping per session start, not tied to pause/resume or config changes —
  // deliberately separate from the capture-setup effect above (PLAN.md §6.1).
  useEffect(() => {
    const options = uploadOptionsRef.current;
    if (!options.endpoint) return;
    void sendHeartbeat({
      endpoint: options.endpoint,
      projectKey: options.projectKey,
      appVersion: options.appVersion
    });
  }, []);

  const triggerBoundary = useCallback(
    (errorName: string, message: string, componentStack?: string) => {
      if (!errorTriggersConfigRef.current.errorBoundaries) return;
      processTrigger({ kind: "boundary", timestamp: Date.now(), errorName, message, componentStack });
    },
    [processTrigger]
  );

  const handleAcceptPrompt = useCallback(() => {
    // Read + clear as two separate steps rather than doing the upload inside the
    // setActivePrompt updater — React 18 StrictMode intentionally double-invokes
    // updater functions in dev to catch impure ones, which was double-firing the
    // upload (and onReportCreated) for a single click.
    if (activePrompt) void doUpload(activePrompt, false);
    setActivePrompt(null);
  }, [activePrompt, doUpload]);

  const handleDeclinePrompt = useCallback(() => {
    // Decline destroys the PendingReport and leaves zero trace: only a local counter
    // increments, no network call of any kind is made (CLAUDE.md §3/§10).
    declinedCountRef.current += 1;
    setActivePrompt(null);
  }, []);

  const contextValue = useMemo<DebugPilotContextValue>(
    () => ({
      reportBug: (note) => {
        processTrigger({ kind: "manual", timestamp: Date.now(), note });
      },
      addBreadcrumb: (label, data) => {
        breadcrumbBufferRef.current!.push({
          id: crypto.randomUUID(),
          timestamp: Date.now(),
          label: maskFreeText(label, maskingConfigRef.current),
          kind: "manual",
          data: data ? (maskStructuredValue(data, maskingConfigRef.current) as Record<string, unknown>) : data
        });
      },
      setUser: (user) => {
        const { sanitized, droppedKeys } = guardUserPII(user);
        if (droppedKeys.length > 0) {
          console.warn(
            `[DebugPilot] setUser(): dropped PII-like key(s) [${droppedKeys.join(", ")}]. ` +
              "Pass { allowPII: true } to keep them."
          );
        }
        userRef.current = sanitized as DebugPilotUser;
      },
      pause: () => setPaused(true),
      resume: () => setPaused(false)
    }),
    [processTrigger]
  );

  const internalContextValue = useMemo<DebugPilotInternalContextValue>(
    () => ({ triggerBoundary }),
    [triggerBoundary]
  );

  const getDebugSnapshot = useCallback(
    () => ({
      network: networkBufferRef.current!.snapshot(),
      console: consoleBufferRef.current!.snapshot(),
      breadcrumbs: breadcrumbBufferRef.current!.snapshot(),
      replayEventCount: replayBufferRef.current!.snapshot().length,
      pendingReports: pendingReportsRef.current
    }),
    []
  );

  const PromptComponent = props.consent?.promptComponent;

  return (
    <DebugPilotContext.Provider value={contextValue}>
      <DebugPilotInternalContext.Provider value={internalContextValue}>
        {children}
        {props.debug ? <DebugOverlay getSnapshot={getDebugSnapshot} /> : null}
        {activePrompt ? (
          PromptComponent ? (
            <PromptComponent onAccept={handleAcceptPrompt} onDecline={handleDeclinePrompt} />
          ) : (
            <Suspense fallback={null}>
              <DefaultConsentPrompt onAccept={handleAcceptPrompt} onDecline={handleDeclinePrompt} />
            </Suspense>
          )
        ) : null}
        {sentToastReportId && !PromptComponent ? (
          <Suspense fallback={null}>
            <ReportSentToast reportId={sentToastReportId} onDismiss={() => setSentToastReportId(null)} />
          </Suspense>
        ) : null}
      </DebugPilotInternalContext.Provider>
    </DebugPilotContext.Provider>
  );
}
