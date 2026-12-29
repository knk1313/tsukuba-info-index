import nextTargets from "next/dist/shared/lib/modern-browserslist-target";
import { describe, expect, it } from "vitest";
import pkg from "../../package.json";
import layout from "../app/layout.tsx?raw";
import tokens from "./tokens.css?raw";

const all = import.meta.glob<string>("../**/*.css", { query: "?raw", import: "default", eager: true });
const sheets = Object.entries(all).filter(([file]) => !file.endsWith("/tokens.css") && !file.endsWith("/noto-sans-jp.css"));

function declarations(css: string, property: string): { selector: string; value: string }[] {
  const found: { selector: string; value: string }[] = [];
  for (const chunk of css.replace(/\/\*[\s\S]*?\*\//g, "").split("}")) {
    const open = chunk.lastIndexOf("{");
    if (open < 0) continue;
    const selector = chunk.slice(0, open).trim();
    for (const line of chunk.slice(open + 1).split(";")) {
      const [name, ...rest] = line.split(":");
      if (name.trim() === property) found.push({ selector, value: rest.join(":").trim() });
    }
  }
  return found;
}

function rootValue(name: string): string {
  const match = tokens.match(new RegExp(`${name}:\\s*([^;]+);`));
  return match ? match[1].trim() : "";
}

function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
}

const sheet = (name: string) => all[`../components/${name}.css`] ?? "";

describe("typography follows the rules of note.com", () => {
  it("sets every text, Latin included, in Noto Sans JP, served with the page so every device and browser shows the same face", () => {
    expect(rootValue("--font-sans")).toBe('"Noto Sans JP", sans-serif');
  });

  it("loads Noto Sans JP from the @fontsource package in the two weights the type scale uses, 400 and 700, imported from the root layout just before tokens.css, through the stylesheet that points at the font files with rewritten metrics", () => {
    expect(layout).toContain('import "@/styles/noto-sans-jp.css";\nimport "@/styles/tokens.css";\n');
    expect(tokens).not.toContain("@import");
    expect(pkg.dependencies["@fontsource/noto-sans-jp"]).toBeDefined();
  });

  it("names no typeface other than Noto Sans JP and the monospace stack for code, dropping Yu Gothic, Hiragino and Meiryo", () => {
    expect(tokens).not.toContain("@font-face");
    expect(tokens).not.toMatch(/Yu ?Gothic|Hiragino|Meiryo|Helvetica|Arial/);
    expect(rootValue("--font-mono")).toBe('ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace');
  });

  it("drops the Mincho stack, where note.com offers Mincho as a per-article option this template does not have", () => {
    expect(tokens).not.toContain("--font-serif");
  });

  it("has one monospace stack, used by inline code and code blocks alike", () => {
    expect(rootValue("--font-mono")).toBe('ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace');
  });

  it("keeps every text at the size it asks for on a phone, where Safari on iOS otherwise enlarges only the wide blocks of text (on a 669px wide iPhone screen a 14px value came out near 19px beside its 14px label), for every page through the root element", () => {
    const body = rule(tokens, "html");
    expect(body).toContain("-webkit-text-size-adjust: 100%;");
    expect(body).toContain(" text-size-adjust: 100%;");
  });

  it("builds for Safari on iOS beside the browsers Next.js targets by default, since iOS reads only the -webkit- form of text-size-adjust and the build drops that form when no iOS version is listed; an update of Next.js that moves its default fails here until the list follows", () => {
    expect(pkg.browserslist).toEqual([...nextTargets, "ios_saf 16.4"]);
  });

  it("leaves enlarging the page to the reader: 100% and never none, which older browsers also apply to zoom, and no viewport setting that limits pinch zoom", () => {
    for (const css of Object.values(all)) expect(css).not.toMatch(/text-size-adjust:\s*none/);
    expect(layout).not.toMatch(/userScalable|maximumScale|user-scalable|maximum-scale/);
  });

  it("offers the size scale of note.com in rem, so text grows with the reader's browser setting", () => {
    expect({
      xs: rootValue("--text-xs"),
      sm: rootValue("--text-sm"),
      base: rootValue("--text-base"),
      lg: rootValue("--text-lg"),
      xl: rootValue("--text-xl"),
      "2xl": rootValue("--text-2xl"),
      title: rootValue("--text-title"),
    }).toEqual({
      xs: "0.75rem",
      sm: "0.875rem",
      base: "1rem",
      lg: "1.125rem",
      xl: "1.25rem",
      "2xl": "1.75rem",
      title: "2rem",
    });
  });

  it("offers two weights, normal and bold, and drops the medium and semibold steps note.com does not use", () => {
    expect(rootValue("--font-weight-normal")).toBe("400");
    expect(rootValue("--font-weight-bold")).toBe("700");
  });

  it("offers four line heights: none for one-line controls, normal for UI, relaxed for leads and long prose, loose for 16px prose", () => {
    expect(rootValue("--leading-none")).toBe("1");
    expect(rootValue("--leading-normal")).toBe("1.5");
    expect(rootValue("--leading-relaxed")).toBe("1.8");
    expect(rootValue("--leading-loose")).toBe("2");
  });

  it("gives the page body the sans face, the base size and the normal line height, as note.com does", () => {
    const body = rule(tokens, "body");
    expect(body).toContain("font-family: var(--font-sans)");
    expect(body).toContain("font-size: var(--text-base)");
    expect(body).toContain("line-height: var(--leading-normal)");
  });
});

