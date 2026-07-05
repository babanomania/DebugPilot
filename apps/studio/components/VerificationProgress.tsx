import type { VerificationProgress as VerificationProgressData } from "@/lib/verificationProgress";

/** PLAN.md §6.4: "31/50 sessions on >= 1.1.0, 0 recurrences, 41h elapsed". */
export function VerificationProgress({
  progress,
  fixVersion
}: {
  progress: VerificationProgressData;
  fixVersion: string;
}) {
  const { qualifyingSessionCount, requiredSessionCount, elapsedHours, requiredHours } = progress;
  const sessionPct = Math.min(100, (qualifyingSessionCount / requiredSessionCount) * 100);
  const hoursPct = requiredHours <= 0 ? 100 : Math.min(100, (elapsedHours / requiredHours) * 100);

  return (
    <div
      data-testid="verification-progress"
      className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900/50 dark:bg-amber-950/30"
    >
      <p className="font-medium text-amber-900 dark:text-amber-200">
        {qualifyingSessionCount}/{requiredSessionCount} sessions on &ge; {fixVersion}, 0 recurrences,{" "}
        {Math.floor(elapsedHours)}h elapsed
      </p>
      <div className="mt-2 space-y-1.5">
        <div className="h-1.5 rounded-full bg-amber-200 dark:bg-amber-900/60">
          <div
            className="h-1.5 rounded-full bg-amber-500 dark:bg-amber-400"
            style={{ width: `${sessionPct}%` }}
          />
        </div>
        <div className="h-1.5 rounded-full bg-amber-200 dark:bg-amber-900/60">
          <div
            className="h-1.5 rounded-full bg-amber-500 dark:bg-amber-400"
            style={{ width: `${hoursPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
