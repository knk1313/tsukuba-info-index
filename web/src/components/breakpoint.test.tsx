import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BREAKPOINTS, DEFAULT_BREAKPOINT } from ".";
import { BreakpointStyle, resolveBreakpoint } from "./breakpoint";

describe("breakpoint", () => {
  it("offers 480, 640, 768, 960 and 1024 px and defaults to 640, the width the components were fixed at before the choice existed", () => {
    expect(BREAKPOINTS).toEqual([480, 640, 768, 960, 1024]);
    expect(DEFAULT_BREAKPOINT).toBe(640);
  });

  it("keeps an offered width and falls back to 640 for anything else that slips past the type, such as 700, 0, NaN or undefined", () => {
    for (const px of BREAKPOINTS) expect(resolveBreakpoint(px)).toBe(px);
    for (const bad of [700, 0, -960, Number.NaN, 960.5, undefined]) expect(resolveBreakpoint(bad as never), String(bad)).toBe(640);
  });

  it("writes nothing for 640, whose rules already live in each component's style sheet", () => {
    expect(renderToStaticMarkup(<BreakpointStyle name="bu-x" px={640} rules={(s) => `${s}{color:red}`} />)).toBe("");
  });

  it("writes one hoisted style per component and width, with the rules scoped to the component class doubled with the width class so they outrank the base rules whatever order the sheets load in", () => {
    const one = <BreakpointStyle name="bu-x" px={960} rules={(s) => `${s} p{color:red}`} />;
    const markup = renderToStaticMarkup(
      <>
        {one}
        {one}
      </>,
    );
    expect(markup).toBe('<style data-precedence="default" data-href="bu-x-bp-960">@media (max-width:960px){.bu-x.bu-x--bp-960 p{color:red}}</style>');
  });
});
