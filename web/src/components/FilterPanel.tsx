"use client";

import { useEffect, useId, useState } from "react";
import { BreakpointStyle, breakpointClass, resolveBreakpoint, type Breakpoint } from "./breakpoint";
import { Button } from "./Button";
import { cx } from "./cx";
import { Dialog } from "./Dialog";
import { FilterIcon } from "./icons";
import { valuesOf, type HiddenField, type QueryValues } from "./url";
import "./FilterPanel.css";

export const FILTER_PANEL_LAYOUTS = ["auto", "inline", "sheet"] as const;
export type FilterPanelLayout = (typeof FILTER_PANEL_LAYOUTS)[number];

export const FILTER_GROUP_TYPES = ["checkbox", "radio", "datePreset"] as const;
export type FilterGroupType = (typeof FILTER_GROUP_TYPES)[number];

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface FilterGroup {
  type: FilterGroupType;
  name: string;
  label: string;
  options: readonly FilterOption[];
  anyLabel?: string;
  paired?: boolean;
}

export interface FilterPanelProps {
  groups: readonly FilterGroup[];
  values?: QueryValues;
  clearHref: string;
  action?: string;
  hiddenFields?: readonly HiddenField[];
  title?: string;
  submitLabel?: string;
  layout?: FilterPanelLayout;
  breakpoint?: Breakpoint;
  className?: string;
}

const narrowRules = (s: string) => `${s}.is-enhanced .bu-filter__open{display:inline-flex}${s}.is-enhanced .bu-filter__panel{display:none}`;

function chosen(group: FilterGroup, values: QueryValues): string[] {
  const offered = new Set(group.options.map((o) => o.value));
  const picked = valuesOf(values, group.name).filter((v) => v !== "" && offered.has(v));
  return group.type === "checkbox" ? [...new Set(picked)] : picked.slice(0, 1);
}

export function countSelected(groups: readonly FilterGroup[], values: QueryValues): number {
  return groups.reduce((sum, group) => sum + chosen(group, values).length, 0);
}

function FilterFields({ groups, values }: { groups: readonly FilterGroup[]; values: QueryValues }) {
  return (
    <>
      {groups.map((group) => {
        const selected = chosen(group, values);
        const single = group.type !== "checkbox";
        const options: readonly FilterOption[] = single ? [{ value: "", label: group.anyLabel ?? "指定なし" }, ...group.options] : group.options;
        return (
          <fieldset key={`${group.name}-${group.label}`} className={cx("bu-filter__group", `bu-filter__group--${group.type}`, group.paired && "is-paired")}>
            <legend className="bu-filter__legend">{group.label}</legend>
            <div className="bu-filter__options">
              {options.map((option) => {
                const isChecked = single && option.value === "" ? selected.length === 0 : selected.includes(option.value);
                return (
                  <label key={option.value} className="bu-filter__option">
                    <input
                      type={single ? "radio" : "checkbox"}
                      name={group.name}
                      value={option.value}
                      defaultChecked={isChecked}
                    />
                    <span className="bu-filter__label">{option.label}</span>
                    {option.count !== undefined && (
                      <span className="bu-filter__option-count">{option.count}</span>
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </>
  );
}

function HiddenFields({ fields, groups }: { fields: readonly HiddenField[]; groups: readonly FilterGroup[] }) {
  const own = new Set(groups.map((g) => g.name));
  return (
    <>
      {fields
        .filter((f) => !own.has(f.name))
        .map((f, i) => (
          <input key={`${i}-${f.name}`} type="hidden" name={f.name} value={f.value} />
        ))}
    </>
  );
}

export function FilterPanel({
  groups,
  values = {},
  clearHref,
  action,
  hiddenFields = [],
  title = "絞り込み",
  submitLabel = "この条件で探す",
  layout = "auto",
  breakpoint,
  className,
}: FilterPanelProps) {
  const px = layout === "auto" ? resolveBreakpoint(breakpoint) : undefined;
  const [enhanced, setEnhanced] = useState(false);
  const [open, setOpen] = useState(false);
  const sheetFormId = useId();
  const count = countSelected(groups, values);

  useEffect(() => {
    setEnhanced(true);
  }, []);

  const clear = (
    <a className="bu-filter__clear" href={clearHref}>
      条件をクリア
    </a>
  );

  return (
    <div className={cx("bu-filter", `bu-filter--${layout}`, px !== undefined && breakpointClass("bu-filter", px), enhanced && "is-enhanced", className)}>
      {px !== undefined && <BreakpointStyle name="bu-filter" px={px} rules={narrowRules} />}
      <form className="bu-filter__panel" method="get" action={action} aria-label={title}>
        <div className="bu-filter__head">
          <span className="bu-filter__title">{title}</span>
          {count > 0 && <span className="bu-filter__selected">{count}件選択中</span>}
        </div>
        <FilterFields groups={groups} values={values} />
        <HiddenFields fields={hiddenFields} groups={groups} />
        <div className="bu-filter__actions">
          {clear}
          <Button type="submit">{submitLabel}</Button>
        </div>
      </form>
      <Button
        variant="secondary"
        className="bu-filter__open"
        iconStart={<FilterIcon size={16} />}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {title}
        {count > 0 && (
          <span className="bu-filter__badge">
            <span aria-hidden="true">{count}</span>
            <span className="bu-filter__sr">（{count}件選択中）</span>
          </span>
        )}
      </Button>
      {enhanced && layout !== "inline" && (
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          placement="bottom"
          title={title}
          footer={
            <div className="bu-filter__actions bu-filter__actions--sheet">
              {clear}
              <Button type="submit" form={sheetFormId}>
                {submitLabel}
              </Button>
            </div>
          }
        >
          <form id={sheetFormId} className="bu-filter__sheet" method="get" action={action} aria-label={title}>
            <FilterFields groups={groups} values={values} />
            <HiddenFields fields={hiddenFields} groups={groups} />
          </form>
        </Dialog>
      )}
    </div>
  );
}
