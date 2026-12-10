import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FilterPanel, countSelected, hiddenFieldsFrom, type FilterGroup, type FilterPanelProps } from ".";
import css from "./FilterPanel.css?raw";
import source from "./FilterPanel.tsx?raw";
import { mediaBlock, minifyCss, sameRulesAt, styleTags } from "./mediaBlock.testing";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const groups: FilterGroup[] = [
  {
    type: "checkbox",
    name: "category",
    label: "カテゴリ",
    options: [
      { value: "nature", label: "自然・科学", count: 12 },
      { value: "music", label: "音楽" },
      { value: "food", label: "食" },
    ],
  },
  {
    type: "radio",
    name: "fee",
    label: "料金",
    options: [
      { value: "free", label: "無料" },
      { value: "paid", label: "有料" },
    ],
  },
  {
    type: "datePreset",
    name: "date",
    label: "日にち",
    options: [
      { value: "today", label: "今日" },
      { value: "weekend", label: "今週末" },
      { value: "month", label: "今月" },
    ],
  },
];

const props: FilterPanelProps = {
  groups,
  values: { category: ["nature", "food"], fee: "free", date: "weekend", sort: "new" },
  clearHref: "/events",
};

const inputs = (markup: string) => markup.match(/<input [^>]*>/g) ?? [];
const checked = (markup: string) => inputs(markup).filter((i) => i.includes('checked=""'));

