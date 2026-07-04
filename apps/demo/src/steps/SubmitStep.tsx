interface Props {
  status: "pending" | "success" | "error";
  policyId: string | null;
  errorMessage: string | null;
  onBack: () => void;
}

export function SubmitStep({ status, policyId, errorMessage, onBack }: Props) {
  return (
    <section data-step="submit">
      <h2>Step 4 — Confirmation</h2>
      {status === "pending" && <p data-testid="submit-pending">Submitting your application…</p>}
      {status === "success" && (
        <p data-testid="submit-success">Application submitted! Policy ID: {policyId}</p>
      )}
      {status === "error" && (
        <>
          <p data-testid="submit-error">
            Something went wrong submitting your application: {errorMessage}
          </p>
          <button type="button" onClick={onBack}>
            Back to payment
          </button>
        </>
      )}
    </section>
  );
}
