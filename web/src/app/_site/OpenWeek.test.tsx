import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlaceCard } from "@/components";
import { hoursBands, openWeek } from "@/lib/open-hours";
import { HoursBands, OpenWeek, todayMarks } from "./OpenWeek";
import css from "./OpenWeek.css?raw";
import today from "./OpenWeekDays.tsx?raw";
import placePages from "./PlacePages.tsx?raw";

const NOW = new Date("2027-01-19T03:00:00Z");
const week = (hours: string, closed: string | null) => renderToStaticMarkup(<OpenWeek week={openWeek(hours, closed) ?? []} now={NOW} />);
const days = (markup: string) => markup.split(/<div class="app__open-day(?=[ "])/).slice(1);
const bands = (hours: string) => renderToStaticMarkup(<HoursBands bands={hoursBands(hours) ?? []} />);

describe("the week picture on a place page", () => {
  const library = week("9:30〜19:00", "月曜日（祝日の場合はその翌日）");

  it("draws seven columns from Sunday, in the order of the site's calendar, and writes 休 in the closed one instead of leaving it to color", () => {
    expect(library.match(/<span[^>]*>[日月火水木金土]<\/span>/g)?.map((s) => s.replace(/<[^>]+>/g, ""))).toEqual([..."日月火水木金土"]);
    expect(days(library)).toHaveLength(7);
    expect(days(library)[1]).toContain("<b>休</b>");
    expect(days(library)[1]).not.toContain("app__open-slot");
    expect(library.match(/<b>休<\/b>/g)).toHaveLength(1);
  });

  it("places every slot on one axis shared by all days", () => {
    expect(days(library)[2]).toContain("--from:4.17%;--to:83.33%");
    expect(library.match(/\d+時<\/span>/g)).toEqual(["9時</span>", "12時</span>", "15時</span>", "18時</span>", "21時</span>"]);
  });

  it("gives screen readers the same week in words and hides the drawing from them", () => {
    expect(library).toContain('<p class="bu-entity__sr">火〜日曜日は9:30〜19:00。月曜日は休み。</p>');
    expect(library).toContain('class="app__open-chart" aria-hidden="true"');
  });

  it("draws a day closed only on some weeks paler, with those weeks in words on it", () => {
    const some = days(week("9:00〜17:00", "第2・第4月曜日"));
    expect(some[1]).toMatch(/^ has-note.*app__open-slot.*第2・4は休み/);
    expect(some[1]).not.toContain("休</b>");
  });

  it("writes 記載なし, not 休, on a day the sources do not mention", () => {
    const sunday = days(week("平日 9:00〜17:00", null))[0];
    expect(sunday).toContain("記載なし");
    expect(sunday).not.toContain("休");
  });
});

describe("marking today", () => {
  it("offers today and tomorrow in Tokyo, since the page is cached for up to an hour and may be read past midnight", () => {
    expect(todayMarks(new Date("2027-01-19T14:59:00Z"))).toEqual({ "2027-01-19": 2, "2027-01-20": 3 });
    expect(todayMarks(new Date("2027-01-19T15:00:00Z"))).toEqual({ "2027-01-20": 3, "2027-01-21": 4 });
  });

  it("offers no day on which the ordinary week may not hold", () => {
    expect(todayMarks(new Date("2026-12-31T03:00:00Z"))).toEqual({});
    expect(todayMarks(new Date("2027-01-10T03:00:00Z"))).toEqual({ "2027-01-10": 0 });
  });

  it("offers no day the closing days name by date, since the week still draws that weekday as open", () => {
    const closed = "年末年始（12月29日〜1月3日）、1月18日、臨時休館日";
    expect(todayMarks(new Date("2027-01-17T03:00:00Z"), closed)).toEqual({ "2027-01-17": 0 });
    expect(todayMarks(new Date("2027-01-18T03:00:00Z"), closed)).toEqual({ "2027-01-19": 2 });
    expect(placePages).toContain("now={new Date(now)} closedDays={place.closed_days_text} />");
  });

  it("leaves the choice to the browser's clock, so the cached markup marks no day, and changes only colors so nothing moves", () => {
    expect(week("9:30〜19:00", "月曜日")).not.toContain("is-today");
    expect(today).toContain("useSyncExternalStore(subscribe, today, notYetKnown)");
    expect(css.match(/\.is-today \{([^}]*)\}/)?.[1]).not.toMatch(/width|height|padding|margin/);
  });
});

describe("forced colors, where the browser drops the backgrounds the pictures are made of", () => {
  const forced = css.slice(css.indexOf("@media (forced-colors: active)"));

  it("fills slots, bands and today with system colors, which are kept, and only outlines a slot under words so they stay legible", () => {
    expect(forced).toMatch(/\.app__open-slot,\s*\.app__band-slot \{\s*background: CanvasText;/);
    expect(forced).toMatch(/\.app__open-day\.has-note \.app__open-slot \{\s*border: 1px solid CanvasText;\s*background: Canvas;/);
    expect(forced).toMatch(/\.app__open-names \.is-today \{[^}]*background: Highlight;\s*color: HighlightText;/);
  });
});

describe("where the pictures show", () => {
  it("keeps the exact wording in the facts next to the picture, for facilities and workspaces only", () => {
    expect(placePages).toContain('const week = kind === "spot" ? null : openWeek(place.hours_text, place.closed_days_text);');
    expect(placePages).toMatch(/row\.value\s*\)\}\s*\{row\.term === "利用時間" && week && <OpenWeek /);
  });

  it("gives the band to the workspace list alone; a card without one stays exactly as it was", () => {
    expect(placePages.match(/hoursChart=/g)).toHaveLength(1);
    expect(placePages).toContain('hoursChart={config.kind === "workspace" && hoursChart(row)}');
    const place = { id: "1", name: "館", href: "/w/1", hoursSummary: "9:00〜22:00" };
    expect(renderToStaticMarkup(<PlaceCard place={place} hoursChart={null} />)).toBe(renderToStaticMarkup(<PlaceCard place={place} />));
    expect(renderToStaticMarkup(<PlaceCard place={place} hoursChart={<i />} />)).toContain("9:00〜22:00");
  });
});

describe("the band on a card", () => {
  it("runs from 6:00 to 24:00 on every card, with the label column kept even when empty, so the bands line up down the list", () => {
    expect(bands("6:00〜24:00")).toContain("--from:0.00%;--to:100.00%");
    expect(bands("9:00〜18:00")).toContain('<span class="app__band-label"></span>');
    expect(css).toMatch(/\.app__band-label \{[^}]*width: var\(--label\)/);
  });

  it("is hidden from screen readers, which read the exact wording in the row above in full even where a narrow card cuts it off, so the hours are heard once", () => {
    const place = { id: "1", name: "館", href: "/w/1", hoursSummary: "平日 10:00〜20:00" };
    const card = renderToStaticMarkup(<PlaceCard place={place} hoursChart={<HoursBands bands={hoursBands(place.hoursSummary) ?? []} />} />);
    expect(card).toContain('<div class="app__band" aria-hidden="true">');
    expect(card.match(/10:00〜20:00/g)).toHaveLength(1);
  });
});
