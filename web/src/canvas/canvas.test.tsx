import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SURFACE_ATTR } from "./controller";
import { DialogDemo } from "./demos";
import { PROVENANCES, getEventStatus, getFreshness } from "../components";
import { reviewEntries } from "./samples/sampleAdmin";
import { sampleArticles } from "./samples/sampleArticles";
import {
  LOCAL_NOW,
  adminArticleRows,
  adminNavItems,
  adminNavItemsWithoutCount,
  articleMenuItems,
  articles,
  attribution,
  authors,
  eventByStatus,
  reviewSamples,
  revisionSamples,
} from "./fixtures";
import { GroupView } from "./GroupView";
import { GROUP_WIDTH } from "./layout";
import { OMITTED } from "./variants";

const group = {
  id: "sample",
  title: "Sample",
  comparisons: [
    {
      id: "row",
      title: "行",
      slots: [{ label: "a", render: () => <button className="preview">押す</button> }],
    },
  ],
};

describe("group layout", () => {
  const markup = renderToStaticMarkup(<GroupView group={group} />);

  it("marks the group shell as empty canvas space where a drag pans", () => {
    for (const cls of ["cv-group", "cv-group__frame", "cv-cmp", "cv-slots", "cv-slot", "cv-slot__preview"]) {
      expect(markup, cls).toMatch(new RegExp(`class="${cls}"[^>]*${SURFACE_ATTR}=""`));
    }
  });

  it("never marks preview content, titles or labels as canvas space, so they keep clicks and text selection", () => {
    expect(markup).toMatch(/<button class="preview">/);
    expect(markup).not.toMatch(new RegExp(`class="(preview|cv-group__title|cv-cmp__title|cv-slot__label)"[^>]*${SURFACE_ATTR}`));
  });

  it("puts the title before the dashed frame and labels it as the group name", () => {
    expect(markup).toMatch(/<h2 id="group-sample-title" class="cv-group__title">Sample<\/h2><div class="cv-group__frame"/);
    expect(markup).toContain('id="group-sample"');
    expect(markup).toContain('aria-labelledby="group-sample-title"');
  });

  it("gives every group the same fixed width", () => {
    expect(markup).toContain(`width:${GROUP_WIDTH}px`);
  });
});

describe("sample data and demos", () => {
  it("uses only local sample images", () => {
    const images = [...Object.values(articles).map((a) => a.thumbnail), ...Object.values(authors).map((a) => ("avatar" in a ? a.avatar : undefined))];
    for (const src of images.filter(Boolean)) expect(src).toMatch(/^\/samples\//);
  });

  it("gives menu items no side effects; the only link is caught by the canvas link policy", () => {
    const items = articleMenuItems({ link: null, bookmark: null, open: null, flag: null, trash: null });
    expect(items.every((item) => item.onSelect === undefined)).toBe(true);
    expect(items.filter((item) => item.href).map((item) => item.href)).toEqual(["/n/sample-1"]);
  });

  it("opens every dialog example from the same trigger", () => {
    const triggers = [
      <DialogDemo key="a" size="sm" title="a" />,
      <DialogDemo key="b" title="b" description="d" withFooter />,
    ].map((node) => renderToStaticMarkup(node));
    expect(new Set(triggers).size).toBe(1);
  });

  it("shows each event status with sample data that really has that status at the fixed time", () => {
    for (const [status, event] of Object.entries(eventByStatus)) expect(getEventStatus(event, LOCAL_NOW), status).toBe(status);
  });

  it("shows each freshness with a check time that really has that freshness at the fixed time", () => {
    for (const [freshness, checkedAt] of Object.entries(attribution.checkedAt)) {
      expect(getFreshness(checkedAt, LOCAL_NOW, 90), freshness).toBe(freshness);
    }
  });

  it("shows one revision for every actor, so each actor's color and label appear", () => {
    expect(revisionSamples.map((r) => r.actor).sort()).toEqual([...PROVENANCES].sort());
  });

  it("shows the admin components with the same articles and review queue as the blog admin demo", () => {
    expect(adminArticleRows).toBe(sampleArticles);
    expect(adminNavItems.map((i) => i.count)).toEqual([sampleArticles.length, reviewEntries.length, undefined]);
    const demoItems = new Set(reviewEntries.flatMap((e) => e.items));
    for (const key of ["same", "changed", "evidenceMissing", "requiredEmpty"] as const) expect(demoItems.has(reviewSamples[key]), key).toBe(true);
  });

  it("shows the no-count admin nav with the same items as the counted one, only without counts", () => {
    expect(adminNavItemsWithoutCount).toEqual(adminNavItems.map((i) => ({ id: i.id, label: i.label, href: i.href })));
    for (const item of adminNavItemsWithoutCount) expect("count" in item, item.id).toBe(false);
  });

  it("explains every omitted variant", () => {
    for (const entry of OMITTED) expect(entry.why.length, entry.what).toBeGreaterThan(0);
  });
});
