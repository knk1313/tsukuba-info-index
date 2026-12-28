import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "../../app/robots";
import { GET } from "../../app/llms.txt/route";
import { llmsText } from "./llms";

afterEach(() => vi.unstubAllEnvs());

describe("robots.txt", () => {
  it("lets AI crawlers in on the same terms as search engines, so answers can cite the site", () => {
    const { rules } = robots();
    const list = Array.isArray(rules) ? rules : [rules];
    expect(list).toHaveLength(1);
    expect(list[0].userAgent).toBe("*");
    expect(list[0].allow).toBe("/");
  });

  it("keeps the admin screens, the component canvas and free-text search results out of every crawler", () => {
    const [rule] = [robots().rules].flat();
    expect(rule.disallow).toEqual(["/admin", "/canvas", "/search"]);
  });

  it("points to the sitemap", () => {
    vi.stubEnv("SITE_URL", "https://example.org");
    expect(robots().sitemap).toBe("https://example.org/sitemap.xml");
  });
});

describe("llms.txt", () => {
  it("follows the llms.txt layout: one title, a one-line summary as a quote, then sections of links", () => {
    const text = llmsText();
    const lines = text.split("\n");
    expect(lines[0]).toBe("# つくばについて");
    expect(lines[2]).toMatch(/^> .+/);
    expect(text.match(/^# /gm)).toHaveLength(1);
    expect(text).toMatch(/^## /m);
    expect(text.endsWith("\n")).toBe(true);
  });

  it("links only to indexable public pages with absolute URLs on the site domain", () => {
    vi.stubEnv("SITE_URL", "https://example.org");
    const urls = [...llmsText().matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
    expect(urls).toEqual([
      "https://example.org/events",
      "https://example.org/calendar",
      "https://example.org/seasons",
      "https://example.org/facilities",
      "https://example.org/facilities/all",
      "https://example.org/spots",
      "https://example.org/spots/map",
      "https://example.org/workspaces",
      "https://example.org/areas",
      "https://example.org/sitemap.xml",
    ]);
  });

  it("tells readers that each page shows its sources and last verified time, and to check the official site before going", () => {
    const text = llmsText();
    expect(text).toContain("出典");
    expect(text).toContain("最終確認日時");
    expect(text).toContain("公式サイト");
  });

  it("does not list areas or entities by name, because they change with the data and the sitemap already lists them", () => {
    expect(llmsText()).not.toMatch(/\/(events|facilities|spots|workspaces)\/[0-9a-f]{10}/);
    expect(llmsText()).not.toMatch(/\/areas\/[a-z]/);
  });

  it("is served as UTF-8 Markdown", async () => {
    const response = GET();
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(await response.text()).toBe(llmsText());
  });
});
