import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const FREE = { VERCEL_PROJECT_PRODUCTION_URL: "somewhere.vercel.app" };

async function withOwnUrl(ownUrl: string | null) {
  vi.resetModules();
  const { SITE } = await vi.importActual<typeof import("../../site")>("../../site");
  vi.doMock("../../site", () => ({ SITE: { ...SITE, ownUrl } }));
  return import("./config");
}

describe("a site whose settings name its own address", () => {
  let config: Awaited<ReturnType<typeof withOwnUrl>>;

  beforeAll(async () => {
    config = await withOwnUrl("https://example.org");
  });
  afterAll(() => {
    vi.doUnmock("../../site");
    vi.resetModules();
  });

  it("uses that address unless the environment names another, whatever address the host gives it", () => {
    expect(config.siteUrl({})).toBe("https://example.org");
    expect(config.siteUrl(FREE)).toBe("https://example.org");
    expect(config.siteUrl({ ...FREE, SITE_URL: "https://preview.example.org/" })).toBe("https://preview.example.org");
  });

  it("is open to search engines on every deployment, since keeping a site out is only for the time before it has an address", () => {
    for (const env of [{}, FREE, { SITE_URL: "http://localhost:3000" }]) expect(config.openToSearchEngines(env)).toBe(true);
  });

  it("differs in this from a site without one, which asks the host and stays out until it has a domain", async () => {
    const { siteUrl, openToSearchEngines } = await withOwnUrl(null);
    expect(siteUrl(FREE)).toBe("https://somewhere.vercel.app");
    expect([FREE, {}, { SITE_URL: "https://example.org" }].map((env) => openToSearchEngines(env))).toEqual([false, false, true]);
  });
});
