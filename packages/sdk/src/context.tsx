import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import type { Breadcrumb, ConsoleEntry, ErrorTrigger, NetworkEntry } from "@debugpilot/shared";
import { RingBuffer } from "./ringBuffer.js";
import { ReplayBuffer } from "./replayBuffer.js";
import { patchNetwork } from "./capture/network.js";
import { patchConsole } from "./capture/console.js";
import { patchBreadcrumbs } from "./capture/breadcrumbs.js";
import { installGlobalErrorListeners, matchNetworkTrigger } from "./triggers.js";
import { buildEnvironment } from "./environment.js";
import { DebugOverlay } from "./DebugOverlay.js";
import { DEFAULT_BUFFER_SECONDS, DEFAULT_ERROR_TRIGGERS, DEFAULT_MAX_REPLAY_BYTES } from "./types.js";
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

  const networkBufferRef = useRef<RingBuffer<NetworkEntry>>();
  const consoleBufferRef = useRef<RingBuffer<ConsoleEntry>>();
  const breadcrumbBufferRef = useRef<RingBuffer<Breadcrumb>>();
  const replayBufferRef = useRef<ReplayBuffer>();
  const userRef = useRef<DebugPilotUser | null>(null);
  const pendingReportsRef = useRef<PendingReport[]>([]);
  const [, forceTick] = useState(0);
  const [paused, setPaused] = useState(false);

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
    replayBufferRef.current = new ReplayBuffer({ bufferSeconds, maxBytes: DEFAULT_MAX_REPLAY_BYTES });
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

  useEffect(() => {
    if (paused) return undefined;

    const cleanups: Array<() => void> = [];

    if (captureConfig.network) {
      cleanups.push(
        patchNetwork({
          onEntry: (entry) => {
            networkBufferRef.current!.push(entry);
            const trigger = matchNetworkTrigger(entry, errorTriggersConfigRef.current);
            if (trigger) freeze(trigger);
          }
        })
      );
    }

    if (captureConfig.console) {
      cleanups.push(patchConsole({ onEntry: (entry) => consoleBufferRef.current!.push(entry) }));
    }

    cleanups.push(
      patchBreadcrumbs({ onBreadcrumb: (crumb) => breadcrumbBufferRef.current!.push(crumb) })
    );

    if (errorTriggersConfigRef.current.unhandledExceptions) {
      cleanups.push(
        installGlobalErrorListeners({
          onException: (trigger, message) => {
            consoleBufferRef.current!.push({
              id: crypto.randomUUID(),
              timestamp: Date.now(),
              level: "error",
              args: [message]
            });
            freeze(trigger);
          }
        })
      );
    }

    if (captureConfig.replay) {
      void replayBufferRef.current!.start();
      cleanups.push(() => replayBufferRef.current!.stop());
    }

    return () => cleanups.forEach((cleanup) => cleanup());
  }, [paused, captureConfig.network, captureConfig.console, captureConfig.replay, freeze]);

  const triggerBoundary = useCallback(
    (errorName: string, message: string, componentStack?: string) => {
      if (!errorTriggersConfigRef.current.errorBoundaries) return;
      freeze({ kind: "boundary", timestamp: Date.now(), errorName, message, componentStack });
    },
    [freeze]
  );

  const contextValue = useMemo<DebugPilotContextValue>(
    () => ({
      reportBug: (note) => {
        freeze({ kind: "manual", timestamp: Date.now(), note });
      },
      addBreadcrumb: (label, data) => {
        breadcrumbBufferRef.current!.push({
          id: crypto.randomUUID(),
          timestamp: Date.now(),
          label,
          kind: "manual",
          data
        });
      },
      setUser: (user) => {
        // PII guard (dev-warn + drop email/name/phone keys without allowPII) lands in
        // Phase 2.5 (packages/masking) — this just stores the pseudonymous id for now.
        userRef.current = user;
      },
      pause: () => setPaused(true),
      resume: () => setPaused(false)
    }),
    [freeze]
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

  return (
    <DebugPilotContext.Provider value={contextValue}>
      <DebugPilotInternalContext.Provider value={internalContextValue}>
        {children}
        {props.debug ? <DebugOverlay getSnapshot={getDebugSnapshot} /> : null}
      </DebugPilotInternalContext.Provider>
    </DebugPilotContext.Provider>
  );
}
