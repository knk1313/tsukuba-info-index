import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FORM_FIELD_TYPES, FormField } from ".";
import { toDateInputValue } from "./format";
import source from "./FormField.tsx?raw";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const control = (markup: string) => markup.match(/<(input|textarea|select)[^>]*>/)![0];

describe("FormField", () => {
  it("offers one-line text, multi-line text, a choice, a date and a URL", () => {
    expect(FORM_FIELD_TYPES).toEqual(["text", "textarea", "select", "date", "url"]);
  });

  it("renders a native control named after the field, so a POST form sends it without JavaScript", () => {
    const cases: Array<[React.ReactElement, RegExp]> = [
      [<FormField type="text" name="title" label="名称" />, /^<input type="text"/],
      [<FormField type="textarea" name="summary" label="概要" />, /^<textarea /],
      [<FormField type="select" name="city" label="市町村" options={[{ value: "a", label: "A" }]} />, /^<select /],
      [<FormField type="date" name="date" label="開催日" />, /^<input type="date"/],
      [<FormField type="url" name="url" label="公式サイト" />, /^<input type="url"/],
    ];
    for (const [node, tag] of cases) {
      const el = control(html(node));
      const name = (node.props as { name: string }).name;
      expect(el, name).toMatch(tag);
      expect(el, name).toContain(`id="field-${name}"`);
      expect(el, name).toContain(`name="${name}"`);
    }
    expect(control(html(<FormField type="url" name="url" label="公式サイト" />))).toContain('inputMode="url"');
  });

  it("ties the label to the control by an id built from the name, so it is the same on the server and in the browser", () => {
    const markup = html(<FormField type="text" name="title" label="名称" />);
    expect(markup).toContain('<label class="bu-field__label" for="field-title">');
    expect(html(<FormField type="text" name="title" id="custom" label="名称" />)).toContain('for="custom"');
  });

  it("fills in the initial value", () => {
    expect(html(<FormField type="text" name="title" label="名称" defaultValue="星空観察会" />)).toContain('value="星空観察会"');
    expect(html(<FormField type="textarea" name="summary" label="概要" defaultValue="本文" />)).toContain(">本文</textarea>");
    expect(
      html(<FormField type="select" name="city" label="市町村" defaultValue="b" options={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />),
    ).toContain('<option value="b" selected="">B</option>');
  });

  it("leaves a null value empty instead of guessing one", () => {
    expect(control(html(<FormField type="text" name="title" label="名称" defaultValue={null} />))).toContain('value=""');
  });

  it("puts an empty first choice in a select, so a missing value is not mistaken for the first option", () => {
    const markup = html(<FormField type="select" name="city" label="市町村" options={[{ value: "a", label: "A" }]} />);
    expect(markup).toContain('<option value="" selected="">選んでください</option>');
  });

  it("shows a date in Japan time, and leaves an unreadable date empty", () => {
    expect(toDateInputValue("2026-12-12")).toBe("2026-12-12");
    expect(toDateInputValue("2026-12-11T15:30:00Z")).toBe("2026-12-12");
    expect(toDateInputValue("来週")).toBe("");
    expect(html(<FormField type="date" name="date" label="開催日" defaultValue="2026-12-11T15:30:00Z" />)).toContain('value="2026-12-12"');
  });

  it("marks a required field in words and with the required attribute", () => {
    const markup = html(<FormField type="text" name="title" label="名称" required />);
    expect(markup).toContain('<span class="bu-field__required">必須</span>');
    expect(control(markup)).toContain('required=""');
  });

  it("links the description and the error to the control, and flags the control as invalid", () => {
    const markup = html(<FormField type="text" name="title" label="名称" description="正式な名称" error="名称を入力してください" />);
    expect(control(markup)).toContain('aria-describedby="field-title-error field-title-description"');
    expect(control(markup)).toContain('aria-invalid="true"');
    expect(markup).toContain('<p id="field-title-description" class="bu-field__description">正式な名称</p>');
    expect(markup).toMatch(/<p id="field-title-error" class="bu-field__error">.*名称を入力してください<\/p>/);
  });

  it("does not set aria-invalid or aria-describedby when there is nothing to describe", () => {
    const markup = control(html(<FormField type="text" name="title" label="名称" />));
    expect(markup).not.toContain("aria-invalid");
    expect(markup).not.toContain("aria-describedby");
  });

  it("shows where the current value came from next to the label", () => {
    expect(html(<FormField type="text" name="title" label="名称" source="ai" />)).toMatch(
      /<label[^>]*>名称<\/label>.*<span class="bu-prov bu-prov--ai"><span class="bu-prov__sr">値の出どころ：<\/span>AI<\/span>/,
    );
  });

  it("is a server component, since it holds no state", () => {
    expect(source).not.toContain('"use client"');
  });
});
