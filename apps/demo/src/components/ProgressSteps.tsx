import type { WizardState } from "../types";

const STEPS: Array<{ key: WizardState["step"]; label: string }> = [
  { key: "quote", label: "Quote" },
  { key: "details", label: "Details" },
  { key: "payment", label: "Payment" },
  { key: "submit", label: "Confirm" }
];

export function ProgressSteps({ current }: { current: WizardState["step"] }) {
  const currentIndex = STEPS.findIndex((step) => step.key === current);

  return (
    <ol className="flex items-center gap-2">
      {STEPS.map((step, index) => {
        const state = index < currentIndex ? "done" : index === currentIndex ? "active" : "upcoming";
        return (
          <li key={step.key} className="flex flex-1 items-center gap-2">
            <div className="flex flex-col items-center gap-1">
              <span
                className={
                  "flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-colors " +
                  (state === "done"
                    ? "bg-indigo-600 text-white"
                    : state === "active"
                      ? "bg-indigo-600 text-white ring-4 ring-indigo-500/20"
                      : "bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400")
                }
              >
                {state === "done" ? "✓" : index + 1}
              </span>
              <span
                className={
                  "text-[11px] font-medium " +
                  (state === "upcoming"
                    ? "text-slate-400 dark:text-slate-500"
                    : "text-slate-700 dark:text-slate-300")
                }
              >
                {step.label}
              </span>
            </div>
            {index < STEPS.length - 1 && (
              <div
                className={
                  "mb-4 h-0.5 flex-1 rounded-full transition-colors " +
                  (index < currentIndex ? "bg-indigo-600" : "bg-slate-200 dark:bg-slate-700")
                }
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
