import { cx } from "./cx";
import { toDateInputValue } from "./format";
import { ErrorIcon } from "./icons";
import { ProvenanceBadge, type Provenance } from "./ProvenanceBadge";
import "./FormField.css";

export const FORM_FIELD_TYPES = ["text", "textarea", "select", "date", "url"] as const;
export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export interface FormFieldOption {
  value: string;
  label: string;
}

export interface FormFieldProps {
  type: FormFieldType;
  name: string;
  label: string;
  id?: string;
  defaultValue?: string | null;
  options?: readonly FormFieldOption[];
  placeholder?: string;
  description?: string;
  error?: string | null;
  required?: boolean;
  source?: Provenance | null;
  rows?: number;
  className?: string;
}

export function FormField({
  type,
  name,
  label,
  id = `field-${name}`,
  defaultValue,
  options = [],
  placeholder,
  description,
  error,
  required = false,
  source,
  rows = 4,
  className,
}: FormFieldProps) {
  const descriptionId = description ? `${id}-description` : null;
  const errorId = error ? `${id}-error` : null;
  const describedBy = [errorId, descriptionId].filter(Boolean).join(" ") || undefined;
  const value = defaultValue ?? "";
  const common = {
    id,
    name,
    required,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    className: "bu-field__control",
  };

  const controlElement =
    type === "textarea" ? (
      <textarea {...common} rows={rows} placeholder={placeholder} defaultValue={value} />
    ) : type === "select" ? (
      <select {...common} defaultValue={options.some((o) => o.value === value) ? value : ""}>
        <option value="">{placeholder ?? "選んでください"}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    ) : (
      <input
        type={type}
        {...common}
        placeholder={placeholder}
        inputMode={type === "url" ? "url" : undefined}
        defaultValue={type === "date" && value ? toDateInputValue(value) : value}
      />
    );

  return (
    <div className={cx("bu-field", error && "is-invalid", className)}>
      <div className="bu-field__head">
        <label className="bu-field__label" htmlFor={id}>
          {label}
        </label>
        {required && <span className="bu-field__required">必須</span>}
        {source && <ProvenanceBadge source={source} describe />}
      </div>
      {controlElement}
      {error && (
        <p id={errorId!} className="bu-field__error">
          <ErrorIcon size={14} />
          {error}
        </p>
      )}
      {description && (
        <p id={descriptionId!} className="bu-field__description">
          {description}
        </p>
      )}
    </div>
  );
}
