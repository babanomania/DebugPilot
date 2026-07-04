import { useState } from "react";
import { getBugMode } from "./bugMode";
import { submitApplication } from "./api";
import { QuoteStep } from "./steps/QuoteStep";
import { DetailsStep } from "./steps/DetailsStep";
import { PaymentStep } from "./steps/PaymentStep";
import { SubmitStep } from "./steps/SubmitStep";
import type { DetailsData, PaymentData, QuoteData, WizardState } from "./types";

const initialQuote: QuoteData = { vehicleMake: "", vehicleYear: "", coverageLevel: "standard" };
const initialDetails: DetailsData = { fullName: "", email: "", dateOfBirth: "" };
const initialPayment: PaymentData = { cardNumber: "", expiry: "", cvv: "" };

const bug = getBugMode();

export function App() {
  const [step, setStep] = useState<WizardState["step"]>("quote");
  const [quote, setQuote] = useState(initialQuote);
  const [details, setDetails] = useState(initialDetails);
  const [payment, setPayment] = useState(initialPayment);
  const [submitStatus, setSubmitStatus] = useState<"pending" | "success" | "error">("pending");
  const [policyId, setPolicyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setSubmitting(true);
    setStep("submit");
    setSubmitStatus("pending");

    if (bug === "crash") {
      // Seeded bug: a real-world null-deref, e.g. a billing address that was
      // never populated. Left uncaught on purpose to exercise the unhandled
      // rejection trigger (see PLAN.md Phase 1.7).
      const malformedPayment = payment as unknown as { billingAddress: { zip: string } };
      window.console.log(malformedPayment.billingAddress.zip);
    }

    try {
      const result = await submitApplication({ quote, details, payment }, bug);
      setSubmitStatus("success");
      setPolicyId(result.policyId);
    } catch (err) {
      setSubmitStatus("error");
      setErrorMessage(err instanceof Error ? err.message : "unknown_error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main>
      <h1>DebugPilot Demo — Auto Insurance Quote</h1>
      {bug && <p data-testid="bug-mode">Bug mode: {bug}</p>}
      {step === "quote" && (
        <QuoteStep quote={quote} onChange={setQuote} onNext={() => setStep("details")} />
      )}
      {step === "details" && (
        <DetailsStep
          details={details}
          onChange={setDetails}
          onNext={() => setStep("payment")}
          onBack={() => setStep("quote")}
        />
      )}
      {step === "payment" && (
        <PaymentStep
          payment={payment}
          onChange={setPayment}
          onNext={() => void handleSubmit()}
          onBack={() => setStep("details")}
          submitting={submitting}
        />
      )}
      {step === "submit" && (
        <SubmitStep
          status={submitStatus}
          policyId={policyId}
          errorMessage={errorMessage}
          onBack={() => setStep("payment")}
        />
      )}
    </main>
  );
}
