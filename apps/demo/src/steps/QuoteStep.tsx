import type { QuoteData } from "../types";

interface Props {
  quote: QuoteData;
  onChange: (quote: QuoteData) => void;
  onNext: () => void;
}

export function QuoteStep({ quote, onChange, onNext }: Props) {
  return (
    <section data-step="quote">
      <h2>Step 1 — Vehicle & Coverage</h2>
      <label>
        Vehicle make
        <input
          value={quote.vehicleMake}
          onChange={(e) => onChange({ ...quote, vehicleMake: e.target.value })}
        />
      </label>
      <label>
        Vehicle year
        <input
          value={quote.vehicleYear}
          onChange={(e) => onChange({ ...quote, vehicleYear: e.target.value })}
        />
      </label>
      <label>
        Coverage level
        <select
          value={quote.coverageLevel}
          onChange={(e) =>
            onChange({ ...quote, coverageLevel: e.target.value as QuoteData["coverageLevel"] })
          }
        >
          <option value="basic">Basic</option>
          <option value="standard">Standard</option>
          <option value="premium">Premium</option>
        </select>
      </label>
      <button type="button" onClick={onNext}>
        Continue
      </button>
    </section>
  );
}
