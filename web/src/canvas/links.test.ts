import { describe, expect, it } from "vitest";
import { formTarget, linkAction } from "./links";

const groups = new Set(["avatar", "article-card"]);

describe("link policy for previews and their portals", () => {
  it("moves the camera for a link to a group on the canvas", () => {
    expect(linkAction("#group-article-card", groups)).toEqual({ kind: "group", groupId: "article-card" });
  });

  it("keeps the page for a link to a group that does not exist", () => {
    expect(linkAction("#group-missing", groups)).toEqual({ kind: "stay" });
  });

  it("keeps the page for links that would leave the canvas", () => {
    for (const href of ["/n/sample-1", "https://example.com/", "#", "#top", "mailto:a@example.com", ""]) {
      expect(linkAction(href, groups), href).toEqual({ kind: "stay" });
    }
  });
});

describe("form policy for previews and their portals", () => {
  it("describes where a GET form would go, keeping repeated names and empty values", () => {
    expect(
      formTarget("", [
        ["category", "nature"],
        ["category", "food"],
        ["date", ""],
      ]),
    ).toBe("?category=nature&category=food&date=");
  });

  it("keeps the form's own action path in front of the query", () => {
    expect(formTarget("/events", [["sort", "new"]])).toBe("/events?sort=new");
  });

  it("encodes Japanese text the way the browser would", () => {
    expect(formTarget("", [["q", "星 空"]])).toBe("?q=%E6%98%9F+%E7%A9%BA");
  });
});
