"use client";

import { useSyncExternalStore } from "react";
import { cx } from "../components/cx";
import { WEEKDAY_NAMES } from "./open-week";

const tokyoDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" });
const today = () => tokyoDate.format(new Date());
const notYetKnown = () => null;

function subscribe(changed: () => void) {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
}

export function OpenWeekDays({ marks }: { marks: Readonly<Record<string, number>> }) {
  const day = useSyncExternalStore(subscribe, today, notYetKnown);
  const marked = day === null ? undefined : marks[day];
  return (
    <div className="app__open-names">
      {WEEKDAY_NAMES.map((name, weekday) => (
        <span key={name} className={cx(weekday === 0 && "is-off", weekday === 6 && "is-saturday", weekday === marked && "is-today")}>
          {name}
        </span>
      ))}
    </div>
  );
}
