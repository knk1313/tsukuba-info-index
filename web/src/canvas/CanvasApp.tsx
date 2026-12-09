"use client";

import { useEffect, useRef, useState } from "react";
import { getTheme, setTheme, type Theme } from "../theme";
import { CanvasController } from "./controller";
import { GROUPS } from "./groups";
import { GroupView, surface } from "./GroupView";
import { COLUMNS, groupElementId } from "./layout";
import { formTarget, linkAction } from "./links";
import "./canvas.css";

const STATUS_MS = 4000;
const groupsById = new Map(GROUPS.map((g) => [g.id, g]));
const groupIds = new Set(groupsById.keys());

export function CanvasApp() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLOutputElement>(null);
  const controllerRef = useRef<CanvasController | null>(null);
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const [status, setStatus] = useState<{ text: string; id: number } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("cv-page");
    const controller = new CanvasController(viewportRef.current!, worldRef.current!, zoomRef.current);
    controllerRef.current = controller;
    controller.start();
    return () => {
      controller.destroy();
      controllerRef.current = null;
      root.classList.remove("cv-page");
    };
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || (e.type === "auxclick" && e.button !== 1)) return;
      const anchor = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!anchor || anchor.closest(".cv-controls")) return;
      e.preventDefault();
      const href = anchor.getAttribute("href") ?? "";
      const action = linkAction(href, groupIds);
      if (action.kind === "group") {
        const el = document.getElementById(groupElementId(action.groupId));
        const group = groupsById.get(action.groupId);
        if (el && group) {
          controllerRef.current?.showElement(el);
          setStatus({ text: `「${group.title}」へ移動しました`, id: Date.now() });
          return;
        }
      }
      setStatus({ text: `リンク先（${href}）はキャンバスの外なので開きません`, id: Date.now() });
    };
    const onSubmit = (e: SubmitEvent) => {
      if (e.defaultPrevented || !(e.target instanceof HTMLFormElement)) return;
      e.preventDefault();
      const form = e.target;
      const entries = [...new FormData(form, e.submitter)].map(([name, value]): [string, string] =>
        [name, typeof value === "string" ? value : value.name],
      );
      const target = formTarget(form.getAttribute("action") ?? "", entries);
      const method = (form.getAttribute("method") ?? "get").toUpperCase();
      setStatus({ text: `${method} の送信先（${target}）はキャンバスの外なので開きません`, id: Date.now() });
    };
    document.addEventListener("click", onClick);
    document.addEventListener("auxclick", onClick);
    document.addEventListener("submit", onSubmit);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("auxclick", onClick);
      document.removeEventListener("submit", onSubmit);
    };
  }, []);

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), STATUS_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setThemeState(next);
  };

  return (
    <div className="cv-root">
      <div
        ref={viewportRef}
        className="cv-viewport"
        tabIndex={0}
        role="region"
        aria-roledescription="キャンバス"
        aria-label="コンポーネントキャンバス"
        aria-describedby="cv-help"
        {...surface}
      >
        <div ref={worldRef} className="cv-world" {...surface}>
          {COLUMNS.map((column, i) => (
            <div key={i} className="cv-column" {...surface}>
              {column.map((id) => {
                const group = groupsById.get(id);
                return group ? <GroupView key={id} group={group} /> : null;
              })}
            </div>
          ))}
        </div>
      </div>

      <p id="cv-help" className="cv-sr-only">
        空いている場所をドラッグするかホイールで移動します。Ctrl
        を押しながらホイール、またはピンチでズームします。キャンバスにフォーカスがあるときは、矢印キーで移動、+
        と − でズーム、Shift+1 で全体を表示、Shift+0 で位置をリセットします。
      </p>

      <div className="cv-controls" role="toolbar" aria-label="キャンバスの操作">
        <button type="button" className="cv-control" aria-label="縮小" title="縮小" onClick={() => controllerRef.current?.zoomBy(1 / 1.2)}>
          <svg {...iconProps}>
            <path d="M5 12h14" />
          </svg>
        </button>
        <output ref={zoomRef} className="cv-zoom" aria-label="ズーム倍率">
          100%
        </output>
        <button type="button" className="cv-control" aria-label="拡大" title="拡大" onClick={() => controllerRef.current?.zoomBy(1.2)}>
          <svg {...iconProps}>
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <span className="cv-divider" aria-hidden="true" />
        <button
          type="button"
          className="cv-control"
          aria-label="全体を表示"
          title="全体を表示（Shift+1）"
          aria-keyshortcuts="Shift+1"
          onClick={() => controllerRef.current?.fitAll()}
        >
          <svg {...iconProps}>
            <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
          </svg>
        </button>
        <button
          type="button"
          className="cv-control"
          aria-label="位置をリセット"
          title="位置をリセット（Shift+0）"
          aria-keyshortcuts="Shift+0"
          onClick={() => controllerRef.current?.reset()}
        >
          <svg {...iconProps}>
            <path d="M4 12a8 8 0 1 0 2.4-5.7" />
            <path d="M4 4v4h4" />
          </svg>
        </button>
        <span className="cv-divider" aria-hidden="true" />
        <button
          type="button"
          className="cv-control"
          aria-label={theme === "dark" ? "ライトテーマに切り替え" : "ダークテーマに切り替え"}
          title={theme === "dark" ? "ライトテーマに切り替え" : "ダークテーマに切り替え"}
          onClick={toggleTheme}
        >
          {theme === "dark" ? (
            <svg {...iconProps}>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          ) : (
            <svg {...iconProps}>
              <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
            </svg>
          )}
        </button>
      </div>

      <div className="cv-status" role="status" aria-live="polite">
        {status && <span key={status.id}>{status.text}</span>}
      </div>
    </div>
  );
}

const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
};
