import { describe, expect, it } from "vitest";
import { isCounted, visitCountResponse } from "./visit-count";

const cookieOf = (response: Response) => response.headers.get("set-cookie") ?? "";

describe("leaving a browser out of the visit count", () => {
  it("counts every browser that has not asked to be left out, automated ones included, so only the operator's own visits and those of the agents it directs go missing", () => {
    expect(isCounted("")).toBe(true);
    expect(isCounted("theme=dark; _ga=GA1.1.1.1")).toBe(true);
  });

  it("reads the mark wherever it stands among the cookies", () => {
    expect(isCounted("visit_count=off")).toBe(false);
    expect(isCounted("a=1; visit_count=off; b=2")).toBe(false);
  });

  it("does not take a cookie with a similar name or value for the mark", () => {
    expect(isCounted("my_visit_count=off")).toBe(true);
    expect(isCounted("visit_count=offline")).toBe(true);
    expect(isCounted("visit_count=on")).toBe(true);
  });

  it("sets the mark from the server and not from a script, since Safari deletes what a script stored after 7 days without a tap on the site", () => {
    expect(cookieOf(visitCountResponse("off", null))).toBe("visit_count=off; Path=/; Max-Age=34560000; SameSite=Lax; Secure");
  });

  it("lasts 400 days, the longest Chrome keeps a cookie, and leaves the mark readable by the tag, so it is not HttpOnly", () => {
    const cookie = cookieOf(visitCountResponse("off", null));
    expect(cookie).toContain(`Max-Age=${400 * 24 * 60 * 60}`);
    expect(cookie).not.toContain("HttpOnly");
  });

  it("removes the mark at once when the browser asks to be counted again", () => {
    expect(cookieOf(visitCountResponse("on", null))).toBe("visit_count=; Path=/; Max-Age=0; SameSite=Lax; Secure");
  });

  it("goes on to the page that shows the state, so a person sees that it worked", () => {
    const response = visitCountResponse("off", null);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/count");
  });

  it("goes on to the page named in the address, so an agent can mark its browser and open the page it checks with one address and has no separate step to forget", () => {
    expect(visitCountResponse("off", "/facilities?category=library").headers.get("location")).toBe("/facilities?category=library");
    expect(visitCountResponse("off", "/").headers.get("location")).toBe("/");
  });

  it("never sends anyone to another site, since the repository is public and the address could be put in a link that borrows this site's name", () => {
    for (const to of ["https://example.com/", "//example.com", "/\\example.com", "/.//example.com", "\\\\example.com", "javascript:alert(1)", "facilities", "", "/\t/example.com"]) {
      expect(visitCountResponse("off", to).headers.get("location"), to).toBe("/count");
    }
  });

  it("is neither stored by a cache nor listed in search results", () => {
    const { headers } = visitCountResponse("off", null);
    expect(headers.get("cache-control")).toBe("no-store");
    expect(headers.get("x-robots-tag")).toBe("noindex");
  });
});
