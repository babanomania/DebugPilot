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
    <section data-step="payment">
      <h2>Step 3 — Payment</h2>
      <label>
        Card number
        <input
          autoComplete="cc-number"
          value={payment.cardNumber}
          onChange={(e) => onChange({ ...payment, cardNumber: e.target.value })}
        />
      </label>
      <label>
        Expiry
        <input
          autoComplete="cc-exp"
          placeholder="MM/YY"
          value={payment.expiry}
          onChange={(e) => onChange({ ...payment, expiry: e.target.value })}
        />
      </label>
      <label>
        CVV
        <input
          type="password"
          autoComplete="cc-csc"
          value={payment.cvv}
          onChange={(e) => onChange({ ...payment, cvv: e.target.value })}
        />
      </label>
      <button type="button" onClick={onBack} disabled={submitting}>
        Back
      </button>
      <button type="button" onClick={onNext} disabled={submitting}>
        {submitting ? "Submitting…" : "Submit application"}
      </button>
    </section>
  );
}
