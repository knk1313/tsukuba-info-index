"use client";

import { useRef, useState } from "react";
import { cx } from "./cx";
import { CloseIcon, SearchIcon } from "./icons";
import { isEscape } from "./ime";
import "./SearchField.css";

export const SEARCH_FIELD_SIZES = ["sm", "md"] as const;
export type SearchFieldSize = (typeof SEARCH_FIELD_SIZES)[number];

export interface SearchFieldProps {
  label: string;
  placeholder?: string;
  defaultValue?: string;
  onSearch?: (query: string) => void;
  size?: SearchFieldSize;
  disabled?: boolean;
  className?: string;
}

export function SearchField({
  label,
  placeholder,
  defaultValue = "",
  onSearch,
  size = "md",
  disabled = false,
  className,
}: SearchFieldProps) {
  const [value, setValue] = useState(defaultValue);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <form
      role="search"
      className={cx("bu-search", `bu-search--${size}`, disabled && "is-disabled", className)}
      onSubmit={(e) => {
        e.preventDefault();
        onSearch?.(value.trim());
      }}
    >
      <SearchIcon size={size === "sm" ? 16 : 18} className="bu-search__icon" />
      <input
        ref={inputRef}
        type="search"
        className="bu-search__input"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        enterKeyHint="search"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (isEscape(e) && value) {
            e.preventDefault();
            setValue("");
          }
        }}
      />
      {value && !disabled && (
        <button
          type="button"
          className="bu-search__clear"
          aria-label="検索語を消す"
          onClick={() => {
            setValue("");
            inputRef.current?.focus();
          }}
        >
          <CloseIcon size={14} />
        </button>
      )}
    </form>
  );
}
