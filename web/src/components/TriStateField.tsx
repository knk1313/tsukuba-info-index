import { cx } from "./cx";
import { CheckIcon, CloseIcon } from "./icons";
import { AMENITY_AVAILABILITIES, type AmenityAvailability } from "./PlaceCard";
import { ProvenanceBadge, type Provenance } from "./ProvenanceBadge";
import "./TriStateField.css";

export interface TriStateFieldProps {
  name: string;
  label: string;
  value: AmenityAvailability | null;
  labels?: Record<AmenityAvailability, string>;
  description?: string;
  error?: string | null;
  required?: boolean;
  source?: Provenance | null;
  className?: string;
}

const DEFAULT_LABELS: Record<AmenityAvailability, string> = { yes: "ある", no: "ない", unknown: "不明" };

function Mark({ state }: { state: AmenityAvailability }) {
  if (state === "unknown") {
    return (
      <span className="bu-tristate__mark" aria-hidden="true">
        ?
      </span>
    );
  }
  return (
    <span className="bu-tristate__mark" aria-hidden="true">
      {state === "yes" ? <CheckIcon size={14} /> : <CloseIcon size={14} />}
    </span>
  );
}

export function TriStateField({
  name,
  label,
  value,
  labels = DEFAULT_LABELS,
  description,
  error,
  required = false,
  source,
  className,
}: TriStateFieldProps) {
  const id = `tristate-${name}`;
  const descriptionId = description ? `${id}-description` : null;
  const errorId = error ? `${id}-error` : null;
  const describedBy = [errorId, descriptionId].filter(Boolean).join(" ") || undefined;
  return (
    <fieldset className={cx("bu-tristate", error && "is-invalid", className)} aria-describedby={describedBy}>
      <legend className="bu-tristate__legend">
        <span className="bu-tristate__label">{label}</span>
        {required && <span className="bu-tristate__required">必須</span>}
        {source && <ProvenanceBadge source={source} describe />}
      </legend>
      <div className="bu-tristate__options">
        {AMENITY_AVAILABILITIES.map((state) => (
          <label key={state} className={cx("bu-tristate__option", `is-${state}`)}>
            <input type="radio" name={name} value={state} defaultChecked={value === state} required={required} />
            <Mark state={state} />
            <span>{labels[state]}</span>
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId!} className="bu-tristate__error">
          {error}
        </p>
      )}
      {description && (
        <p id={descriptionId!} className="bu-tristate__description">
          {description}
        </p>
      )}
    </fieldset>
  );
}
