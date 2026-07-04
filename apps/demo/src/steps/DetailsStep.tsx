import type { DetailsData } from "../types";

interface Props {
  details: DetailsData;
  onChange: (details: DetailsData) => void;
  onNext: () => void;
  onBack: () => void;
}

export function DetailsStep({ details, onChange, onNext, onBack }: Props) {
  return (
    <section data-step="details">
      <h2>Step 2 — Your Details</h2>
      <label>
        Full name
        <input
          value={details.fullName}
          onChange={(e) => onChange({ ...details, fullName: e.target.value })}
        />
      </label>
      <label>
        Email
        <input
          type="email"
          value={details.email}
          onChange={(e) => onChange({ ...details, email: e.target.value })}
        />
      </label>
      <label>
        Date of birth
        <input
          type="date"
          value={details.dateOfBirth}
          onChange={(e) => onChange({ ...details, dateOfBirth: e.target.value })}
        />
      </label>
      <label>
        Aadhaar number
        <input
          id="aadhaarNumber"
          value={details.aadhaarNumber}
          onChange={(e) => onChange({ ...details, aadhaarNumber: e.target.value })}
        />
      </label>
      <button type="button" onClick={onBack}>
        Back
      </button>
      <button type="button" onClick={onNext}>
        Continue
      </button>
    </section>
  );
}
