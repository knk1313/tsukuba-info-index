import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { AMENITY_ICONS } from "@/components/Amenity";
import { amenityLabel, type PlaceAmenityKey } from "@/components/amenities";
import { SITE_NAME } from "./config";
import { ENDED, FREE, MORE_DAYS, type EventShareCard, type Leaf, type LeafDay, type PlaceShareCard, type ShareCard } from "./og-cards";
import { fitText, type FittedText } from "./og-text";

export const FONT_FAMILY = "Noto Sans JP";
export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";

const FONT_CSS_ORIGIN = "https://fonts.googleapis.com/css2";
const FONT_SOURCE = /src:\s*url\(([^)]+)\)\s*format\(['"]?(?:truetype|opentype)['"]?\)/;

export const OG_COLORS = {
  bg: "#ffffff",
  text: "#08131a",
  "text-muted": "#5a656b",
  accent: "#08131a",
  "accent-soft": "#eef1f3",
  "on-accent": "#ffffff",
  link: "#3657bf",
  danger: "#b22323",
  "danger-soft": "#fdf3f3",
  warning: "#916626",
  "warning-soft": "#fefbea",
  "success-soft": "#e6f6f2",
} as const;

const C = OG_COLORS;
const PADDING = 52;
const LEAF_WIDTH = 392;
const LEAF_GAP = 48;
const FULL_WIDTH = OG_SIZE.width - PADDING * 2;
const LINE_HEIGHT = 1.25;
const DAY_COLORS = { saturday: C.link, off: C.danger, weekday: C.text } as const;
const STATUS_FACES = {
  danger: { background: C["danger-soft"], color: C.danger },
  warning: { background: C["warning-soft"], color: C.warning },
} as const;

type AnyElement = ReactElement<{ children?: ReactNode }>;

export function ogDrawnText(node: ReactNode): string {
  const texts: string[] = [];
  const visit = (value: ReactNode): void => {
    Children.forEach(value, (child) => {
      if (typeof child === "string" || typeof child === "number") texts.push(String(child));
      if (!isValidElement(child)) return;
      const { type, props } = child as AnyElement;
      visit(typeof type === "function" ? (type as (p: unknown) => ReactNode)(props) : props.children);
    });
  };
  visit(node);
  return [...new Set(texts.join(""))].sort().join("");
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

async function staticOg(): Promise<ArrayBuffer> {
  const bytes = await readFile(join(process.cwd(), "public", "og.png"));
  return new Uint8Array(bytes).buffer;
}

function Lines({ text: { size, lines }, color }: { text: FittedText; color: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", fontSize: size, lineHeight: LINE_HEIGHT, color }}>
      {lines.map((line, i) => (
        <div key={i} style={{ display: "flex", whiteSpace: "nowrap" }}>
          {line}
        </div>
      ))}
    </div>
  );
}

const LEAF_ROOM = LEAF_WIDTH - 32;
const RANGE_GAP = 12;
const RANGE_SIZES = [104, 84];
const DIGIT_EM = 0.59;
const SLASH_EM = 0.4;

const dateEm = ({ date }: LeafDay) => (date.length - 1) * DIGIT_EM + SLASH_EM;
const weekdaySize = ({ weekday }: LeafDay) => (weekday.length > 1 ? 36 : 52);

function rangeSize(days: readonly LeafDay[]): number {
  const fits = (size: number) => days.every((day) => dateEm(day) * size + RANGE_GAP + day.weekday.length * weekdaySize(day) <= LEAF_ROOM);
  return RANGE_SIZES.find(fits) ?? RANGE_SIZES[RANGE_SIZES.length - 1];
}

function RangeDay({ day, size, ended }: { day: LeafDay; size: number; ended: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", color: ended ? C["text-muted"] : DAY_COLORS[day.tone] }}>
      <div style={{ display: "flex", fontSize: size, lineHeight: 1 }}>{day.date}</div>
      <div style={{ display: "flex", fontSize: weekdaySize(day), lineHeight: 1.2, marginLeft: RANGE_GAP }}>{day.weekday}</div>
    </div>
  );
}

const DATE_SIZES: Record<number, number> = { 3: 196, 4: 160 };

function LeafDates({ leaf }: { leaf: Extract<Leaf, { kind: "dates" }> }) {
  if (leaf.to) {
    const size = rangeSize([leaf.from, leaf.to]);
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <RangeDay day={leaf.from} size={size} ended={leaf.ended} />
        <div style={{ display: "flex", fontSize: 52, lineHeight: 1.2, color: C["text-muted"] }}>〜</div>
        <RangeDay day={leaf.to} size={size} ended={leaf.ended} />
      </div>
    );
  }
  const { date, weekday, tone } = leaf.from;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", color: leaf.ended ? C["text-muted"] : DAY_COLORS[tone] }}>
      <div style={{ display: "flex", fontSize: DATE_SIZES[date.length] ?? 132, lineHeight: 1 }}>{date}</div>
      <div style={{ display: "flex", fontSize: 76, lineHeight: 1, marginTop: 28 }}>{weekday}</div>
    </div>
  );
}

function LeafFace({ leaf }: { leaf: Leaf }) {
  const shape = { display: "flex", flexDirection: "column", width: LEAF_WIDTH, height: "100%", borderRadius: 28, overflow: "hidden" } as const;
  if (leaf.kind === "status") {
    return (
      <div style={{ ...shape, ...STATUS_FACES[leaf.tone], alignItems: "center", justifyContent: "center", fontSize: 144, lineHeight: LINE_HEIGHT }}>
        {leaf.lines.map((line) => (
          <div key={line} style={{ display: "flex" }}>
            {line}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div style={{ ...shape, background: C["accent-soft"] }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: 92,
          fontSize: leaf.ended && leaf.years.length > 5 ? 36 : 44,
          background: leaf.ended ? C["text-muted"] : C.accent,
          color: C["on-accent"],
        }}
      >
        {leaf.ended ? `${leaf.years} ${ENDED}` : leaf.years}
      </div>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, alignItems: "center", justifyContent: "center" }}>
        <LeafDates leaf={leaf} />
        {leaf.more && <div style={{ display: "flex", fontSize: 40, lineHeight: 1, marginTop: 32, color: C["text-muted"] }}>{MORE_DAYS}</div>}
      </div>
    </div>
  );
}

function fitPlace(venue: string | null, city: string | null, width: number): FittedText | null {
  const box = { width, height: 110, lineHeight: LINE_HEIGHT, maxLines: 2, sizes: [44] };
  if (!venue || !city) return venue || city ? fitText(venue ?? city ?? "", box) : null;
  const oneLine = { ...box, maxLines: 1 };
  if (fitText(`${venue}・${city}`, oneLine).cut && !fitText(venue, oneLine).cut) return { size: box.sizes[0], lines: [venue, city], cut: false };
  const chars = [...venue];
  let fitted = fitText(`${venue}・${city}`, box);
  while (fitted.cut && chars.length > 1) {
    chars.pop();
    fitted = fitText(`${chars.join("")}…・${city}`, box);
  }
  return fitted;
}

function SiteName() {
  return <div style={{ display: "flex", fontSize: 32, lineHeight: 1, color: C["text-muted"] }}>{SITE_NAME}</div>;
}

function EventOg({ card }: { card: EventShareCard }) {
  const width = card.leaf ? FULL_WIDTH - LEAF_WIDTH - LEAF_GAP : FULL_WIDTH;
  const facts = card.time !== null || card.free;
  const name = fitText(card.name, { width, height: facts ? 240 : 300, lineHeight: LINE_HEIGHT, maxLines: 3, sizes: [88, 80, 72, 64, 56, 48] });
  const place = fitPlace(card.venue, card.city, width);
  return (
    <div style={{ display: "flex", width: "100%", height: "100%" }}>
      {card.leaf && <LeafFace leaf={card.leaf} />}
      <div style={{ display: "flex", flexDirection: "column", width, marginLeft: card.leaf ? LEAF_GAP : 0 }}>
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
          <Lines text={name} color={C.text} />
          {facts && (
            <div style={{ display: "flex", alignItems: "center", marginTop: 24 }}>
              {card.time && <div style={{ display: "flex", fontSize: 56, lineHeight: 1.2, marginRight: 24 }}>{card.time}</div>}
              {card.free && (
                <div style={{ display: "flex", padding: "10px 24px", borderRadius: 14, fontSize: 44, lineHeight: 1.1, background: C["success-soft"] }}>
                  {FREE}
                </div>
              )}
            </div>
          )}
          {place && (
            <div style={{ display: "flex", marginTop: 16 }}>
              <Lines text={place} color={C.text} />
            </div>
          )}
        </div>
        <SiteName />
      </div>
    </div>
  );
}

function AmenityChip({ amenity }: { amenity: PlaceAmenityKey }) {
  const AmenityIcon = AMENITY_ICONS[amenity];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        padding: "12px 24px",
        margin: "0 16px 16px 0",
        borderRadius: 16,
        fontSize: 42,
        lineHeight: 1.1,
        background: amenity === "free" ? C["success-soft"] : C["accent-soft"],
      }}
    >
      <AmenityIcon size={46} />
      <div style={{ display: "flex", marginLeft: 12 }}>{amenityLabel(amenity, "yes")}</div>
    </div>
  );
}

