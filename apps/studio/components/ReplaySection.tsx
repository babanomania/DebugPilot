"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import "rrweb/dist/style.css";
import type { TimelineLine } from "@/lib/timeline";
import type { ReproStep } from "@/lib/issueDetail";

interface RRwebReplayer {
  play: (timeOffset?: number) => void;
  pause: (timeOffset?: number) => void;
  getCurrentTime: () => number;
  getMetaData: () => { startTime: number; endTime: number; totalTime: number };
  setConfig: (config: { speed?: number }) => void;
  destroy: () => void;
}

interface RRwebEvent {
  type: number;
  timestamp: number;
  data?: { width?: number; height?: number };
}

const RRWEB_META_EVENT_TYPE = 4;
const DEFAULT_RECORDED_SIZE = { width: 1280, height: 800 };
const SPEED_OPTIONS = [1, 2, 4] as const;

const KIND_COLORS: Record<TimelineLine["kind"], string> = {
  breadcrumb: "border-l-indigo-400",
  network: "border-l-blue-400",
  console: "border-l-slate-300 dark:border-l-slate-600",
  trigger: "border-l-red-400"
};

const MARKER_COLORS: Record<TimelineLine["kind"], string> = {
  breadcrumb: "bg-indigo-500",
  network: "bg-blue-500",
  console: "bg-slate-400",
  trigger: "bg-red-500"
};

type ReplayLoadState = "loading" | "ready" | "no_replay" | "error";

function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function getRecordedSize(events: RRwebEvent[]): { width: number; height: number } {
  const meta = events.find((event) => event.type === RRWEB_META_EVENT_TYPE);
  if (meta?.data?.width && meta.data.height) {
    return { width: meta.data.width, height: meta.data.height };
  }
  return DEFAULT_RECORDED_SIZE;
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
      <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
    </svg>
  );
}

function RestartIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 109-9 9 9 0 00-7 3.3M3 4v4h4" />
    </svg>
  );
}

