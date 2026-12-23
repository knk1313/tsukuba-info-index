import { describe, expect, it } from "vitest";
import source from "./sitemap.ts?raw";

describe("sitemap", () => {
  it("lists the weekend list and each category list only while it has something to show, since an empty one is kept out of search results", () => {
    expect(source).toContain('if ((await searchEvents(parseEventQuery({ date: "weekend" }), now, 1)).total > 0) urls.push("/events?date=weekend");');
    expect(source).toContain("if ((await list.total(category.slug)).total > 0) urls.push(`${list.path}?category=${category.slug}`);");
  });

  it("lists the children's events of this weekend only while there are some", () => {
    expect(source).toContain('if ((await searchEvents(parseEventQuery({ date: "weekend", category: "kids" }), now, 1)).total > 0) urls.push("/events?date=weekend&category=kids");');
  });

  it("escapes & in the address of a list with two conditions, since Next.js writes addresses as they are and a bare & breaks the whole XML file", () => {
    expect(source).toContain('landings.map((path) => ({ url: absoluteUrl(path).replaceAll("&", "&amp;") }))');
  });

  it("covers the category lists of events, facilities and spots, the same three kinds the top page links", () => {
    expect(source).toContain('{ path: "/events", kind: "event"');
    expect(source).toContain('(["facility", "spot"] as const)');
  });

  it("is rebuilt at most once an hour, so the checks above do not run on every request", () => {
    expect(source).toContain('cacheLife("hours");');
  });
});
