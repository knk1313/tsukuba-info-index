import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EVENT_STATUSES, EventCard, eventBadge, formatEventFee, getEventStatus, heldDaysUnknown, type EventSummary } from ".";
import css from "./EventCard.css?raw";
import { formatDateTime, formatEventSchedule } from "./format";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const event: EventSummary = {
  id: "e1",
  title: "冬の星空観察会",
  href: "/events/e1",
  schedule: { kind: "timed", start: "2026-12-12T18:00:00+09:00", end: "2026-12-12T20:00:00+09:00" },
  venue: "市民天文台",
  municipality: "浜松市",
  category: "自然・科学",
  fee: { kind: "free" },
  audiences: ["小学生以上", "親子"],
};

describe("formatEventSchedule", () => {
  it("shows an all-day event as its date, weekday and 終日", () => {
    expect(formatEventSchedule({ kind: "allDay", date: "2026-12-12" })).toBe("2026/12/12(土) 終日");
  });

  it("shows a period without repeating the year when both ends share it", () => {
    expect(formatEventSchedule({ kind: "period", start: "2026-12-01", end: "2026-12-25" })).toBe("2026/12/1(火)〜12/25(金)");
  });

  it("repeats the year when a period crosses New Year", () => {
    expect(formatEventSchedule({ kind: "period", start: "2026-12-28", end: "2027-01-05" })).toBe("2026/12/28(月)〜2027/1/5(火)");
  });

  it("shows the hours of a period after its days, so a two-week exhibition tells when to go", () => {
    expect(formatEventSchedule({ kind: "period", start: "2027-01-04", end: "2027-01-31", hours: { from: "09:00", to: "21:00" } })).toBe("2027/1/4(月)〜1/31(日) 09:00〜21:00");
  });

  it("shows only the end time when a timed event ends on the same day", () => {
    expect(formatEventSchedule(event.schedule!)).toBe("2026/12/12(土) 18:00〜20:00");
  });

  it("shows the end date when a timed event runs past midnight", () => {
    expect(
      formatEventSchedule({ kind: "timed", start: "2026-12-31T22:00:00+09:00", end: "2027-01-01T01:00:00+09:00" }),
    ).toBe("2026/12/31(木) 22:00〜2027/1/1(金) 01:00");
  });

  it("leaves the end open when a timed event has no end time, instead of guessing one", () => {
    expect(formatEventSchedule({ kind: "timed", start: "2026-12-12T18:00:00+09:00", end: null })).toBe("2026/12/12(土) 18:00〜");
  });

  it("shows times in Japan time whatever offset the data uses", () => {
    expect(formatEventSchedule({ kind: "timed", start: "2026-12-12T09:00:00Z" })).toBe("2026/12/12(土) 18:00〜");
    expect(formatEventSchedule({ kind: "allDay", date: "2026-12-11T15:30:00Z" })).toBe("2026/12/12(土) 終日");
  });

  it("returns null for a date it cannot read, so the card can say the date is unknown", () => {
    expect(formatEventSchedule({ kind: "allDay", date: "近日" })).toBeNull();
    expect(formatEventSchedule({ kind: "period", start: "2026-12-01", end: "未定" })).toBeNull();
  });
});

describe("formatDateTime", () => {
  it("shows the date and a 24-hour time in Japan time", () => {
    expect(formatDateTime("2026-12-08T20:05:00Z")).toBe("2026/12/9 05:05");
  });

  it("returns the input unchanged when it is not a date", () => {
    expect(formatDateTime("不明")).toBe("不明");
  });
});

