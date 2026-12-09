import { describe, expect, it } from "vitest";
import { linkAction } from "./links";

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
