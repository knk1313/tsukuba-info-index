import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SITE_NAME, absoluteUrl } from "./config";

export const FONT_FAMILY = "Noto Sans JP";
export const NAME_MAX_LENGTH = 40;
export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";

const FONT_CSS_ORIGIN = "https://fonts.googleapis.com/css2";
const FONT_SOURCE = /src:\s*url\(([^)]+)\)\s*format\(['"]?(?:truetype|opentype)['"]?\)/;

export interface DetailOgInput {
  name: string;
  city: string | null;
  label: string;
}

export function truncateName(name: string): string {
  const chars = [...name.replace(/\s+/g, " ").trim()];
  if (chars.length <= NAME_MAX_LENGTH) return chars.join("");
  return `${chars.slice(0, NAME_MAX_LENGTH - 1).join("")}…`;
}

export function ogCaption(city: string | null, label: string): string {
  return city ? `${city}・${label}` : label;
}

export function ogDrawnText(name: string, caption: string): string {
  return [...new Set([...name, ...caption, ...SITE_NAME])].join("");
}

export function fontCssUrl(text: string): string {
  const query = new URLSearchParams({ family: `${FONT_FAMILY}:wght@700`, text });
  return `${FONT_CSS_ORIGIN}?${query.toString()}`;
}

export function extractFontUrl(css: string): string | null {
  return FONT_SOURCE.exec(css)?.[1] ?? null;
}

export const FONT_TIMEOUT_MS = 3000;

export async function loadFont(
  text: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = FONT_TIMEOUT_MS,
): Promise<ArrayBuffer | null> {
  const init = (): RequestInit => ({ cache: "force-cache", signal: AbortSignal.timeout(timeoutMs) });
  try {
    const cssRes = await fetchImpl(fontCssUrl(text), init());
    if (!cssRes.ok) return null;
    const fontUrl = extractFontUrl(await cssRes.text());
    if (!fontUrl) return null;
    const fontRes = await fetchImpl(fontUrl, init());
    if (!fontRes.ok) return null;
    const data = await fontRes.arrayBuffer();
    return data.byteLength > 0 ? data : null;
  } catch {
    return null;
  }
}

async function staticOgResponse(): Promise<Response> {
  try {
    const bytes = await readFile(join(process.cwd(), "public", "og.png"));
    return new Response(new Uint8Array(bytes), { headers: { "content-type": OG_CONTENT_TYPE } });
  } catch {
    return Response.redirect(absoluteUrl("/og.png"), 307);
  }
}

export async function renderDetailOg(input: DetailOgInput | null): Promise<Response> {
  if (!input) return staticOgResponse();
  const name = truncateName(input.name);
  const caption = ogCaption(input.city, input.label);
  const font = await loadFont(ogDrawnText(name, caption));
  if (!font) return staticOgResponse();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#ffffff",
          color: "#111111",
          padding: "64px 80px",
          fontFamily: FONT_FAMILY,
          fontWeight: 700,
        }}
      >
        <div style={{ display: "flex", fontSize: 36, color: "#555555" }}>{SITE_NAME}</div>
        <div style={{ display: "flex", fontSize: 72, lineHeight: 1.3, wordBreak: "break-all" }}>{name}</div>
        <div style={{ display: "flex", fontSize: 40, color: "#333333" }}>{caption}</div>
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: FONT_FAMILY, data: font, style: "normal", weight: 700 }] },
  );
}
