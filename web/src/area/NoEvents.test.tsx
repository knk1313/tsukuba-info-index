import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NoEvents } from "./NoEvents";

describe("a list of events without a result", () => {
  it("says the fact in one sentence and then links to one place alone, the month or the list without conditions", () => {
    expect(renderToStaticMarkup(<NoEvents monthHref="/events?date=month" listHref="/events" />)).toBe('<p class="app__empty">条件に合うイベントはありません。<a href="/events?date=month">今月のイベント</a></p>');
    expect(renderToStaticMarkup(<NoEvents monthHref={null} listHref="/events" />)).toBe('<p class="app__empty">条件に合うイベントはありません。<a href="/events">条件をクリア</a></p>');
  });
});