describe("FilterPanel works without JavaScript", () => {
  it("is a GET form, so submitting it puts the conditions in the URL query", () => {
    const form = html(<FilterPanel {...props} />).match(/<form class="bu-filter__panel"[^>]*>/)![0];
    expect(form).toContain('method="get"');
    expect(form).toContain('aria-label="絞り込み"');
  });

  it("submits to the current URL unless an action is given", () => {
    expect(html(<FilterPanel {...props} />)).not.toContain("action=");
    expect(html(<FilterPanel {...props} action="/events" />)).toContain('action="/events"');
  });

  it("names every field after its group, so several checked boxes become repeated parameters such as category=a&category=b", () => {
    const markup = html(<FilterPanel {...props} />);
    expect(inputs(markup).filter((i) => i.includes('type="checkbox"')).every((i) => i.includes('name="category"'))).toBe(true);
    expect(inputs(markup).filter((i) => i.includes('type="radio"') && i.includes('name="fee"'))).toHaveLength(3);
    expect(inputs(markup).filter((i) => i.includes('type="radio"') && i.includes('name="date"'))).toHaveLength(4);
  });

  it("groups each set of fields in a fieldset whose legend names it", () => {
    expect(html(<FilterPanel {...props} />)).toContain('<fieldset class="bu-filter__group bu-filter__group--checkbox"><legend class="bu-filter__legend">カテゴリ</legend>');
  });

  it("starts with the selected values checked", () => {
    const on = checked(html(<FilterPanel {...props} />));
    expect(on.map((i) => i.match(/value="([^"]*)"/)![1])).toEqual(["nature", "food", "free", "weekend"]);
  });

  it("offers 指定なし with an empty value for single-choice groups, because a radio cannot be unchecked without JavaScript", () => {
    const markup = html(<FilterPanel {...props} values={{}} />);
    const anyOptions = checked(markup);
    expect(anyOptions).toHaveLength(2);
    for (const input of anyOptions) expect(input).toContain('value=""');
    expect(markup.match(/>指定なし</g)).toHaveLength(2);
  });

  it("ignores selected values that no option offers, instead of keeping an invisible condition", () => {
    const markup = html(<FilterPanel {...props} values={{ category: "unknown", fee: "vip" }} />);
    expect(checked(markup).every((i) => i.includes('value=""'))).toBe(true);
    expect(countSelected(groups, { category: "unknown", fee: "vip" })).toBe(0);
  });

  it("keeps other query parameters as hidden fields, but drops ones the form already has fields for", () => {
    const markup = html(<FilterPanel {...props} hiddenFields={[{ name: "q", value: "星" }, { name: "category", value: "music" }]} />);
    expect(markup).toContain('<input type="hidden" name="q" value="星"/>');
    expect(markup).not.toContain('<input type="hidden" name="category"');
  });

  it("has a submit button and a 条件をクリア link to the unfiltered URL", () => {
    const markup = html(<FilterPanel {...props} />);
    expect(markup).toMatch(/<button type="submit"[^>]*>.*この条件で探す/);
    expect(markup).toContain('<a class="bu-filter__clear" href="/events">条件をクリア</a>');
  });

  it("shows the fields inline in the server markup and hides the sheet button until the script has run", () => {
    const markup = html(<FilterPanel {...props} layout="sheet" />);
    expect(markup).not.toContain("is-enhanced");
    expect(markup).toContain("bu-filter__panel");
    expect(css).toMatch(/\.bu-filter \.bu-filter__open \{\s*display: none;/);
    expect(css).toMatch(/\.bu-filter--sheet\.is-enhanced \.bu-filter__open \{\s*display: inline-flex;/);
    expect(css).toMatch(/\.bu-filter--sheet\.is-enhanced \.bu-filter__panel \{\s*display: none;/);
  });

  it("switches to the sheet only on narrow screens in the auto layout, and never in the inline layout", () => {
    expect(css).toMatch(/@media \(max-width: 640px\) \{\s*\.bu-filter\.bu-filter--bp-640\.is-enhanced \.bu-filter__open \{\s*display: inline-flex;/);
    expect(css).not.toMatch(/bu-filter--inline\.is-enhanced/);
  });
});

describe("FilterPanel selection count", () => {
  it("counts each checked box and each chosen single value", () => {
    expect(countSelected(groups, props.values!)).toBe(4);
  });

  it("does not count an empty single value", () => {
    expect(countSelected(groups, { fee: "" })).toBe(0);
  });

  it("shows the count on the sheet button, with words for screen readers", () => {
    const markup = html(<FilterPanel {...props} layout="sheet" />);
    expect(markup).toMatch(/class="[^"]*bu-filter__open[^"]*"[^>]*aria-haspopup="dialog"/);
    expect(markup).toContain('<span class="bu-filter__badge"><span aria-hidden="true">4</span><span class="bu-filter__sr">（4件選択中）</span></span>');
  });

  it("leaves the count off when nothing is selected", () => {
    expect(html(<FilterPanel {...props} values={{}} />)).not.toContain("bu-filter__badge");
  });
});

describe("FilterPanel in a Next.js app", () => {
  it("is a client component, since it holds the sheet's open state", () => {
    expect(source.startsWith('"use client";\n')).toBe(true);
  });

  it("takes only plain data, so a server component can pass its props across the client boundary", () => {
    const plain = JSON.parse(JSON.stringify({ ...props, hiddenFields: [{ name: "q", value: "星" }] }));
    expect(html(<FilterPanel {...plain} />)).toBe(html(<FilterPanel {...props} hiddenFields={[{ name: "q", value: "星" }]} />));
  });
});

describe("hiddenFieldsFrom", () => {
  it("turns searchParams into hidden fields, repeating array values and skipping missing ones", () => {
    expect(hiddenFieldsFrom({ q: "星", tag: ["a", "b"], page: undefined })).toEqual([
      { name: "q", value: "星" },
      { name: "tag", value: "a" },
      { name: "tag", value: "b" },
    ]);
  });

  it("accepts URLSearchParams too", () => {
    expect(hiddenFieldsFrom(new URLSearchParams("q=星&tag=a&tag=b"))).toHaveLength(3);
  });

  it("leaves out the names it is told to, such as the fields the form sets itself", () => {
    expect(hiddenFieldsFrom({ q: "星", page: "3", sort: "new" }, ["page", "sort"])).toEqual([{ name: "q", value: "星" }]);
  });
});

describe("FilterPanel breakpoint", () => {
  it("folds into the button at 640px when no breakpoint is given, from the style sheet alone, with no inline style", () => {
    const markup = html(<FilterPanel {...props} />);
    expect(markup).toMatch(/^<div class="bu-filter bu-filter--auto bu-filter--bp-640">/);
    expect(markup).not.toContain("<style");
    expect(css.match(/@media/g)).toHaveLength(1);
    expect(minifyCss(mediaBlock(css, 640))).toContain(".bu-filter.bu-filter--bp-640.is-enhanced .bu-filter__panel{display:none}");
  });

  it("with 960 folds into the button by the same rules as at 640, under @media (max-width: 960px), written once however many panels share the width", () => {
    const markup = html(<FilterPanel {...props} breakpoint={960} />);
    expect(markup).toMatch(/^<style data-precedence="default" data-href="bu-filter-bp-960">[^<]*<\/style><div class="bu-filter bu-filter--auto bu-filter--bp-960">/);
    const [style] = styleTags(markup);
    expect(minifyCss(style)).toBe(sameRulesAt(css, 960));
    const twice = html(
      <>
        <FilterPanel {...props} breakpoint={960} />
        <FilterPanel {...props} breakpoint={960} />
      </>,
    );
    expect(styleTags(twice)).toHaveLength(1);
  });

  it("falls back to 640 for a width outside the offered list", () => {
    const markup = html(<FilterPanel {...props} breakpoint={700 as never} />);
    expect(markup).toContain("bu-filter--bp-640");
    expect(markup).not.toContain("<style");
  });

  it("ignores the breakpoint in the inline and sheet layouts, which never switch by width", () => {
    for (const layout of ["inline", "sheet"] as const) {
      const markup = html(<FilterPanel {...props} layout={layout} breakpoint={960} />);
      expect(markup, layout).not.toContain("bu-filter--bp-");
      expect(markup, layout).not.toContain("<style");
    }
  });
});