describe("every style sheet takes its type from the tokens", () => {
  it("reads every style sheet outside the tokens", () => {
    expect(sheets.length).toBeGreaterThan(30);
  });

  it("sets the sans face once on body and lets every component inherit it, dialogs and menus in body included, so a sheet names a face only for code", () => {
    for (const [file, css] of sheets) {
      for (const { selector, value } of declarations(css, "font-family")) {
        expect(value, `${file} ${selector}`).toBe("var(--font-mono)");
      }
    }
  });

  it("sizes text only with the --text tokens, allowing vw only between two tokens in a clamp, and never in px, em or rem", () => {
    for (const [file, css] of sheets) {
      for (const { selector, value } of declarations(css, "font-size")) {
        const rest = value.replace(/var\(--text-(xs|sm|base|lg|xl|2xl|title)\)/g, "T");
        expect(rest, `${file} ${selector}: ${value}`).toMatch(/^(T|inherit|clamp\(T, \d+(\.\d+)?vw, T\))$/);
      }
    }
  });

  it("reserves room for clamped lines from the line height tokens, so a card with one line of text stays as tall as one with two, adding only the 8px of padding a clipping title box keeps for the focus ring", () => {
    for (const [file, css] of sheets) {
      for (const { selector, value } of declarations(css, "min-height")) {
        if (!/^calc\(.*em\b/.test(value)) continue;
        expect(value, `${file} ${selector}`).toMatch(/^calc\(1em \* var\(--leading-(none|normal|relaxed|loose)\) \* (\d+|var\(--[\w-]+\))( \+ 8px)?\)$/);
      }
    }
  });

  it("reserves the excerpt of an article card with the same line height token it is set in", () => {
    const card = all["../components/ArticleCard.css"] ?? "";
    const excerpt = rule(card, ".bu-card__excerpt");
    const leading = /line-height: (var\(--leading-\w+\))/.exec(excerpt)?.[1];
    expect(leading).toBeDefined();
    expect(excerpt).toContain(`min-height: calc(1em * ${leading} * 2)`);
  });

  it("weighs text only with the two weight tokens", () => {
    for (const [file, css] of sheets) {
      for (const { selector, value } of declarations(css, "font-weight")) {
        expect(value, `${file} ${selector}`).toMatch(/^var\(--font-weight-(normal|bold)\)$/);
      }
    }
  });

  it("spaces lines only with the four line height tokens", () => {
    for (const [file, css] of sheets) {
      for (const { selector, value } of declarations(css, "line-height")) {
        expect(value, `${file} ${selector}`).toMatch(/^var\(--leading-(none|normal|relaxed|loose)\)$/);
      }
    }
  });
});

describe("the article body reads like a note.com article", () => {
  const prose = () => sheet("Prose");

  it("sets 16px prose on a 32px line and 18px prose on a line of about 32px, the rhythm of note.com on phones and desktops", () => {
    expect(rule(prose(), ".bu-prose--md")).toContain("font-size: var(--text-base)");
    expect(rule(prose(), ".bu-prose--md")).toContain("line-height: var(--leading-loose)");
    expect(rule(prose(), ".bu-prose--lg")).toContain("font-size: var(--text-lg)");
    expect(rule(prose(), ".bu-prose--lg")).toContain("line-height: var(--leading-relaxed)");
  });

  it("sizes headings from the scale per size, h2 at 20px and h3 at 18px in 16px prose, h2 at 28px and h3 at 20px in 18px prose", () => {
    expect(rule(prose(), ".bu-prose--md h2")).toContain("font-size: var(--text-xl)");
    expect(rule(prose(), ".bu-prose--md h3")).toContain("font-size: var(--text-lg)");
    expect(rule(prose(), ".bu-prose--lg h2")).toContain("font-size: var(--text-2xl)");
    expect(rule(prose(), ".bu-prose--lg h3")).toContain("font-size: var(--text-xl)");
  });

  it("tightens Japanese punctuation with palt and opens headings by 0.04em, on the article title, page titles and prose headings", () => {
    const headings = [
      rule(sheet("ArticleHeader"), ".bu-article-header__title"),
      rule(sheet("EntityHeader"), ".bu-entity__title"),
      rule(prose(), ".bu-prose h2,\n.bu-prose h3"),
    ];
    for (const heading of headings) {
      expect(heading).toContain('font-feature-settings: "palt" 1');
      expect(heading).toContain("letter-spacing: 0.04em");
    }
  });

  it("balances the lines of the article title and prose headings, so a long heading never leaves a few characters alone on its last line", () => {
    expect(rule(sheet("ArticleHeader"), ".bu-article-header__title")).toContain("text-wrap: balance");
    expect(rule(prose(), ".bu-prose h2,\n.bu-prose h3")).toContain("text-wrap: balance");
  });

  it("wraps body paragraphs with pretty, so a paragraph never ends on a line of a single character, leaving lists, quotes and tables to the browser default", () => {
    expect(rule(prose(), ".bu-prose p")).toContain("text-wrap: pretty");
  });

  it("lets code inside a prose heading take the heading's size, so it does not shrink to body size next to 20px or 28px heading text", () => {
    expect(rule(prose(), ".bu-prose h2 code,\n.bu-prose h3 code")).toContain("font-size: inherit");
  });

  it("marks bold text in the body by weight alone, dropping the colored highlighter band note.com does not draw", () => {
    const strong = rule(prose(), ".bu-prose strong");
    expect(strong).toContain("font-weight: var(--font-weight-bold)");
    expect(strong).not.toContain("background");
  });

  it("scales the article title from 20px on a phone to 32px on a desktop, the two sizes note.com uses", () => {
    expect(rule(sheet("ArticleHeader"), ".bu-article-header__title")).toContain(
      "font-size: clamp(var(--text-xl), 5vw, var(--text-title))",
    );
  });
});
