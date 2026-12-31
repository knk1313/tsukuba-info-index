import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EntityHeader } from "@/components";
import eventPage from "../(site)/events/[id]/page.tsx?raw";
import css from "../site.css?raw";
import { NextStep, eventNextStep, openApplicationUrl, placeNextStep } from "./NextStep";
import placePages from "./PlacePages.tsx?raw";
import { sourcesFirst } from "./detail-order";

const OFFICIAL = "https://www.city.tsukuba.lg.jp/a.html";
const APPLY = "https://apply.example.jp/1";

describe("the step after the facts of a place", () => {
  it("names what the reader still has to check, taken from the rows just read, and promises nothing about rows that are not there", () => {
    expect(placeNextStep(OFFICIAL, ["住所", "利用時間", "休み", "予約"])?.label).toBe("利用時間と休みを公式サイトで確認");
    expect(placeNextStep(OFFICIAL, ["住所", "利用時間"])?.label).toBe("利用時間を公式サイトで確認");
    expect(placeNextStep(OFFICIAL, ["住所", "休み"])?.label).toBe("休みを公式サイトで確認");
    expect(placeNextStep(OFFICIAL, ["住所", "予約"])?.label).toBe("予約方法を公式サイトで確認");
    expect(placeNextStep(OFFICIAL, ["住所"])?.label).toBe("公式サイトでくわしく見る");
  });

  it("is left out without an official site, where the sources already stand right after the facts", () => {
    expect(placeNextStep(null, ["利用時間"])).toBeNull();
    expect(placeNextStep("javascript:alert(1)", ["利用時間"])).toBeNull();
  });
});

describe("whether an event can be applied for", () => {
  it("is so only while the event goes ahead as planned and is not over", () => {
    expect(openApplicationUrl({ url: APPLY, ended: false, status: "scheduled" })).toBe(APPLY);
    expect(openApplicationUrl({ url: APPLY, ended: true, status: "scheduled" })).toBeNull();
    expect(openApplicationUrl({ url: null, ended: false, status: "scheduled" })).toBeNull();
  });

  it("is never so for an event that is called off or put off, whether or not its old date has passed, since the form may still take names for a day that no longer stands", () => {
    for (const status of ["cancelled", "rescheduled"] as const) {
      expect(openApplicationUrl({ url: APPLY, ended: false, status })).toBeNull();
      expect(openApplicationUrl({ url: APPLY, ended: true, status })).toBeNull();
    }
  });

  it("is decided once on the page, and the button at the top, the button after the facts and the place of the sources all follow it", () => {
    expect(eventPage).toContain("const applicationUrl = openApplicationUrl({ url: event.application_url, ended, status: summary.status });");
    expect(eventPage.match(/event\.application_url/g)).toHaveLength(1);
    expect(eventPage).toContain("reservationUrl={applicationUrl}");
    expect(eventPage).toContain("sourcesFirst(event.official_url, applicationUrl)");
    expect(eventPage).toMatch(/<FactTable\b[\s\S]*?\}\)\)\}\s*\/>\s*<NextStep step=\{eventNextStep\(\{ officialUrl: event\.official_url, applicationUrl, ended \}\)\} \/>/);
  });

  it("leaves the official site as the only button at the top of a cancelled event, and puts the sources right after the facts when there is no official site either", () => {
    const applicationUrl = openApplicationUrl({ url: APPLY, ended: false, status: "cancelled" });
    const header = renderToStaticMarkup(<EntityHeader title="講座" officialUrl={OFFICIAL} reservationUrl={applicationUrl} />);
    expect(header).toContain(`href="${OFFICIAL}"`);
    expect(header).not.toContain(APPLY);
    expect(sourcesFirst(OFFICIAL, applicationUrl)).toBe(false);
    expect(sourcesFirst(null, applicationUrl)).toBe(true);
  });
});

describe("the step after the facts of an event", () => {
  it("is the application when the event can be applied for, else a last check on the official site", () => {
    expect(eventNextStep({ officialUrl: OFFICIAL, applicationUrl: APPLY, ended: false })).toEqual({ href: APPLY, label: "申込・予約のページへ進む", outbound: "reserve" });
    expect(eventNextStep({ officialUrl: OFFICIAL, applicationUrl: null, ended: false })).toEqual({ href: OFFICIAL, label: "最新の開催情報を公式サイトで確認", outbound: "official" });
    expect(eventNextStep({ officialUrl: null, applicationUrl: null, ended: false })).toBeNull();
  });

  it("is the official site for an event that is called off or put off, which says what happens now", () => {
    const applicationUrl = openApplicationUrl({ url: APPLY, ended: false, status: "cancelled" });
    expect(eventNextStep({ officialUrl: OFFICIAL, applicationUrl, ended: false })).toEqual({ href: OFFICIAL, label: "最新の開催情報を公式サイトで確認", outbound: "official" });
    expect(eventNextStep({ officialUrl: null, applicationUrl, ended: false })).toBeNull();
  });

  it("is left out once the event is over, since there is nothing left to go to", () => {
    expect(eventNextStep({ officialUrl: OFFICIAL, applicationUrl: null, ended: true })).toBeNull();
  });
});

describe("the link itself", () => {
  it("opens in a new tab, says so to screen readers, and is counted by the same event as the button at the top, so the share of visits that move on keeps its meaning", () => {
    const markup = renderToStaticMarkup(<NextStep step={placeNextStep(OFFICIAL, ["利用時間"])} />);
    expect(markup).toContain(`href="${OFFICIAL}" target="_blank" rel="noopener" data-outbound="official"`);
    expect(markup).toContain("（新しいタブで開きます）");
    expect(renderToStaticMarkup(<NextStep step={null} />)).toBe("");
  });

  it("stands right after the facts of a place, as it does on an event", () => {
    expect(placePages).toMatch(/<FactTable\b[\s\S]*?\}\)\)\}\s*\/>\s*<NextStep step=\{placeNextStep\(place\.official_url, rows\.map\(\(row\) => row\.term\)\)\} \/>/);
  });

  it("wraps a long label on a narrow phone instead of running off the screen, whatever order the style sheets load in, and stays tall enough for a thumb", () => {
    const rule = /\.app__detail \.app__next-step \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("white-space: normal");
    expect(rule).toContain("min-height: 48px");
    expect(rule).toContain("height: auto");
  });
});
