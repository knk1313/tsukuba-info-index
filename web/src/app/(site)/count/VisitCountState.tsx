"use client";

import { useSyncExternalStore } from "react";
import { isCounted } from "@/lib/visit-count";

export function VisitCountState({ counted }: { counted: boolean | null }) {
  if (counted === null) return <p>このブラウザの状態を調べています。</p>;
  return (
    <>
      <p>
        <strong>{counted ? "このブラウザは、集計に入っています。" : "このブラウザは、集計から除いています。"}</strong>
      </p>
      <p>{counted ? <a href="/count/off">このブラウザを集計から除く</a> : <a href="/count/on">集計に戻す</a>}</p>
    </>
  );
}

function subscribe(notify: () => void) {
  window.addEventListener("pageshow", notify);
  return () => window.removeEventListener("pageshow", notify);
}

export function BrowserVisitCountState() {
  return <VisitCountState counted={useSyncExternalStore<boolean | null>(subscribe, () => isCounted(document.cookie), () => null)} />;
}
