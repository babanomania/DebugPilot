import { useState } from "react";
import { getBugMode } from "./bugMode";
import { submitApplication } from "./api";
import { QuoteStep } from "./steps/QuoteStep";
import { DetailsStep } from "./steps/DetailsStep";
import { PaymentStep } from "./steps/PaymentStep";
import { SubmitStep } from "./steps/SubmitStep";
import { ProgressSteps } from "./components/ProgressSteps";
import { ThemeToggle } from "./components/ThemeToggle";
import { Card } from "./components/ui";
import type { DetailsData, PaymentData, QuoteData, WizardState } from "./types";

const initialQuote: QuoteData = { vehicleMake: "", vehicleYear: "", coverageLevel: "standard" };
const initialDetails: DetailsData = { fullName: "", email: "", dateOfBirth: "", aadhaarNumber: "" };
// Deliberate negative case for the masking engine's Aadhaar/card detectors (PLAN.md §2.6):
// 12 digits, but fails the Verhoeff checksum, so it must remain visible in the buffer.
const NON_SECRET_REFERENCE_ID = "123456789012";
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
      const result = await submitApplication(
        { quote, details, payment, referenceId: NON_SECRET_REFERENCE_ID },
        bug
      );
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
    <main className="flex min-h-screen flex-col items-center bg-gradient-to-b from-slate-50 to-slate-100 px-4 py-10 dark:from-slate-950 dark:to-slate-900">
      <div className="mb-8 flex w-full max-w-md items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">DebugPilot Demo</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Auto Insurance Quote</p>
        </div>
        <div className="flex items-center gap-3">
          {bug && (
            <span
              data-testid="bug-mode"
              className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
            >
              Bug mode: {bug}
            </span>
          )}
          <ThemeToggle />
        </div>
      </div>

      <div className="mb-6 w-full max-w-md">
        <ProgressSteps current={step} />
      </div>

      <Card>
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
      </Card>
    </main>
  );
}
