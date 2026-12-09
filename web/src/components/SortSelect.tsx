import { Button } from "./Button";
import { cx } from "./cx";
import { ChevronDownIcon } from "./icons";
import type { HiddenField } from "./url";
import "./SortSelect.css";

export interface SortOption {
  value: string;
  label: string;
}

export interface SortSelectProps {
  options: readonly SortOption[];
  value?: string | null;
  name?: string;
  label?: string;
  action?: string;
  hiddenFields?: readonly HiddenField[];
  submitLabel?: string;
  className?: string;
}

export function SortSelect({
  options,
  value,
  name = "sort",
  label = "並び替え",
  action,
  hiddenFields = [],
  submitLabel = "並び替える",
  className,
}: SortSelectProps) {
  const selected = options.some((o) => o.value === value) ? value! : options[0]?.value;
  return (
    <form className={cx("bu-sort", className)} method="get" action={action}>
      {hiddenFields
        .filter((f) => f.name !== name)
        .map((f, i) => (
          <input key={`${i}-${f.name}`} type="hidden" name={f.name} value={f.value} />
        ))}
      <label className="bu-sort__field">
        <span className="bu-sort__label">{label}</span>
        <span className="bu-sort__control">
          <select name={name} defaultValue={selected}>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDownIcon size={16} className="bu-sort__chevron" />
        </span>
      </label>
      <Button type="submit" variant="secondary" size="sm">
        {submitLabel}
      </Button>
    </form>
  );
}
