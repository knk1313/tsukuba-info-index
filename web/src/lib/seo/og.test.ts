import { afterEach, describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  FONT_FAMILY,
  NAME_MAX_LENGTH,
  extractFontUrl,
  fontCssUrl,
  loadFont,
  ogCaption,
  ogDrawnText,
  renderDetailOg,
  truncateName,
} from "./og";

afterEach(() => vi.unstubAllGlobals());

const CSS = `@font-face {
  font-family: 'Noto Sans JP';
  font-style: normal;
  font-weight: 700;
  src: url(https://fonts.gstatic.com/l/font?kit=abc&skey=1) format('truetype');
}`;

describe("truncateName", () => {
  it("keeps a name at the limit unchanged", () => {
    const name = "あ".repeat(NAME_MAX_LENGTH);
    expect(truncateName(name)).toBe(name);
  });

  it("cuts a name over the limit to the limit including a trailing ellipsis", () => {
    const out = truncateName("あ".repeat(NAME_MAX_LENGTH + 10));
    expect([...out]).toHaveLength(NAME_MAX_LENGTH);
    expect(out.endsWith("…")).toBe(true);
  });

  it("counts a surrogate pair as one character", () => {
    const out = truncateName("𠮷".repeat(NAME_MAX_LENGTH + 1));
    expect([...out]).toHaveLength(NAME_MAX_LENGTH);
    expect(out).not.toMatch(/�/);
  });

  it("collapses whitespace and trims the name", () => {
    expect(truncateName("  つくば \n  祭り  ")).toBe("つくば 祭り");
  });
});

describe("ogCaption", () => {
  it("joins city and kind label with a middle dot", () => {
    expect(ogCaption("つくば市", "公共施設")).toBe("つくば市・公共施設");
  });

  it("omits the city when it is unknown", () => {
    expect(ogCaption(null, "イベント")).toBe("イベント");
  });
});

describe("ogDrawnText", () => {
  it("lists each drawn character once, including the site name and caption", () => {
    const text = ogDrawnText("ああい", "つくば市・イベント");
    expect(text).toContain("あ");
    for (const c of "つくばについて") expect(text).toContain(c);
    expect(text.split("").filter((c) => c === "あ")).toHaveLength(1);
  });

  it("contains no characters beyond those drawn", () => {
    const text = ogDrawnText("A", "B");
    for (const c of text) expect("AB・つくばについて").toContain(c);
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
    const res = await renderDetailOg({ name: "つくば祭り", city: "つくば市", label: "イベント" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(await staticPng());
  });

  it("serves the static image without fetching anything when the entity is missing", async () => {
    const fetchStub = vi.fn();
    vi.stubGlobal("fetch", fetchStub);
    const res = await renderDetailOg(null);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(await staticPng());
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it("asks for a font containing only the characters drawn", async () => {
    const fetchStub = vi.fn(async () => new Response("", { status: 500 }));
    vi.stubGlobal("fetch", fetchStub);
    await renderDetailOg({ name: "つくば祭り", city: "つくば市", label: "イベント" });
    const url = new URL(String((fetchStub.mock.calls[0] as unknown[])[0]));
    expect(url.searchParams.get("text")).toBe(ogDrawnText("つくば祭り", "つくば市・イベント"));
    expect(FONT_FAMILY).toBe("Noto Sans JP");
  });
});

describe("deployment", () => {
  it("ships public/og.png with the generated image routes, because Vercel serves public files from its CDN and leaves them out of server functions", async () => {
    const { default: config } = await import("../../../next.config");
    expect(config.outputFileTracingIncludes).toEqual({ "/**/{opengraph,twitter}-image{,/**}": ["./public/og.png"] });
  });
});