describe("getEventStatus", () => {
  const at = (iso: string) => getEventStatus(event, iso);

  it("is upcoming before the start, ongoing until the end, and ended after it", () => {
    expect(at("2026-12-12T17:59:00+09:00")).toBe("upcoming");
    expect(at("2026-12-12T18:00:00+09:00")).toBe("ongoing");
    expect(at("2026-12-12T19:59:00+09:00")).toBe("ongoing");
    expect(at("2026-12-12T20:00:00+09:00")).toBe("ended");
  });

  it("treats an all-day event as running for the whole day in Japan time", () => {
    const allDay = { ...event, schedule: { kind: "allDay", date: "2026-12-12" } } as const;
    expect(getEventStatus(allDay, "2026-12-11T23:59:00+09:00")).toBe("upcoming");
    expect(getEventStatus(allDay, "2026-12-12T00:00:00+09:00")).toBe("ongoing");
    expect(getEventStatus(allDay, "2026-12-12T23:59:00+09:00")).toBe("ongoing");
    expect(getEventStatus(allDay, "2026-12-13T00:00:00+09:00")).toBe("ended");
  });

  it("includes the whole last day of a period", () => {
    const period = { ...event, schedule: { kind: "period", start: "2026-12-01", end: "2026-12-25" } } as const;
    expect(getEventStatus(period, "2026-12-25T21:00:00+09:00")).toBe("ongoing");
    expect(getEventStatus(period, "2026-12-26T00:00:00+09:00")).toBe("ended");
  });

  it("counts a timed event without an end as running until the end of its day", () => {
    const open = { ...event, schedule: { kind: "timed", start: "2026-12-12T18:00:00+09:00" } } as const;
    expect(getEventStatus(open, "2026-12-12T23:00:00+09:00")).toBe("ongoing");
    expect(getEventStatus(open, "2026-12-13T00:00:00+09:00")).toBe("ended");
  });

  it("reports cancellation and rescheduling from the data whatever the time", () => {
    expect(getEventStatus({ ...event, status: "cancelled" }, "2026-12-12T19:00:00+09:00")).toBe("cancelled");
    expect(getEventStatus({ ...event, status: "rescheduled" })).toBe("rescheduled");
  });

  it("is unknown without now, because the component never reads the clock itself", () => {
    expect(getEventStatus(event)).toBe("unknown");
  });

  it("is unknown when the schedule is missing or unreadable", () => {
    expect(getEventStatus({ ...event, schedule: null }, "2026-12-12T19:00:00+09:00")).toBe("unknown");
    expect(getEventStatus({ ...event, schedule: { kind: "allDay", date: "近日" } }, "2026-12-12T19:00:00+09:00")).toBe("unknown");
    expect(getEventStatus(event, "いま")).toBe("unknown");
  });

  it("covers exactly six statuses", () => {
    expect(EVENT_STATUSES).toEqual(["upcoming", "ongoing", "ended", "cancelled", "rescheduled", "unknown"]);
  });
});

describe("a programme whose held days are not known", () => {
  const span = (start: string, end: string) => ({ kind: "period", start, end }) as const;

  it("is one span of 180 days or more, counting both its first and its last day", () => {
    expect(heldDaysUnknown(span("2026-07-01", "2026-12-26"))).toBe(false);
    expect(heldDaysUnknown(span("2026-07-01", "2026-12-27"))).toBe(true);
  });

  it("draws the line at 180 because the year programmes in the live data of 2026-12-27 last 238 to 365 days, while the longest event truly open every day lasts 91, so both sides have room", () => {
    expect(heldDaysUnknown(span("2026-04-01", "2027-03-31"))).toBe(true);
    expect(heldDaysUnknown(span("2026-05-02", "2027-03-20"))).toBe(true);
    expect(heldDaysUnknown(span("2026-07-11", "2027-03-05"))).toBe(true);
    expect(heldDaysUnknown(span("2026-11-28", "2027-02-26"))).toBe(false);
  });

  it("is judged by the length alone, and never for a single day or a date that is missing or unreadable", () => {
    expect(heldDaysUnknown(event.schedule)).toBe(false);
    expect(heldDaysUnknown({ kind: "allDay", date: "2026-12-12" })).toBe(false);
    expect(heldDaysUnknown(null)).toBe(false);
    expect(heldDaysUnknown(span("2026-04-01", "未定"))).toBe(false);
  });

  it("gets the quiet badge 期間中 instead of 開催中 while the span runs, since it may not be held today, on its first and last day too", () => {
    const programme = { ...event, schedule: span("2026-04-01", "2027-03-31") };
    for (const now of ["2026-04-01T00:00:00+09:00", "2026-12-27T12:00:00+09:00", "2027-03-31T23:59:00+09:00"]) {
      expect(eventBadge(programme, now)).toEqual({ label: "期間中", tone: "neutral" });
    }
    const markup = html(<EventCard event={programme} now="2026-12-27T12:00:00+09:00" />);
    expect(markup).toMatch(/bu-status--neutral[^>]*>期間中</);
    expect(markup).not.toContain("開催中");
  });

  it("keeps the badges of every other event outside and inside its span, and says 中止 or 日程変更 first", () => {
    const programme = { ...event, schedule: span("2026-04-01", "2027-03-31") };
    expect(eventBadge(programme, "2026-03-31T12:00:00+09:00").label).toBe("開催前");
    expect(eventBadge(programme, "2027-04-01T00:00:00+09:00").label).toBe("終了");
    expect(eventBadge({ ...programme, status: "cancelled" }, "2026-12-27T12:00:00+09:00").label).toBe("中止");
    expect(eventBadge({ ...programme, status: "rescheduled" }, "2026-12-27T12:00:00+09:00").label).toBe("日程変更");
    expect(eventBadge({ ...event, schedule: span("2026-11-28", "2027-02-26") }, "2026-12-27T12:00:00+09:00")).toEqual({ label: "開催中", tone: "success" });
  });

  it("is still ongoing as a status, since 期間中 only words the badge and the product spec keeps six statuses", () => {
    expect(getEventStatus({ schedule: span("2026-04-01", "2027-03-31") }, "2026-12-27T12:00:00+09:00")).toBe("ongoing");
  });
});

