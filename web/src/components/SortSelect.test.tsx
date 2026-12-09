import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SortSelect, type SortSelectProps } from ".";
import source from "./SortSelect.tsx?raw";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);

const props: SortSelectProps = {
  options: [
    { value: "date", label: "開催日が近い順" },
    { value: "new", label: "新着順" },
    { value: "popular", label: "人気順" },
  ],
  value: "new",
};

describe("SortSelect", () => {
  it("is a GET form, so choosing and submitting puts the order in the URL query without JavaScript", () => {
    const form = html(<SortSelect {...props} />).match(/<form [^>]*>/)![0];
    expect(form).toContain('class="bu-sort"');
    expect(form).toContain('method="get"');
    expect(form).not.toContain("action=");
    expect(html(<SortSelect {...props} action="/events" />)).toContain('action="/events"');
  });

  it("names the select sort by default, and lets the caller rename it", () => {
    expect(html(<SortSelect {...props} />)).toContain('<select name="sort"');
    expect(html(<SortSelect {...props} name="order" />)).toContain('<select name="order"');
  });

  it("wraps the select in its label, so it needs no id and works in a server component", () => {
    expect(html(<SortSelect {...props} />)).toMatch(/<label class="bu-sort__field"><span class="bu-sort__label">並び替え<\/span><span class="bu-sort__control"><select /);
  });

  it("starts with the chosen value selected", () => {
    expect(html(<SortSelect {...props} />)).toContain('<option value="new" selected="">新着順</option>');
  });

  it("falls back to the first option, as the browser does, when the value is missing or not offered", () => {
    for (const value of [undefined, null, "unknown"]) {
      expect(html(<SortSelect {...props} value={value} />), String(value)).toContain('<option value="date" selected="">');
    }
  });

  it("keeps other query parameters as hidden fields, but drops the one the select sets itself", () => {
    const markup = html(
      <SortSelect
        {...props}
        hiddenFields={[
          { name: "category", value: "nature" },
          { name: "category", value: "food" },
          { name: "sort", value: "popular" },
        ]}
      />,
    );
    expect(markup.match(/<input type="hidden" name="category"/g)).toHaveLength(2);
    expect(markup).not.toContain('<input type="hidden" name="sort"');
  });

  it("always shows a submit button instead of submitting on change, because moving through the options with the keyboard must not leave the page", () => {
    expect(html(<SortSelect {...props} />)).toMatch(/<button type="submit"[^>]*>.*並び替える/);
    expect(source).not.toMatch(/onChange|requestSubmit/);
  });

  it("is a server component, since it holds no state", () => {
    expect(source).not.toContain('"use client"');
  });
});
