import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EndedNotice } from "./EndedNotice";

describe("the notice on an event that is over", () => {
  it("leads to the coming events of the city, or to all of them without one, and says held only when it was", () => {
    expect(renderToStaticMarkup(<EndedNotice held city={{ slug: "north", name: "北町" }} />)).toContain('このイベントは終了しました。<a href="/areas/north/events">北町のこれからのイベント</a>');
    expect(renderToStaticMarkup(<EndedNotice held={false} city={null} />)).toContain('このイベントの開催日は過ぎました。<a href="/events">これからのイベント</a>');
  });
});