describe("EventCard", () => {
  const NOW = "2026-12-09T12:00:00+09:00";

  it("links the title to the event page with a plain anchor that crawlers can follow", () => {
    expect(html(<EventCard event={event} now={NOW} />)).toContain('<h3 class="bu-event__title"><a href="/events/e1">冬の星空観察会</a></h3>');
  });

  it("shows the date, the venue with the municipality, the fee, the category and the audiences in the list layout", () => {
    const markup = html(<EventCard event={event} now={NOW} />);
    expect(markup).toContain("2026/12/12(土) 18:00〜20:00");
    expect(markup).toContain("市民天文台（浜松市）");
    expect(markup).toContain(">無料<");
    expect(markup).toContain('class="bu-event__category">自然・科学<');
    expect(markup).toMatch(/<ul class="bu-event__audiences" aria-label="対象"><li>小学生以上<\/li><li>親子<\/li><\/ul>/);
  });

  it("keeps the status, title, date, municipality, 無料 and the audiences in the compact layout, so a parent can tell whether an event fits before opening it", () => {
    const markup = html(<EventCard event={event} now={NOW} layout="compact" />);
    expect(markup).toContain("2026/12/12(土) 18:00〜20:00");
    expect(markup).toContain(">浜松市<");
    expect(markup).toContain(
      '<div class="bu-event__audience-slot"><span class="bu-event__free">無料</span><ul class="bu-event__audiences" aria-label="対象"><li>小学生以上</li><li>親子</li></ul></div>',
    );
    expect(markup).not.toContain("市民天文台");
    expect(markup).not.toContain("bu-event__category");
  });

  it("says nothing about the fee in the compact layout unless the event is free, since a paid note is too long for a chip and an unknown fee is never shown as 不明", () => {
    for (const fee of [null, { kind: "paid", amount: 1500, note: "高校生以下無料" }] as const) {
      const markup = html(<EventCard event={{ ...event, fee }} now={NOW} layout="compact" />);
      expect(markup).not.toContain("bu-event__free");
      expect(markup).not.toMatch(/無料|有料|不明/);
    }
  });

  it("does not repeat 無料 as a chip in the list layout, which already has a fee row", () => {
    expect(html(<EventCard event={event} now={NOW} />)).not.toContain("bu-event__free");
  });

  it("labels each meta line for screen readers, since the icons carry no text", () => {
    const markup = html(<EventCard event={event} now={NOW} />);
    for (const term of ["日時", "場所", "料金"]) expect(markup).toContain(`<span class="bu-event__sr">${term}</span>`);
  });

  it("shows the status computed from now as a badge", () => {
    expect(html(<EventCard event={event} now={NOW} />)).toMatch(/bu-status--info[^>]*>.*開催前</);
    expect(html(<EventCard event={event} now="2026-12-12T19:00:00+09:00" />)).toMatch(/bu-status--success[^>]*>.*開催中</);
  });

  it("emphasizes cancelled and rescheduled events and tones down ended ones", () => {
    expect(html(<EventCard event={{ ...event, status: "cancelled" }} now={NOW} />)).toMatch(/bu-status--danger is-emphasized[^>]*>.*中止</);
    expect(html(<EventCard event={{ ...event, status: "rescheduled" }} now={NOW} />)).toMatch(/bu-status--warning is-emphasized[^>]*>.*日程変更</);
    const ended = html(<EventCard event={event} now="2026-12-13T00:00:00+09:00" />);
    expect(ended).toMatch(/bu-status--muted[^>]*>.*終了</);
    expect(ended).toMatch(/^<article class="bu-event bu-event--list is-ended"/);
  });

  it("leaves the row empty, without an icon or 不明, when the date, place or fee is missing, as an empty dt and dd pair hidden from screen readers so the list stays valid HTML", () => {
    for (const layout of ["list", "compact"] as const) {
      const markup = html(
        <EventCard event={{ ...event, schedule: null, venue: null, municipality: null, fee: null }} layout={layout} now={NOW} />,
      );
      const rows = markup.match(/<div class="bu-event__row"[^>]*>.*?<\/div>/g) ?? [];
      expect(rows.length, layout).toBeGreaterThan(0);
      for (const row of rows) expect(row, layout).toBe('<div class="bu-event__row" aria-hidden="true"><dt></dt><dd></dd></div>');
      expect(markup, layout).not.toMatch(/日時不明|場所不明|料金不明/);
      expect(markup, layout).not.toContain("bu-event__sr");
    }
  });

  it("still marks the status as 不明 when the date is missing, since the badge is not a meta row", () => {
    const markup = html(<EventCard event={{ ...event, schedule: null }} now={NOW} />);
    expect(markup).toMatch(/bu-status--neutral[^>]*>.*不明</);
  });

  it("leaves the place row empty in the compact layout when the municipality is missing, even if the venue is known", () => {
    const markup = html(<EventCard event={{ ...event, municipality: null }} layout="compact" now={NOW} />);
    expect(markup).not.toContain("bu-event__sr\">場所");
    expect(markup).not.toContain("場所不明");
  });

  it("keeps formatEventFee saying 料金不明 for a missing fee, for pages that list every field such as the event page", () => {
    expect(formatEventFee(null)).toBe("料金不明");
  });

  it("shows whichever of the venue and the municipality is known", () => {
    expect(html(<EventCard event={{ ...event, venue: null }} now={NOW} />)).toContain(">浜松市<");
    expect(html(<EventCard event={{ ...event, municipality: undefined }} now={NOW} />)).toContain(">市民天文台<");
  });

  it("leaves out the category and the audience list when the data has none", () => {
    const markup = html(<EventCard event={{ ...event, category: null, audiences: [] }} now={NOW} />);
    expect(markup).not.toContain("bu-event__category");
    expect(markup).not.toContain("bu-event__audiences");
  });

  it("shows a paid fee in yen with its note", () => {
    expect(html(<EventCard event={{ ...event, fee: { kind: "paid", amount: 1500, note: "高校生以下無料" } }} now={NOW} />)).toContain(
      ">有料 ￥1,500（高校生以下無料）<",
    );
    expect(formatEventFee({ kind: "paid", amount: 500 })).toBe("有料 ￥500");
  });

  it("says 有料 with the source note when the amount is not a number, without 金額不明", () => {
    expect(formatEventFee({ kind: "paid", amount: null, note: "各回 500円" })).toBe("有料（各回 500円）");
    expect(html(<EventCard event={{ ...event, fee: { kind: "paid", amount: null, note: "各回 500円" } }} now={NOW} />)).toContain(
      ">有料（各回 500円）<",
    );
  });

  it("says only 有料 when neither the amount nor a note is known, without guessing an amount or saying 金額不明", () => {
    expect(formatEventFee({ kind: "paid", amount: null })).toBe("有料");
    const markup = html(<EventCard event={{ ...event, fee: { kind: "paid", amount: null } }} now={NOW} />);
    expect(markup).toContain(">有料<");
    expect(markup).not.toContain("金額不明");
  });

  it("keeps saying 無料 for a free event", () => {
    expect(formatEventFee({ kind: "free" })).toBe("無料");
  });

  it("renders a footer slot for a small source line", () => {
    expect(html(<EventCard event={event} now={NOW} footer={<p className="src">出典</p>} />)).toContain(
      '<div class="bu-event__footer"><p class="src">出典</p></div>',
    );
  });

  it("renders the title at the requested heading level, h3 by default", () => {
    expect(html(<EventCard event={event} headingLevel={2} />)).toContain('<h2 class="bu-event__title">');
  });
});

