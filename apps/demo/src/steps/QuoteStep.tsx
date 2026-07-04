import { Field, PrimaryButton, Select, TextInput } from "../components/ui";
import type { QuoteData } from "../types";

interface Props {
  quote: QuoteData;
  onChange: (quote: QuoteData) => void;
  onNext: () => void;
}

export function QuoteStep({ quote, onChange, onNext }: Props) {
  return (
    <section data-step="quote" className="space-y-5">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
        Step 1 — Vehicle &amp; Coverage
      </h2>

      <Field label="Vehicle make" htmlFor="vehicleMake">
        <TextInput
          id="vehicleMake"
          value={quote.vehicleMake}
          onChange={(e) => onChange({ ...quote, vehicleMake: e.target.value })}
        />
      </Field>

      <Field label="Vehicle year" htmlFor="vehicleYear">
        <TextInput
          id="vehicleYear"
          value={quote.vehicleYear}
          onChange={(e) => onChange({ ...quote, vehicleYear: e.target.value })}
        />
      </Field>

      <Field label="Coverage level" htmlFor="coverageLevel">
        <Select
          id="coverageLevel"
          value={quote.coverageLevel}
          onChange={(e) =>
            onChange({ ...quote, coverageLevel: e.target.value as QuoteData["coverageLevel"] })
          }
        >
          <option value="basic">Basic</option>
          <option value="standard">Standard</option>
          <option value="premium">Premium</option>
        </Select>
      </Field>

      <div className="flex justify-end pt-2">
        <PrimaryButton type="button" onClick={onNext}>
          Continue
        </PrimaryButton>
      </div>
    </section>
  );
}
