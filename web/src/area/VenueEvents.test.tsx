import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import css from "./VenueEvents.css?raw";
import { VenueEvents, type VenueRow } from "./VenueEvents";

const event = (key: string) => ({ key, href: `/events/${key}`, name: `催し${key}`, from: "2027-01-10", to: "2027-01-10", weekday: 0, holiday: false, yearFrom: "2027-12-28", running: null, badge: null, time: null, free: false });
const venues: VenueRow[] = [{ key: "a", name: "文化会館", href: null, events: [event("a1")] }, { key: "b", name: "体育館", href: "/facilities/b", events: [event("b1"), event("b2")] }];
const html = (list = venues) => renderToStaticMarkup(<VenueEvents venues={list} />);

describe("events by venue", () => {
  it("shows one closed row for each venue with the number of its events, and links the page of a venue that has one", () => {
    const markup = html();
    expect(markup).not.toMatch(/<details[^>]* open/);
    expect([...markup.matchAll(/<summary>(.*?)<\/summary>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""))).toEqual(["文化会館（1件）", "体育館（2件）"]);
    expect(markup).toContain('<a href="/facilities/b">体育館の情報</a>');
  });

  it("is left out without venues", () => {
    expect(html([])).toBe("");
  });

  it("keeps the rows one height, with a name too long for the row cut by …", () => {
    expect(css).toContain("min-height: 44px;");
    expect(css).toMatch(/\.app__venue-name \{[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/);
  });

  it("opens a row where it stands: an open row takes no more columns than a closed one, since moving to a line of its own would pull it away from the pointer", () => {
    expect(css).not.toContain("[open])");
    expect(css).not.toContain("grid-column");
  });
});
