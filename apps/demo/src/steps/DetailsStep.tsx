import { Field, PrimaryButton, SecondaryButton, TextInput } from "../components/ui";
import type { DetailsData } from "../types";

interface Props {
  details: DetailsData;
  onChange: (details: DetailsData) => void;
  onNext: () => void;
  onBack: () => void;
}

export function DetailsStep({ details, onChange, onNext, onBack }: Props) {
  return (
    <section data-step="details" className="space-y-5">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
        Step 2 — Your Details
      </h2>

      <Field label="Full name" htmlFor="fullName">
        <TextInput
          id="fullName"
          value={details.fullName}
          onChange={(e) => onChange({ ...details, fullName: e.target.value })}
        />
      </Field>

      <Field label="Email" htmlFor="email">
        <TextInput
          id="email"
          type="email"
          value={details.email}
          onChange={(e) => onChange({ ...details, email: e.target.value })}
        />
      </Field>

      <Field label="Date of birth" htmlFor="dateOfBirth">
        <TextInput
          id="dateOfBirth"
          type="date"
          value={details.dateOfBirth}
          onChange={(e) => onChange({ ...details, dateOfBirth: e.target.value })}
        />
      </Field>

      <Field label="Aadhaar number" htmlFor="aadhaarNumber">
        <TextInput
          id="aadhaarNumber"
          value={details.aadhaarNumber}
          onChange={(e) => onChange({ ...details, aadhaarNumber: e.target.value })}
        />
      </Field>

      <div className="flex justify-between pt-2">
        <SecondaryButton type="button" onClick={onBack}>
          Back
        </SecondaryButton>
        <PrimaryButton type="button" onClick={onNext}>
          Continue
        </PrimaryButton>
      </div>
    </section>
  );
}