export function ReplaySection({
  reportId,
  reproSteps,
  timeline
}: {
  reportId: string;
  reproSteps: ReproStep[];
  timeline: TimelineLine[];
}) {
  const [highlightedLine, setHighlightedLine] = useState<number | null>(null);
  const [loadState, setLoadState] = useState<ReplayLoadState>("loading");
  const [firstEventTimestamp, setFirstEventTimestamp] = useState<number | null>(null);
  const [totalTime, setTotalTime] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);

  const frameBodyRef = useRef<HTMLDivElement>(null);
  const replayerRef = useRef<RRwebReplayer | null>(null);
  const recordedSizeRef = useRef(DEFAULT_RECORDED_SIZE);
  const lastScrolledLineRef = useRef<number | null>(null);

  // Scale the native-size rrweb output down to fit the browser-frame body.
  // Transforms don't affect layout, so we also set the body's height to the
  // scaled height and clip the overflow (the frame is fixed aspect ratio).
  const applyScale = useCallback(() => {
    const body = frameBodyRef.current;
    const wrapper = body?.querySelector<HTMLElement>(".replayer-wrapper");
    if (!body || !wrapper) return;

    const { width, height } = recordedSizeRef.current;
    if (!width || !height || body.clientWidth === 0) return;

    const scale = body.clientWidth / width;
    wrapper.style.transform = `scale(${scale})`;
    wrapper.style.transformOrigin = "top left";
    body.style.height = `${height * scale}px`;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let created: RRwebReplayer | null = null;

    async function load() {
      const response = await fetch(`/api/reports/${reportId}/replay`);
      if (cancelled) return;

      if (response.status === 404) {
        setLoadState("no_replay");
        return;
      }
      if (!response.ok) {
        setLoadState("error");
        return;
      }

      const { events } = (await response.json()) as { events: RRwebEvent[] };
      if (cancelled || !frameBodyRef.current || events.length === 0) {
        setLoadState("no_replay");
        return;
      }

      // rrweb-player (the Svelte-compiled wrapper) never actually bound its
      // internal Controller/Replayer refs in this Next.js/React embedding —
      // every imperative call threw "Cannot read properties of undefined"
      // even against real recordings. rrweb's own Replayer is the
      // framework-agnostic engine underneath it and works directly; we build
      // our own browser-chrome + media controls around it.
      const { Replayer } = await import("rrweb");
      if (cancelled || !frameBodyRef.current) return;

      recordedSizeRef.current = getRecordedSize(events);

      const replayer = new Replayer(events as never, {
        root: frameBodyRef.current,
        speed,
        mouseTail: false
      });
      replayer.pause(0);
      created = replayer as unknown as RRwebReplayer;
      replayerRef.current = created;

      setFirstEventTimestamp(events[0]!.timestamp);
      setTotalTime(replayer.getMetaData().totalTime);
      setCurrentTime(0);
      setLoadState("ready");
      applyScale();
    }

    void load();

    return () => {
      cancelled = true;
      // Fully tear the replayer down — pause() stops its internal timer and
      // destroy() releases it. Without this, React Strict Mode's dev
      // double-mount leaves an orphaned instance whose timer keeps running.
      try {
        created?.pause();
        created?.destroy();
      } catch {
        // already torn down
      }
      replayerRef.current = null;
      frameBodyRef.current?.replaceChildren();
    };
    // `speed` intentionally excluded — it's applied imperatively via setConfig;
    // recreating the replayer on a speed change would restart the recording.
  }, [reportId, applyScale]);

  // Keep the player fitting its container as the layout resizes.
  useEffect(() => {
    const body = frameBodyRef.current;
    if (!body || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => applyScale());
    observer.observe(body);
    return () => observer.disconnect();
  }, [applyScale, loadState]);

  const focusTimelineLine = useCallback((line: number) => {
    setHighlightedLine(line);
    document
      .getElementById(`timeline-line-${line}`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);

  // Drive the progress bar and follow the timeline while playing.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;

    const tick = () => {
      const replayer = replayerRef.current;
      if (!replayer) return;

      const time = replayer.getCurrentTime();
      setCurrentTime(time);

      if (firstEventTimestamp !== null) {
        const absolute = firstEventTimestamp + time;
        let active: number | null = null;
        for (const entry of timeline) {
          if (entry.timestamp <= absolute) active = entry.line;
        }
        if (active !== null && active !== lastScrolledLineRef.current) {
          lastScrolledLineRef.current = active;
          focusTimelineLine(active);
        }
      }

      if (totalTime > 0 && time >= totalTime) {
        setPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, totalTime, firstEventTimestamp, timeline, focusTimelineLine]);

  function seekToOffset(offsetMs: number, resume: boolean) {
    const replayer = replayerRef.current;
    if (!replayer) return;
    const clamped = Math.max(0, Math.min(totalTime, offsetMs));
    try {
      if (resume) {
        replayer.play(clamped);
      } else {
        replayer.pause(clamped);
      }
      setCurrentTime(clamped);
      setPlaying(resume);
    } catch (error) {
      console.error("replay seek failed:", error);
    }
  }

  function seekToLine(line: number) {
    focusTimelineLine(line);
    lastScrolledLineRef.current = line;
    const entry = timeline.find((t) => t.line === line);
    if (entry && firstEventTimestamp !== null) {
      seekToOffset(entry.timestamp - firstEventTimestamp, false);
    }
  }

  function togglePlay() {
    const replayer = replayerRef.current;
    if (!replayer) return;
    try {
      if (playing) {
        replayer.pause();
        setPlaying(false);
      } else {
        // Restart from the beginning if playback already reached the end.
        const from = totalTime > 0 && currentTime >= totalTime - 50 ? 0 : currentTime;
        replayer.play(from);
        setPlaying(true);
      }
    } catch (error) {
      console.error("replay play/pause failed:", error);
    }
  }

  function restart() {
    seekToOffset(0, true);
  }

  function changeSpeed(next: number) {
    setSpeed(next);
    replayerRef.current?.setConfig({ speed: next });
  }

  function handleScrubberClick(event: React.MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const fraction = (event.clientX - rect.left) / rect.width;
    seekToOffset(fraction * totalTime, playing);
  }

  const progressPercent = totalTime > 0 ? Math.min(100, (currentTime / totalTime) * 100) : 0;

  const markerEntries =
    firstEventTimestamp !== null && totalTime > 0
      ? timeline
          .filter((t) => t.kind !== "console")
          .map((t) => ({
            ...t,
            percent: Math.min(
              100,
              Math.max(0, ((t.timestamp - firstEventTimestamp) / totalTime) * 100)
            )
          }))
      : [];

  // Address-bar route: latest "Navigated to …" breadcrumb at the current time.
  let currentRoute = "/";
  if (firstEventTimestamp !== null) {
    const absolute = firstEventTimestamp + currentTime;
    for (const entry of timeline) {
      if (entry.kind !== "breadcrumb" || entry.timestamp > absolute) continue;
      const match = /^Navigated to (.+)$/.exec(entry.text);
      if (match) currentRoute = match[1]!;
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Repro steps</h2>
          {reproSteps.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No repro steps yet.</p>
          ) : (
            <ol className="space-y-2">
              {reproSteps.map((step) => (
                <li key={step.step}>
                  <button
                    type="button"
                    onClick={() => seekToLine(step.timelineLine)}
                    data-testid={`repro-step-${step.step}`}
                    className={
                      "w-full rounded-lg border px-3 py-2 text-left text-sm shadow-sm transition-colors " +
                      (highlightedLine === step.timelineLine
                        ? "border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-900/30"
                        : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700/50")
                    }
                  >
                    <span className="mr-2 font-semibold text-slate-400 dark:text-slate-500">
                      {step.step}.
                    </span>
                    <span className="text-slate-700 dark:text-slate-200">{step.description}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Timeline</h2>
          <div className="max-h-96 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800">
            {timeline.map((entry) => (
              <div
                key={entry.line}
                id={`timeline-line-${entry.line}`}
                className={
                  `border-l-4 px-2 py-1 text-xs ${KIND_COLORS[entry.kind]} ` +
                  (highlightedLine === entry.line
                    ? "bg-indigo-50 dark:bg-indigo-900/30"
                    : "text-slate-600 dark:text-slate-300")
                }
              >
                <span className="mr-1.5 font-mono text-slate-400 dark:text-slate-500">{entry.line}</span>
                <span className="mr-1.5 uppercase text-slate-400 dark:text-slate-500">[{entry.kind}]</span>
                {entry.text}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Replay</h2>

        {loadState === "no_replay" && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No replay recorded for this report (silent-mode consent or the blob wasn&apos;t uploaded).
          </p>
        )}
        {loadState === "error" && (
          <p className="text-sm text-red-600 dark:text-red-400">Failed to load the replay.</p>
        )}

        {(loadState === "loading" || loadState === "ready") && (
          <div className="mx-auto max-w-3xl overflow-hidden rounded-xl border border-slate-300 shadow-lg dark:border-slate-700">
            {/* Browser chrome */}
            <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-100 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full bg-red-400" />
                <span className="h-3 w-3 rounded-full bg-amber-400" />
                <span className="h-3 w-3 rounded-full bg-green-400" />
              </div>
              <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3 shrink-0">
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path strokeLinecap="round" d="M8 11V7a4 4 0 018 0v4" />
                </svg>
                <span className="truncate" data-testid="replay-address-bar">
                  {currentRoute}
                </span>
              </div>
            </div>

            {/* Replay surface */}
            <div className="relative bg-white dark:bg-slate-950">
              <div
                ref={frameBodyRef}
                data-testid="replay-player"
                className="relative min-h-[240px] overflow-hidden bg-white"
              />
              {loadState === "loading" && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/80 dark:bg-slate-950/80">
                  <span className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600 dark:border-slate-600" />
                    Loading replay…
                  </span>
                </div>
              )}
            </div>

            {/* Control bar */}
            <div className="flex items-center gap-3 bg-slate-900 px-3 py-2.5 text-slate-200">
              <button
                type="button"
                onClick={togglePlay}
                data-testid="replay-toggle-play"
                aria-label={playing ? "Pause" : "Play"}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white transition-colors hover:bg-indigo-500"
              >
                {playing ? <PauseIcon /> : <PlayIcon />}
              </button>
              <button
                type="button"
                onClick={restart}
                data-testid="replay-restart"
                aria-label="Restart"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
              >
                <RestartIcon />
              </button>

              <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">
                {formatTime(currentTime)}
              </span>

              {/* Scrubber */}
              <div
                onClick={handleScrubberClick}
                data-testid="replay-scrubber"
                className="group relative h-6 flex-1 cursor-pointer"
              >
                <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-slate-700">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-indigo-500"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                {markerEntries.map((entry) => (
                  <button
                    key={entry.line}
                    type="button"
                    title={entry.text}
                    onClick={(event) => {
                      event.stopPropagation();
                      seekToLine(entry.line);
                    }}
                    style={{ left: `${entry.percent}%` }}
                    className={`absolute top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full ${MARKER_COLORS[entry.kind]}`}
                  />
                ))}
                <div
                  className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow ring-2 ring-indigo-500"
                  style={{ left: `${progressPercent}%` }}
                />
              </div>

              <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">
                {formatTime(totalTime)}
              </span>

              {/* Speed */}
              <div className="flex shrink-0 items-center gap-0.5 rounded-md bg-slate-800 p-0.5">
                {SPEED_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => changeSpeed(option)}
                    data-testid={`replay-speed-${option}`}
                    className={
                      "rounded px-1.5 py-0.5 text-xs font-medium transition-colors " +
                      (speed === option
                        ? "bg-indigo-600 text-white"
                        : "text-slate-400 hover:text-white")
                    }
                  >
                    {option}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
