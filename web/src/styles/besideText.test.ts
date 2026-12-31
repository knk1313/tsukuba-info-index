import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { DataTable } from "../components";
import alert from "../components/Alert.css?raw";
import profile from "../components/AuthorProfileCard.css?raw";
import table from "../components/DataTable.css?raw";
import dialog from "../components/Dialog.css?raw";
import dialogMarkup from "../components/Dialog.tsx?raw";
import button from "../components/Button.css?raw";
import filter from "../components/FilterPanel.css?raw";
import nav from "../components/NavMenu.css?raw";
import prose from "../components/Prose.css?raw";
import provenance from "../components/ProvenanceBadge.css?raw";
import source from "../components/SourceAttribution.css?raw";
import status from "../components/StatusBadge.css?raw";

function rule(css: string, selector: string): string {
  const start = css.search(new RegExp(`(^|}\\n) *${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{`));
  return start < 0 ? "" : css.slice(start + 1, css.indexOf("}", start + 1));
}

const VALUE_LINE = "min-height: calc(var(--text-sm) * var(--leading-normal));";

describe("text of two sizes on one line shares its vertical middle, not its baseline, which drops the smaller text by 0.38 of the difference", () => {
  it("sets the kind of an alert in the size of the title it opens, told apart by color alone, because the 12px kind sat 0.76px below the 14px title and the icon", () => {
    expect(rule(alert, ".bu-alert__kind")).toContain("margin-right: 8px;");
    expect(rule(alert, ".bu-alert__kind")).not.toContain("font-size");
    expect(rule(alert, ".bu-alert__title")).not.toContain("font-size");
  });

  it("lifts a status badge inside running text to the middle of the 16px page text, where layouts that center their items ignore the lift", () => {
    expect(rule(status, ".bu-status")).toContain("vertical-align: calc(var(--glyph-middle) * (var(--text-base) - 1em));");
  });

  it("lifts a status badge in a table to the middle of the 14px cells of its row, and keeps its 22px height from growing the 21px line, which pushed the badge down again", () => {
    const body = rule(table, ".bu-table td .bu-status");
    expect(body).toContain("vertical-align: calc(var(--glyph-middle) * (var(--text-sm) - 1em));");
    expect(body).toContain("margin-block: calc((var(--text-sm) * var(--leading-normal) - 22px) / 2);");
    expect(rule(status, ".bu-status")).toContain("height: 22px;");
    expect(rule(table, ".bu-table table")).toContain("font-size: var(--text-sm);\n  line-height: var(--leading-normal);");
  });

  it("lifts a provenance badge the same way in running text and in a table, where its 20px height fits the 21px line and needs no margin", () => {
    expect(rule(provenance, ".bu-prov")).toContain("vertical-align: calc(var(--glyph-middle) * (var(--text-base) - 1em));");
    expect(rule(provenance, ".bu-prov")).toContain("height: 20px;");
    const body = rule(table, ".bu-table td .bu-prov");
    expect(body).toContain("vertical-align: calc(var(--glyph-middle) * (var(--text-sm) - 1em));");
    expect(body).not.toContain("margin");
  });

  it("makes each inline menu link a box of its row, so the 14px link is centered on the button beside the menu instead of hanging on the baseline of the 16px page text", () => {
    expect(rule(nav, ".bu-navmenu__inline li")).toContain("display: flex;");
    expect(rule(nav, ".bu-navmenu__link")).toContain("font-size: var(--text-sm);");
  });

  it("centers the 12px label of a card row in a box as tall as the first line of its value, so a value of several lines keeps the label on its first line, in the fixed, the 640px and every other breakpoint alike", () => {
    const at960 = renderToStaticMarkup(createElement(DataTable<{ id: string }>, { caption: "表", columns: [], rows: [], rowKey: (r) => r.id, empty: "", breakpoint: 960 }));
    for (const css of [
      rule(table, ".bu-table--cards td::before"),
      rule(table, ".bu-table.bu-table--bp-640 td::before"),
      (/td::before\{([^}]*)\}/.exec(at960)?.[1] ?? "").replaceAll(":", ": ").concat(";"),
    ]) {
      expect(css).toContain("display: flex;");
      expect(css).toContain("align-items: center;");
      expect(css).toContain(VALUE_LINE);
    }
    expect(at960).not.toContain("align-items:baseline");
  });

  it("centers the number of chosen filters on the title of the panel, both of which are one line", () => {
    expect(rule(filter, ".bu-filter__head")).toContain("align-items: center;");
  });

  it("centers the date and license of a source on its name; a name too long for the row takes the row alone, so a small text never faces a name of two lines", () => {
    const body = rule(source, ".bu-source__item");
    expect(body).toContain("flex-wrap: wrap;");
    expect(body).toContain("align-items: center;");
  });

  it("lines up profile links with and without an icon by making each link a box of its row, since inside a line of text a link that opens with an icon hangs from the icon's bottom edge", () => {
    expect(rule(profile, ".bu-profile__links li")).toContain("display: flex;");
  });

  it("centers the first line of a dialog title on the 32px close button beside it, from the size and line height of the title, leaving a second line and the description below", () => {
    expect(rule(dialog, ".bu-dialog__title")).toContain("margin: calc((32px - 1em * var(--leading-normal)) / 2) 0 0;");
    expect(rule(dialog, ".bu-dialog__header")).toContain("align-items: flex-start;");
    expect(dialogMarkup).toMatch(/<IconButton label="閉じる" .*size="sm"/);
    expect(rule(button, ".bu-iconbtn--sm")).toContain("height: 32px;");
  });

  it("leaves inline code in an article on the baseline of its sentence, where words of one sentence belong", () => {
    const body = rule(prose, ".bu-prose code");
    expect(body).toContain("font-size");
    expect(body).not.toContain("vertical-align");
  });
});
