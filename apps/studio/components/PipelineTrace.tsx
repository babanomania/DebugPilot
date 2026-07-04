import type { TraceEventRow } from "@/lib/issueDetail";

export function PipelineTrace({ events }: { events: TraceEventRow[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">No pipeline trace recorded.</p>;
  }

  return (
    <ol className="space-y-1.5">
      {events.map((event) => (
        <li
          key={event.id}
          className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
        >
          <span className="font-medium text-slate-700 dark:text-slate-200">{event.node}</span>
          <span className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className={event.status === "ok" ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>
              {event.status}
            </span>
            {event.durationMs !== null && <span>{event.durationMs}ms</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
