"use client";

import { useEffect, useRef, useState } from "react";
import "rrweb/dist/style.css";
import type { TimelineLine } from "@/lib/timeline";
import type { ReproStep } from "@/lib/issueDetail";

interface RRwebReplayer {
  play: (timeOffset?: number) => void;
  pause: (timeOffset?: number) => void;
}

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
  const [replayDurationMs, setReplayDurationMs] = useState(0);
  const [playing, setPlaying] = useState(false);

  const playerContainerRef = useRef<HTMLDivElement>(null);
  const replayerRef = useRef<RRwebReplayer | null>(null);

  useEffect(() => {
    let cancelled = false;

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

      const { events } = (await response.json()) as { events: Array<{ timestamp: number }> };
      if (cancelled || !playerContainerRef.current || events.length === 0) {
        setLoadState("no_replay");
        return;
      }

      // rrweb-player (the Svelte-compiled wrapper) never actually bound its
      // internal Controller/Replayer refs in this Next.js/React embedding —
      // every imperative call threw "Cannot read properties of undefined"
      // even against real recordings. rrweb's own Replayer is the
      // framework-agnostic engine underneath it and works directly; we
      // build our own minimal controls around it instead.
      const { Replayer } = await import("rrweb");
      if (cancelled || !playerContainerRef.current) return;

      const replayer = new Replayer(events as never, {
        root: playerContainerRef.current
      });
      replayer.pause(0);
      replayerRef.current = replayer as unknown as RRwebReplayer;

      setFirstEventTimestamp(events[0]!.timestamp);
      setReplayDurationMs(events[events.length - 1]!.timestamp - events[0]!.timestamp);
      setLoadState("ready");
    }

    void load();

    return () => {
      cancelled = true;
      replayerRef.current = null;
      playerContainerRef.current?.replaceChildren();
    };
  }, [reportId]);

  function seekTo(line: number) {
    setHighlightedLine(line);
    document
      .getElementById(`timeline-line-${line}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });

    const entry = timeline.find((t) => t.line === line);
    if (entry && firstEventTimestamp !== null) {
      try {
        replayerRef.current?.pause(Math.max(0, entry.timestamp - firstEventTimestamp));
        setPlaying(false);
      } catch (error) {
        console.error("replay seek failed:", error);
      }
    }
  }

  function togglePlay() {
    try {
      if (playing) {
        replayerRef.current?.pause();
      } else {
        replayerRef.current?.play();
      }
      setPlaying((current) => !current);
    } catch (error) {
      console.error("replay play/pause failed:", error);
    }
  }

  const markerEntries =
    firstEventTimestamp !== null && replayDurationMs > 0
      ? timeline
          .filter((t) => t.kind !== "console")
          .map((t) => ({
            ...t,
            percent: Math.min(
              100,
              Math.max(0, ((t.timestamp - firstEventTimestamp) / replayDurationMs) * 100)
            )
          }))
      : [];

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
                    onClick={() => seekTo(step.timelineLine)}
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

        {loadState === "loading" && (
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading replay…</p>
        )}
        {loadState === "no_replay" && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No replay recorded for this report (silent-mode consent or the blob wasn&apos;t uploaded).
          </p>
        )}
        {loadState === "error" && (
          <p className="text-sm text-red-600 dark:text-red-400">Failed to load the replay.</p>
        )}

        <div className={loadState === "ready" ? "" : "hidden"}>
          <div
            ref={playerContainerRef}
            data-testid="replay-player"
            className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700"
            style={{ width: 480, height: 320 }}
          />
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              data-testid="replay-toggle-play"
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600
                hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {playing ? "Pause" : "Play"}
            </button>
            {markerEntries.length > 0 && (
              <div className="relative h-4 flex-1 rounded-full bg-slate-100 dark:bg-slate-700">
                {markerEntries.map((entry) => (
                  <button
                    key={entry.line}
                    type="button"
                    title={entry.text}
                    onClick={() => seekTo(entry.line)}
                    style={{ left: `${entry.percent}%` }}
                    className={`absolute top-0 h-4 w-1.5 -translate-x-1/2 rounded-full ${MARKER_COLORS[entry.kind]}`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
