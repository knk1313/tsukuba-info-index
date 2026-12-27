import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import eventPage from "../(site)/events/[id]/page.tsx?raw";
import css from "../site.css?raw";
import { NextStep, eventNextStep, placeNextStep } from "./NextStep";
import placePages from "./PlacePages.tsx?raw";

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

describe("the step after the facts of an event", () => {
  it("is the application when there is one, else a last check on the official site", () => {
    expect(eventNextStep({ officialUrl: OFFICIAL, applicationUrl: APPLY, ended: false, asPlanned: true })).toEqual({ href: APPLY, label: "申込・予約のページへ進む", outbound: "reserve" });
    expect(eventNextStep({ officialUrl: OFFICIAL, applicationUrl: null, ended: false, asPlanned: true })).toEqual({ href: OFFICIAL, label: "最新の開催情報を公式サイトで確認", outbound: "official" });
    expect(eventNextStep({ officialUrl: null, applicationUrl: null, ended: false, asPlanned: true })).toBeNull();
  });

  it("is never the application for an event that is called off or put off, but the official site, which says what happens now", () => {
    expect(eventNextStep({ officialUrl: OFFICIAL, applicationUrl: APPLY, ended: false, asPlanned: false })).toEqual({ href: OFFICIAL, label: "最新の開催情報を公式サイトで確認", outbound: "official" });
    expect(eventNextStep({ officialUrl: null, applicationUrl: APPLY, ended: false, asPlanned: false })).toBeNull();
  });

  it("is left out once the event is over, since there is nothing left to go to", () => {
    expect(eventNextStep({ officialUrl: OFFICIAL, applicationUrl: APPLY, ended: true, asPlanned: true })).toBeNull();
  });
});

describe("the link itself", () => {
  it("opens in a new tab, says so to screen readers, and is counted by the same event as the button at the top, so the share of visits that move on keeps its meaning", () => {
    const markup = renderToStaticMarkup(<NextStep step={placeNextStep(OFFICIAL, ["利用時間"])} />);
    expect(markup).toContain(`href="${OFFICIAL}" target="_blank" rel="noopener" data-outbound="official"`);
    expect(markup).toContain("（新しいタブで開きます）");
    expect(renderToStaticMarkup(<NextStep step={null} />)).toBe("");
  });

  it("stands right after the facts on both kinds of page", () => {
    expect(placePages).toMatch(/<\/dl>\s*<NextStep step=\{placeNextStep\(place\.official_url, rows\.map\(\(row\) => row\.term\)\)\} \/>/);
    expect(eventPage).toMatch(/<\/dl>\s*<NextStep step=\{eventNextStep\(\{ officialUrl: event\.official_url, applicationUrl, ended, asPlanned: summary\.status === "scheduled" \}\)\} \/>/);
  });

  it("wraps a long label on a narrow phone instead of running off the screen, whatever order the style sheets load in, and stays tall enough for a thumb", () => {
    const rule = /\.app__detail \.app__next-step \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("white-space: normal");
    expect(rule).toContain("min-height: 48px");
    expect(rule).toContain("height: auto");
  });
});
