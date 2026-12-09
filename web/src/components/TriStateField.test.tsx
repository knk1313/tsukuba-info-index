import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AMENITY_AVAILABILITIES, TriStateField } from ".";
import css from "./TriStateField.css?raw";
import source from "./TriStateField.tsx?raw";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const radios = (markup: string) => markup.match(/<input [^>]*>/g) ?? [];
const options = (markup: string) => markup.match(/<label class="bu-tristate__option[^"]*">.*?<\/label>/g) ?? [];

describe("TriStateField", () => {
  it("groups three radio buttons named after the field in a fieldset whose legend is the label", () => {
    const markup = html(<TriStateField name="wifi" label="Wi-Fi" value="yes" />);
    expect(markup).toMatch(/^<fieldset class="bu-tristate"><legend class="bu-tristate__legend">/);
    expect(markup).toContain(">Wi-Fi<");
    const inputs = radios(markup);
    expect(inputs).toHaveLength(3);
    for (const input of inputs) {
      expect(input).toContain('type="radio"');
      expect(input).toContain('name="wifi"');
    }
  });

  it("sends yes, no or unknown, the same values the place data uses", () => {
    expect(radios(html(<TriStateField name="wifi" label="Wi-Fi" value={null} />)).map((i) => i.match(/value="(\w+)"/)![1])).toEqual([
      ...AMENITY_AVAILABILITIES,
    ]);
  });

  it("starts with the given value chosen", () => {
    const chosen = radios(html(<TriStateField name="wifi" label="Wi-Fi" value="no" />)).filter((i) => i.includes('checked=""'));
    expect(chosen).toHaveLength(1);
    expect(chosen[0]).toContain('value="no"');
  });

  it("chooses nothing when the value is null, so undecided is not confused with unknown", () => {
    expect(radios(html(<TriStateField name="wifi" label="Wi-Fi" value={null} />)).some((i) => i.includes("checked"))).toBe(false);
  });

  it("marks yes, no and unknown with different signs and words, so no and unknown never look alike", () => {
    const [yes, no, unknown] = options(html(<TriStateField name="wifi" label="Wi-Fi" value={null} />));
    expect(yes).toMatch(/is-yes.*bu-tristate__mark.*ある/);
    expect(no).toMatch(/is-no.*bu-tristate__mark.*ない/);
    expect(unknown).toMatch(/is-unknown.*<span class="bu-tristate__mark" aria-hidden="true">\?<\/span>.*不明/);
    expect(css).toMatch(/\.bu-tristate__option\.is-unknown \{[^}]*border-style: dashed/);
  });

  it("lets the caller rename the three choices", () => {
    expect(html(<TriStateField name="food" label="飲食" value="yes" labels={{ yes: "可", no: "不可", unknown: "不明" }} />)).toContain(">可<");
  });

  it("puts required on every radio, so the browser asks for a choice without JavaScript", () => {
    const inputs = radios(html(<TriStateField name="wifi" label="Wi-Fi" value={null} required />));
    expect(inputs.every((i) => i.includes('required=""'))).toBe(true);
    expect(html(<TriStateField name="wifi" label="Wi-Fi" value={null} required />)).toContain('<span class="bu-tristate__required">必須</span>');
  });

  it("links the description and the error to the group", () => {
    const markup = html(<TriStateField name="wifi" label="Wi-Fi" value={null} description="館内の無料Wi-Fi" error="選んでください" />);
    expect(markup).toMatch(/^<fieldset class="bu-tristate is-invalid" aria-describedby="tristate-wifi-error tristate-wifi-description">/);
    expect(markup).toContain('<p id="tristate-wifi-description" class="bu-tristate__description">館内の無料Wi-Fi</p>');
  });

  it("shows where the current value came from next to the label", () => {
    expect(html(<TriStateField name="wifi" label="Wi-Fi" value="yes" source="ai" />)).toContain("bu-prov--ai");
  });

  it("is a server component, since the radios keep their own state", () => {
    expect(source).not.toContain('"use client"');
  });
});
