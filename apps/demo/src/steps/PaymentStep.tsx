import { Field, PrimaryButton, SecondaryButton, TextInput } from "../components/ui";
import type { PaymentData } from "../types";

interface Props {
  payment: PaymentData;
  onChange: (payment: PaymentData) => void;
  onNext: () => void;
  onBack: () => void;
  submitting: boolean;
}

export function PaymentStep({ payment, onChange, onNext, onBack, submitting }: Props) {
  return (
    <section data-step="payment" className="space-y-5">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">Step 3 — Payment</h2>

      <Field label="Card number" htmlFor="cardNumber">
        <TextInput
          id="cardNumber"
          autoComplete="cc-number"
          value={payment.cardNumber}
          onChange={(e) => onChange({ ...payment, cardNumber: e.target.value })}
        />
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Expiry" htmlFor="expiry">
          <TextInput
            id="expiry"
            autoComplete="cc-exp"
            placeholder="MM/YY"
            value={payment.expiry}
            onChange={(e) => onChange({ ...payment, expiry: e.target.value })}
          />
        </Field>

        <Field label="CVV" htmlFor="cvv">
          <TextInput
            id="cvv"
            type="password"
            autoComplete="cc-csc"
            value={payment.cvv}
            onChange={(e) => onChange({ ...payment, cvv: e.target.value })}
          />
        </Field>
      </div>

      <div className="flex justify-between pt-2">
        <SecondaryButton type="button" onClick={onBack} disabled={submitting}>
          Back
        </SecondaryButton>
        <PrimaryButton type="button" onClick={onNext} disabled={submitting}>
          {submitting ? "Submitting…" : "Submit application"}
        </PrimaryButton>
      </div>
    </section>
  );
}