function PlaceOg({ card }: { card: PlaceShareCard }) {
  const name = fitText(card.name, { width: FULL_WIDTH, height: card.amenities.length > 5 ? 200 : 250, lineHeight: LINE_HEIGHT, maxLines: 3, sizes: [112, 100, 88, 76, 64, 56] });
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%" }}>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
        <div style={{ display: "flex", fontSize: 48, lineHeight: 1.2, marginBottom: 12, color: C["text-muted"] }}>{card.caption}</div>
        <Lines text={name} color={C.text} />
        {card.amenities.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", marginTop: 28 }}>
            {card.amenities.map((amenity) => (
              <AmenityChip key={amenity} amenity={amenity} />
            ))}
          </div>
        )}
      </div>
      <SiteName />
    </div>
  );
}

export function detailOgElement(card: ShareCard): ReactElement {
  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        padding: PADDING,
        background: C.bg,
        color: C.text,
        fontFamily: FONT_FAMILY,
        fontWeight: 700,
      }}
    >
      {card.kind === "event" ? <EventOg card={card} /> : <PlaceOg card={card} />}
    </div>
  );
}

export interface DetailOg {
  png: ArrayBuffer;
  drawn: boolean;
}

export async function renderDetailOg(card: ShareCard | null): Promise<DetailOg> {
  if (!card) return { png: await staticOg(), drawn: false };
  const element = detailOgElement(card);
  const font = await loadFont(ogDrawnText(element));
  if (!font) return { png: await staticOg(), drawn: false };
  try {
    const image = new ImageResponse(element, { ...OG_SIZE, fonts: [{ name: FONT_FAMILY, data: font, style: "normal", weight: 700 }] });
    return { png: await image.arrayBuffer(), drawn: true };
  } catch (error) {
    console.error(error);
    return { png: await staticOg(), drawn: false };
  }
}
