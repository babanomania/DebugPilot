import { SecondaryButton } from "../components/ui";

interface Props {
  status: "pending" | "success" | "error";
  policyId: string | null;
  errorMessage: string | null;
  onBack: () => void;
}

export function SubmitStep({ status, policyId, errorMessage, onBack }: Props) {
  return (
    <section data-step="submit" className="space-y-4">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
        Step 4 — Confirmation
      </h2>

      {status === "pending" && (
        <div className="flex items-center gap-3 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:bg-slate-700/50 dark:text-slate-300">
          <span
            className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600 dark:border-slate-600"
            aria-hidden="true"
          />
          <p data-testid="submit-pending">Submitting your application…</p>
        </div>
      )}

      {status === "success" && (
        <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300">
          <p data-testid="submit-success">Application submitted! Policy ID: {policyId}</p>
        </div>
      )}

      {status === "error" && (
        <div className="space-y-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-300">
          <p data-testid="submit-error">
            Something went wrong submitting your application: {errorMessage}
          </p>
          <SecondaryButton type="button" onClick={onBack}>
            Back to payment
          </SecondaryButton>
        </div>
      )}
    </section>
  );
}
