"use client";

import { useEffect, useState } from "react";
import { cx } from "./cx";
import "./CodeBlock.css";

export interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  showLineNumbers?: boolean;
  onCopy?: (code: string) => void | Promise<void>;
  className?: string;
}

type CopyState = "idle" | "copied" | "failed";

const COPY_LABEL: Record<CopyState, string> = {
  idle: "コピー",
  copied: "コピーしました",
  failed: "コピーできません",
};

const RESET_MS = 2000;

export function CodeBlock({ code, language, filename, showLineNumbers = false, onCopy, className }: CodeBlockProps) {
  const [state, setState] = useState<CopyState>("idle");
  const label = filename ?? language;
  const lines = code.replace(/\n$/, "").split("\n");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), RESET_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      if (onCopy) await onCopy(code);
      else await navigator.clipboard.writeText(code);
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return (
    <div className={cx("bu-code", className)}>
      <div className="bu-code__header">
        {label && <span className="bu-code__label">{label}</span>}
        <button type="button" className="bu-code__copy" aria-live="polite" onClick={copy}>
          {COPY_LABEL[state]}
        </button>
      </div>
      <pre className="bu-code__pre" tabIndex={0} aria-label={label ? `${label} のコード` : "コード"}>
        <code>
          {showLineNumbers
            ? lines.map((line, i) => (
                <span key={i} className="bu-code__line">
                  <span className="bu-code__ln" aria-hidden="true">
                    {i + 1}
                  </span>
                  {line}
                  {"\n"}
                </span>
              ))
            : lines.join("\n")}
        </code>
      </pre>
    </div>
  );
}
