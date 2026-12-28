import { gzipSync } from "node:zlib";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SEASON_LOOKS } from "@/lib/seasons/looks";
import { SEASON_THEMES } from "@/lib/seasons/themes";
import page from "../(site)/page.tsx?raw";
import { SEASON_ART } from "./season-scenes";
import css from "./SeasonLook.css?raw";
import { SeasonBand, SeasonHeroContent } from "./SeasonLook";
import source from "./SeasonLook.tsx?raw";
import { MARKED_THEMES, SeasonMark } from "./SeasonMark";
import { SCENE, SeasonScene } from "./SeasonScene";

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
const paints = (markup: string) => [...markup.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]).filter((value) => value !== "none");
const looks = SEASON_LOOKS.map((look) => [look.slug, look] as const);
const scene = (look: (typeof SEASON_LOOKS)[number]) => renderToStaticMarkup(<SeasonScene look={look} />);
const rule = (selector: string) => css.match(new RegExp(`(?:^|\\})\\s*${selector.replace(/[.-]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";

describe("season scene", () => {
  it.each(looks)("keeps the %s title at 4.5:1 or more against every color that can lie behind it: the sky, what falls from it and the mountain", (_, look) => {
    const behind = [look.sky, look.mountain, look.ridge, ...paints(renderToStaticMarkup(<>{"sky" in SEASON_ART[look.slug] ? SEASON_ART[look.slug].sky : null}</>))];
    for (const color of behind) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrast(look.ink, color), color).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(looks)("cuts everything else in %s off at the lower half or at the right end, so colors that would hide the title never reach it", (_, look) => {
    const { front, behind, wide } = SEASON_ART[look.slug];
    const markup = scene(look);
    const low = `<svg x="0" y="${SCENE.frontTop}" width="${SCENE.width}" height="${SCENE.height - SCENE.frontTop}"`;
    expect(markup).toContain(low);
    expect(markup.split(low)).toHaveLength(behind ? 3 : 2);
    expect(renderToStaticMarkup(<>{front}</>)).not.toBe("");
    expect(markup.includes(`<svg class="app__look-wide" x="${SCENE.wideLeft}"`)).toBe(Boolean(wide));
    expect(markup).not.toContain("overflow");
  });

  it("leaves as much room under the title as the lower half takes, on a phone, on a wide screen and in between", () => {
    const [, least, share, most] = rule(".app__look--title").match(/clamp\((\d+)px, ([\d.]+)vw, (\d+)px\);/)!.map(Number);
    const phoneHeight = Number(rule(".app__look-scene").match(/\n  height: (\d+)px/)![1]);
    const wideHeight = Number(css.match(/\.app__look--title \.app__look-scene \{\s*height: (\d+)px/)![1]);
    for (let screen = 320; screen <= 1920; screen += 10) {
      const width = Math.min(1080, screen) - (screen <= 640 ? 32 : 48);
      const scale = Math.max(width / SCENE.width, (screen >= 960 ? wideHeight : phoneHeight) / SCENE.height);
      const room = Math.min(most, Math.max(least, (screen * share) / 100));
      expect(room, `${screen}px`).toBeGreaterThanOrEqual((SCENE.height - SCENE.frontTop) * scale);
    }
  });

  it("keeps the title on two lines on phones 320px to 390px wide, as wide as つくば周辺のイベント・ in letters of 28px, or 7.2% of the screen below 360px", () => {
    const [, least, share, less, most] = rule(".app__look--title").match(/clamp\((\d+)px, calc\((\d+)vw - (\d+)px\), (\d+)px\)/)!.map(Number);
    expect(css).toMatch(/@media \(max-width: 359px\) \{\s*\.app__look--title \.app__page-title \{\s*font-size: clamp\(var\(--text-xl\), 7\.2vw, var\(--text-2xl\)\);/);
    for (let screen = 320; screen <= 390; screen += 1) {
      const side = Math.min(most, Math.max(least, (screen * share) / 100 - less));
      expect(screen - 32 - 2 * side, `${screen}px`).toBeGreaterThanOrEqual((screen < 360 ? screen * 0.072 : 28) * 11);
    }
  });

  it("shows what stands at the right end only on screens where the title ends before it", () => {
    expect(rule(".app__look-wide")).toContain("display: none");
    expect(css).toMatch(/@media \(min-width: 60em\) \{[\s\S]*\.app__look--title \.app__look-wide \{\s*display: block;/);
  });

  it("wraps the title before the art at the right end even when the reader enlarges the text", () => {
    const right = Number(css.match(/@media \(min-width: 60em\) \{\s*\.app__look--title \{[^}]*padding-right: ([\d.]+)%/)?.[1]);
    expect(right / 100).toBeGreaterThanOrEqual(1 - SCENE.wideLeft / SCENE.width);
  });

  it.each(looks)("draws %s as decoration within 3KB, with no words, ids, emoji, gradients or motion", (_, look) => {
    const markup = scene(look);
    expect(markup).toMatch(/^<svg class="app__look-scene"[^>]* aria-hidden="true" focusable="false"/);
    expect(gzipSync(markup).length).toBeLessThan(3000);
    expect(markup).not.toMatch(/<(text|title|desc|animate|linearGradient|radialGradient|filter|image|use)|\sid="|NaN|undefined/);
  });

  it("gives every carp streamer a smiling arc for an eye and a pink cheek to the right of it, toward the scales and still on the white face, never a filled black disc, which looks scary", () => {
    const koinobori = scene(SEASON_LOOKS.find(({ slug }) => slug === "koinobori")!);
    const carps = koinobori.match(/fill="#fffaf0"/g)!.length;
    expect(koinobori.match(/<path d="M4-1\.5q5-7 10 0" fill="none"/g)).toHaveLength(carps);
    expect(koinobori.match(/fill="#f2b5a7"/g)).toHaveLength(carps);
    const cheeks = [...koinobori.matchAll(/<path d="M([\d.]+) ([\d.]+)[^"]*" fill="#f2b5a7"/g)].map((m) => Number(m[1]));
    expect(cheeks.every((left) => left > 9)).toBe(true);
    expect(koinobori).not.toContain('fill="#33302f"');
    const mark = renderToStaticMarkup(<SeasonMark slug="koinobori" />);
    expect(mark).toContain('<path d="M3.9 7q1-1.7 2 0M3.9 16.2q.9-1.5 1.8 0" fill="none"');
    expect(mark).toContain('<path d="M5.8 8.7h0M5.6 17.4h0" stroke="#f2b5a7"');
  });

  it("shares one mountain in every season, with the higher peak on the right as it looks from Tsukuba city", () => {
    const outlines = new Set(looks.map(([, look]) => scene(look).match(/<path d="(M318 226[^"]+)"/)?.[1]));
    expect(outlines.size).toBe(1);
    const points = [...[...outlines][0]!.matchAll(/(\d+) (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const peaks = points.filter(([, y], i) => i > 0 && i < points.length - 1 && y < points[i - 1][1] && y < points[i + 1][1]).slice(0, 2);
    expect(peaks).toEqual([[560, 126], [622, 124]]);
  });
});

describe("season hero on the home page", () => {
  it("wraps the page's own h1 and changes nothing in its words", () => {
    const markup = renderToStaticMarkup(
      <SeasonHeroContent now={new Date("2026-12-28T12:00:00+09:00")}>
        <h1>見出し</h1>
      </SeasonHeroContent>,
    );
    expect(markup).toContain('style="background-color:#f8e0c9;color:#08131a"><h1>見出し</h1><svg');
    expect(page).toContain("<SeasonHero>");
  });

  it("picks the look from the server clock in a cache that is made again every 30 minutes and dropped after an hour, so a new season shows within an hour of midnight without a request to the database", () => {
    const body = source.slice(source.indexOf("export async function SeasonHero"));
    expect(body.indexOf('"use cache";')).toBeLessThan(body.indexOf("new Date()"));
    expect(source).toContain("{ stale: 300, revalidate: 1800, expire: 3600 }");
    expect(source).not.toMatch(/repository|use client/);
  });

  it("fixes the height of the picture in CSS, so nothing moves while the page loads", () => {
    expect(rule(".app__look-scene")).toMatch(/position: absolute;[\s\S]*height: \d+px;/);
    expect(rule(".app__look--band")).toMatch(/height: \d+px;/);
  });

  it("prints the title in the normal text color with no picture, since browsers leave out backgrounds and white letters would vanish", () => {
    const print = css.slice(css.indexOf("@media print"));
    expect(print).toContain("color: var(--color-text) !important;");
    expect(print).toMatch(/\.app__look-scene \{\s*display: none;/);
  });

  it("hides the picture when the reader has forced their own colors, since those change the letters but not the drawing", () => {
    expect(css).toMatch(/@media \(forced-colors: active\) \{[\s\S]*\.app__look--band,\s*\.app__look-scene \{\s*display: none;/);
  });
});

describe("season band on the seasons page", () => {
  it("shows the same scene as the home page on the same day, with nothing to read or press", () => {
    const now = new Date("2027-04-01T12:00:00+09:00");
    const markup = renderToStaticMarkup(<SeasonBand now={now} />);
    expect(markup).toContain(scene(SEASON_LOOKS.find(({ slug }) => slug === "sakura")!));
    expect(markup.replace(/<[^>]*>/g, "")).toBe("");
    expect(markup).not.toContain("<a ");
  });
});

describe("season marks", () => {
  it("has a mark for every theme and for the flowers, and none left over", () => {
    expect([...MARKED_THEMES].sort()).toEqual([...SEASON_THEMES.map(({ slug }) => slug), "flowers"].sort());
  });

  it("is hidden from screen readers, since the heading beside it already says the name", () => {
    for (const slug of MARKED_THEMES) expect(renderToStaticMarkup(<SeasonMark slug={slug} />)).toContain('aria-hidden="true"');
  });

  it("leaves the heading alone for a theme that has no mark yet", () => {
    expect(renderToStaticMarkup(<SeasonMark slug="unknown" />)).toBe("");
  });
});
