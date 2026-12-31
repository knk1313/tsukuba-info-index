import { afterEach, describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { PLACE_AMENITIES } from "@/components/amenities";
import { SITE } from "@/site";
import { SECTIONS } from "@/site/sections";
import {
  FONT_FAMILY,
  OG_COLORS,
  detailOgElement,
  extractFontUrl,
  fontCssUrl,
  loadFont,
  ogDrawnText,
  renderDetailOg,
} from "./og";
import type { ShareCard } from "./og-cards";

afterEach(() => vi.unstubAllGlobals());

const CSS = `@font-face {
  font-family: 'Noto Sans JP';
  font-style: normal;
  font-weight: 700;
  src: url(https://fonts.gstatic.com/l/font?kit=abc&skey=1) format('truetype');
}`;

const EVENT: ShareCard = {
  kind: "event",
  name: "冬の星空観察会",
  leaf: { kind: "dates", years: "2027年", from: { date: "1/9", weekday: "土", tone: "saturday" }, to: null, more: true, ended: false },
  time: "10:00〜",
  venue: "関内ホール",
  city: "横浜市中区",
  free: true,
  alt: "",
};

const PLACE: ShareCard = { kind: "place", name: "港の見える丘公園", caption: "横浜市中区・公園", amenities: [...PLACE_AMENITIES], alt: "" };

const drawn = (card: ShareCard) => ogDrawnText(detailOgElement(card));
const markup = (card: ShareCard) => renderToStaticMarkup(detailOgElement(card));

describe("ogDrawnText", () => {
  it("lists every character of the event image once, so no letter is missing from the font and drawn as a box", () => {
    const text = drawn(EVENT);
    for (const c of `冬の星空観察会2027年1/9土ほかの日もあり10:00〜関内ホール・横浜市中区無料${SITE.name}`) expect(text, c).toContain(c);
    expect(new Set(text).size).toBe([...text].length);
  });

  it("covers the words of the ended, cancelled and postponed images", () => {
    if (EVENT.kind !== "event" || EVENT.leaf?.kind !== "dates") throw new Error("not dated");
    for (const c of "終了") expect(drawn({ ...EVENT, leaf: { ...EVENT.leaf, ended: true } }), c).toContain(c);
    for (const c of "日程変更") expect(drawn({ ...EVENT, leaf: { kind: "status", lines: ["日程", "変更"], tone: "warning" } }), c).toContain(c);
  });

  it("covers the label of every amenity, reading through the icon components", () => {
    const text = drawn(PLACE);
    for (const c of "Wi-Fi電源駐車場飲食可個室遊具砂場無料") expect(text, c).toContain(c);
  });

  it("covers the ellipsis of a cut name and asks for nothing that is not drawn", () => {
    const text = drawn({ kind: "place", name: "あ".repeat(200), caption: "A", amenities: [], alt: "説明" });
    for (const c of text) expect(`あ…A${SITE.name}`).toContain(c);
    expect(text).toContain("…");
  });

  it("gives the same text for the same characters in another order, so the font is shared in the cache", () => {
    const place = (name: string) => drawn({ kind: "place", name, caption: "A", amenities: [], alt: "" });
    expect(place("東西")).toBe(place("西東"));
  });
});

describe("detailOgElement", () => {
  it("uses only the colors of the site", async () => {
    const css = await readFile(join(process.cwd(), "src/styles/tokens.css"), "utf8");
    const light = css.slice(0, css.indexOf("}"));
    for (const [token, color] of Object.entries(OG_COLORS)) expect(light).toContain(`--color-${token}: ${color};`);
  });

  it("keeps both days of a range inside the leaf with room at the sides, even two five-character holidays, at one size for both days", () => {
    const REAL = { digit: 0.59, slash: 0.4, kana: 1 };
    const width = (text: string) => [...text].reduce((sum, c) => sum + (/\d/.test(c) ? REAL.digit : c === "/" ? REAL.slash : REAL.kana), 0);
    const day = (date: string, weekday: string) => ({ date, weekday, tone: "off" as const });
    const days = [day("1/9", "土"), day("1/11", "月・祝"), day("10/9", "土"), day("10/10", "日"), day("10/11", "月・祝"), day("11/23", "火・祝")];
    for (const from of days) {
      for (const to of days) {
        const html = markup({ ...EVENT, leaf: { kind: "dates", years: "2027年", from, to, more: true, ended: false } } as ShareCard);
        const parts = (text: string) => [...html.matchAll(new RegExp(`font-size:(\\d+)px;[^"]*">${text}<`, "g"))].map((m) => Number(m[1]));
        const sizes = [...parts(from.date), ...parts(to.date)];
        expect(new Set(sizes).size, `${from.date}〜${to.date}`).toBe(1);
        expect(sizes[0]).toBeGreaterThanOrEqual(80);
        for (const { date, weekday } of [from, to]) {
          expect(width(date) * sizes[0] + 12 + width(weekday) * parts(weekday)[0], `${date} ${weekday}`).toBeLessThanOrEqual(392 - 16 * 2);
        }
      }
    }
  });

  it("keeps the city whole when the venue name is too long, and cuts the venue", () => {
    const html = markup({ ...EVENT, venue: "長い名前の会場".repeat(12), city: "横浜市保土ケ谷区" } as ShareCard);
    expect(html).toContain("…");
    expect(html.replace(/<[^>]+>/g, "")).toContain("・横浜市保土ケ谷区");
  });

  it("puts the city on its own line, without a dangling middle dot, when it does not fit beside the venue", () => {
    const html = markup({ ...EVENT, venue: "横浜みなとみらいホール", city: "横浜市保土ケ谷区" } as ShareCard);
    expect(html).toContain(">横浜みなとみらいホール<");
    expect(html).toContain(">横浜市保土ケ谷区<");
  });

  it("draws an event without a date, venue or city as its name alone, with no empty leaf", () => {
    const html = markup({ kind: "event", name: "冬の星空観察会", leaf: null, time: null, venue: null, city: null, free: false, alt: "" });
    expect(html.replace(/<[^>]+>/g, "")).toBe(`冬の星空観察会${SITE.name}`);
  });

  it("writes the state in words, not by color alone", () => {
    if (EVENT.kind !== "event" || EVENT.leaf?.kind !== "dates") throw new Error("not dated");
    expect(markup({ ...EVENT, leaf: { ...EVENT.leaf, ended: true } })).toContain("2027年 終了");
  });
});

describe("fontCssUrl", () => {
  it("requests the bold weight limited to the given text, percent-encoded", () => {
    const url = new URL(fontCssUrl("つ&"));
    expect(url.origin).toBe("https://fonts.googleapis.com");
    expect(url.pathname).toBe("/css2");
    expect(url.searchParams.get("family")).toBe("Noto Sans JP:wght@700");
    expect(url.searchParams.get("text")).toBe("つ&");
  });
});

describe("extractFontUrl", () => {
  it("returns the first truetype or opentype font url in the css", () => {
    expect(extractFontUrl(CSS)).toBe("https://fonts.gstatic.com/l/font?kit=abc&skey=1");
  });

  it("returns null for css without a font source", () => {
    expect(extractFontUrl("body { color: red }")).toBeNull();
  });

  it("returns null for a woff2 source because the renderer cannot read it", () => {
    expect(extractFontUrl("src: url(https://x/y.woff2) format('woff2');")).toBeNull();
  });
});

describe("loadFont", () => {
  it("returns the font bytes when css and font both load", async () => {
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    const fetchStub = vi.fn(async (input: string | URL | Request) =>
      String(input).includes("googleapis") ? new Response(CSS) : new Response(bytes),
    );
    const data = await loadFont("あ", fetchStub as typeof fetch);
    expect(new Uint8Array(data as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]));
    expect(fetchStub).toHaveBeenCalledTimes(2);
  });

  it("returns null when the css request fails", async () => {
    expect(await loadFont("あ", (async () => new Response("no", { status: 500 })) as typeof fetch)).toBeNull();
  });

  it("returns null when the network throws", async () => {
    expect(
      await loadFont("あ", (async () => {
        throw new Error("offline");
      }) as typeof fetch),
    ).toBeNull();
  });

  it("returns null when the css has no font url", async () => {
    expect(await loadFont("あ", (async () => new Response("")) as typeof fetch)).toBeNull();
  });

  it("returns null when the font file request is not ok", async () => {
    const fetchStub = async (input: string | URL | Request) =>
      String(input).includes("googleapis") ? new Response(CSS) : new Response("x", { status: 404 });
    expect(await loadFont("あ", fetchStub as typeof fetch)).toBeNull();
  });

  it("gives up on a request that does not answer in time, so crawlers still get the shared image before they time out", async () => {
    const hanging = ((_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      })) as typeof fetch;
    expect(await loadFont("あ", hanging, 10)).toBeNull();
  });

  it("asks Next.js to keep both the css and the font in its server cache, since the same characters always give the same font", async () => {
    const fetchStub = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>(async (input) =>
      String(input).includes("googleapis") ? new Response(CSS) : new Response(new Uint8Array([1]).buffer),
    );
    await loadFont("あ", fetchStub as typeof fetch);
    for (const call of fetchStub.mock.calls) expect(call[1]).toMatchObject({ cache: "force-cache" });
  });

  it("returns null for an empty font file", async () => {
    const fetchStub = async (input: string | URL | Request) =>
      String(input).includes("googleapis") ? new Response(CSS) : new Response(new ArrayBuffer(0));
    expect(await loadFont("あ", fetchStub as typeof fetch)).toBeNull();
  });
});