describe("EventCard keeps the same size whatever the content", () => {
  const rule = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
  };
  const sparse = { ...event, schedule: null, venue: null, municipality: null, category: null, fee: null, audiences: [] };

  it("renders the same rows for a sparse event as for a full one in each layout", () => {
    const rows = (markup: string) => markup.match(/class="bu-event__(top|title|meta|row|audience-slot|footer)"/g);
    for (const layout of ["list", "compact"] as const) {
      expect(rows(html(<EventCard event={sparse} layout={layout} />)), layout).toEqual(
        rows(html(<EventCard event={event} layout={layout} now="2026-12-09T12:00:00+09:00" />)),
      );
    }
  });

  it("shortens an audience wider than the card with an ellipsis, without shrinking short ones that share the row", () => {
    const chip = rule(".bu-event__audiences li");
    for (const style of ["flex: none", "max-width: 100%", "overflow: hidden", "text-overflow: ellipsis"]) {
      expect(chip).toContain(style);
    }
  });

  it("reserves the audience row in both layouts even when there is nothing to put in it", () => {
    for (const layout of ["list", "compact"] as const) {
      expect(html(<EventCard event={sparse} layout={layout} />), layout).toContain('<div class="bu-event__audience-slot"></div>');
    }
    expect(rule(".bu-event__audience-slot")).toContain("height: 24px");
    expect(rule(".bu-event__audiences")).toContain("flex-wrap: nowrap");
  });

  it("reserves two lines for the title, plus the 8px of padding that keeps its focus ring whole, and clamps longer titles to two", () => {
    expect(rule(".bu-event__title")).toContain("min-height: calc(1em * var(--leading-normal) * 2 + 8px)");
    expect(rule(".bu-event__title")).toContain("-webkit-line-clamp: 2");
  });

  it("keeps the same rows for a sparse card as for a full one, giving an empty row the height of one line, so rows still line up in a grid", () => {
    const rows = (markup: string) => markup.match(/class="bu-event__row"/g)?.length;
    for (const layout of ["list", "compact"] as const) {
      expect(rows(html(<EventCard event={sparse} layout={layout} />)), layout).toBe(rows(html(<EventCard event={event} layout={layout} />)));
    }
    expect(rule(".bu-event__row")).toContain("min-height: calc(1em * var(--leading-normal) * 1)");
  });

  it("keeps each meta line to one line and cuts the rest with an ellipsis, leaving the full text in the markup", () => {
    const dd = rule(".bu-event__row dd");
    expect(dd).toContain("white-space: nowrap");
    expect(dd).toContain("text-overflow: ellipsis");
    expect(html(<EventCard event={{ ...event, venue: "とても長い会場の名前".repeat(5) }} />)).toContain("とても長い会場の名前".repeat(5));
  });

  it("stretches to the height of its grid row and pins the footer to the bottom, so cards side by side line up", () => {
    expect(rule(".bu-event")).toContain("height: 100%");
    expect(rule(".bu-event__footer")).toContain("margin-top: auto");
  });
});
