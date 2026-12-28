export interface ClosedDaysRow {
  closed_days_text: string | null;
  entities: { public_id: string };
}

export const LONG_CLOSURE_LIKE = "____年%日〜____年%日は%";

const LONG_CLOSURE = /^(\d{4})年(\d{1,2})月(\d{1,2})日〜(\d{4})年(\d{1,2})月(\d{1,2})日は([^。]+)/;

function isoDay(year: string, month: string, day: string): string {
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function closedPart(note: string): { part: string; state: string } | null {
  const match = /^(?:.*ため、?)?(?:(.+)を)?(休館|使用停止)$/.exec(note);
  if (!match) return null;
  const [, names = "", state] = match;
  if (/[（(]/.test(names)) return { part: "一部を", state };
  const [first, ...others] = names.split("、");
  return { part: first && `${first}${others.length ? "など" : ""}を`, state };
}

export function closureNow(closedDays: string | null, hours: string | null, today: string): string | null {
  const match = LONG_CLOSURE.exec(closedDays ?? "");
  if (!match) return null;
  const [, fromYear, fromMonth, fromDay, toYear, toMonth, toDay, note] = match;
  const to = isoDay(toYear, toMonth, toDay);
  const closed = closedPart(note);
  if (!closed || today < isoDay(fromYear, fromMonth, fromDay) || today > to) return null;
  const sameDayNextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const until = `${to < sameDayNextYear ? "" : `${toYear}年`}${toMonth}月${toDay}日まで${closed.part}${closed.state}`;
  return closed.part && hours ? `${hours}（${until}）` : until;
}

export function withClosures<Row extends { public_id: string; hours_text: string | null }>(
  rows: readonly Row[],
  closed: readonly ClosedDaysRow[],
  today: string,
): Row[] {
  const closedDays = new Map(closed.map((row) => [row.entities.public_id, row.closed_days_text]));
  return rows.map((row) => {
    const notice = closureNow(closedDays.get(row.public_id) ?? null, row.hours_text, today);
    return notice ? { ...row, hours_text: notice } : row;
  });
}