describe("renderDetailOg", () => {
  async function staticPng() {
    return new Uint8Array(await readFile(join(process.cwd(), "public", "og.png")));
  }

  it("serves the static image when the font cannot be fetched", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline");
    });
    const { png, drawn: isDrawn } = await renderDetailOg(EVENT);
    expect(new Uint8Array(png)).toEqual(await staticPng());
    expect(isDrawn).toBe(false);
  });

  it("serves the static image instead of an error when the drawing itself fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const realFetch = fetch;
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input).includes("googleapis")) return new Response(CSS);
      return String(input).includes("gstatic") ? new Response(new Uint8Array([1, 2, 3])) : realFetch(input, init);
    });
    const { png, drawn: isDrawn } = await renderDetailOg(EVENT);
    expect(new Uint8Array(png)).toEqual(await staticPng());
    expect(isDrawn).toBe(false);
    log.mockRestore();
  });

  it("serves the static image without fetching anything when the entity is missing", async () => {
    const fetchStub = vi.fn();
    vi.stubGlobal("fetch", fetchStub);
    const { png } = await renderDetailOg(null);
    expect(new Uint8Array(png)).toEqual(await staticPng());
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it("asks for a font containing only the characters drawn", async () => {
    const fetchStub = vi.fn(async () => new Response("", { status: 500 }));
    vi.stubGlobal("fetch", fetchStub);
    await renderDetailOg(EVENT);
    const url = new URL(String((fetchStub.mock.calls[0] as unknown[])[0]));
    expect(url.searchParams.get("text")).toBe(drawn(EVENT));
    expect(FONT_FAMILY).toBe("Noto Sans JP");
  });
});

describe("deployment", () => {
  it("sends every image address, without an id or with an earlier one, to the one route that draws the picture as it is now, since LINE and X keep the address of the day a page was shared", async () => {
    const { default: config } = await import("../../../next.config");
    expect(await config.rewrites?.()).toEqual([
      {
        source: `/:section(${Object.keys(SECTIONS).join("|")})/:id([0-9a-f]{10})/:image((?:opengraph|twitter)-image[^/]*)/:version?`,
        destination: "/:section/:id~any/:image/card",
      },
    ]);
  });

  it("ships public/og.png with the generated image routes, because Vercel serves public files from its CDN and leaves them out of server functions", async () => {
    const { default: config } = await import("../../../next.config");
    expect(config.outputFileTracingIncludes).toEqual({ "/**/{opengraph,twitter}-image{,/**}": ["./public/og.png"] });
  });
});
