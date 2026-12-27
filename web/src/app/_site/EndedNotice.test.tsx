import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import eventPage from "../(site)/events/[id]/page.tsx?raw";
import { EndedNotice } from "./EndedNotice";

describe("the page of an event that is over", () => {
  it("says so in words and leads to coming events in the same city", () => {
    const markup = renderToStaticMarkup(<EndedNotice city={{ slug: "tsukuba", name: "つくば市" }} />);
    expect(markup).toContain("このイベントは終了しました。");
    expect(markup).toContain('<a href="/areas/tsukuba/events">つくば市のこれからのイベント</a>');
  });

  it("leads to all coming events when the city is not known or has none, so the link is never a 404", () => {
    expect(renderToStaticMarkup(<EndedNotice city={null} />)).toContain('<a href="/events">これからのイベント</a>');
    expect(eventPage).toContain("<EndedNotice city={others.length > 0 ? entity.city : null} />");
  });

  it("takes the place of the warning about old information, and drops the application button, since neither helps once it is over", () => {
    expect(eventPage).toContain("{!ended && entity.status === \"stale\" && (");
    expect(eventPage).toContain("reservationUrl={applicationUrl}");
    expect(eventPage).toContain("const applicationUrl = ended ? null : event.application_url;");
    expect(eventPage).toContain("sourcesFirst(event.official_url, applicationUrl)");
  });
});
