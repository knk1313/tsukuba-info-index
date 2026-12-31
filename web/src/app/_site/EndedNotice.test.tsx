import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import eventPage from "../(site)/events/[id]/page.tsx?raw";
import { EndedNotice } from "@/area/EndedNotice";

describe("the page of an event that is over", () => {
  it("says so in words and leads to coming events in the same city", () => {
    const markup = renderToStaticMarkup(<EndedNotice held city={{ slug: "yokohama-naka", name: "横浜市中区" }} />);
    expect(markup).toContain("このイベントは終了しました。");
    expect(markup).toContain('<a href="/areas/yokohama-naka/events">横浜市中区のこれからのイベント</a>');
  });

  it("leads to all coming events when the city is not known or has none, so the link is never a 404", () => {
    expect(renderToStaticMarkup(<EndedNotice held city={null} />)).toContain('<a href="/events">これからのイベント</a>');
    expect(eventPage).toContain('<EndedNotice held={status === "ended"} city={others.length > 0 ? entity.city : null} />');
  });

  it("does not say a cancelled or moved event was held, only that its date has passed", () => {
    const markup = renderToStaticMarkup(<EndedNotice held={false} city={null} />);
    expect(markup).toContain("このイベントの開催日は過ぎました。");
    expect(markup).not.toContain("終了しました");
  });

  it("judges by the dates and not by the badge, so a cancelled event past its date loses its application button too", () => {
    expect(eventPage).toContain("const ended = isOver(event.occurrences, new Date(now));");
    expect(eventPage).toContain("over: ended,");
  });

  it("takes the place of the warning about old information, and drops the application button, since neither helps once it is over", () => {
    expect(eventPage).toContain("{!ended && entity.status === \"stale\" && (");
    expect(eventPage).toContain("reservationUrl={applicationUrl}");
    expect(eventPage).toContain("const applicationUrl = openApplicationUrl({ url: event.application_url, ended, status: summary.status });");
    expect(eventPage).toContain("sourcesFirst(event.official_url, applicationUrl)");
  });
});
