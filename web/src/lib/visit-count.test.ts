import { describe, expect, it } from "vitest";
import { isCounted, visitCountResponse } from "./visit-count";

const open = (to?: string, site: string | null = "none") => {
  const address = `https://example.org/count/off${to === undefined ? "" : `?to=${encodeURIComponent(to)}`}`;
  return new Request(address, site ? { headers: { "sec-fetch-site": site } } : undefined);
};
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
    expect(cookieOf(visitCountResponse("off", open()))).toBe("visit_count=off; Path=/; Max-Age=34560000; SameSite=Lax; Secure");
  });

  it("lasts 400 days, the longest Chrome keeps a cookie, and leaves the mark readable by the tag, so it is not HttpOnly", () => {
    const cookie = cookieOf(visitCountResponse("off", open()));
    expect(cookie).toContain(`Max-Age=${400 * 24 * 60 * 60}`);
    expect(cookie).not.toContain("HttpOnly");
  });

  it("removes the mark at once when the browser asks to be counted again", () => {
    expect(cookieOf(visitCountResponse("on", open()))).toBe("visit_count=; Path=/; Max-Age=0; SameSite=Lax; Secure");
  });

  it("goes on to the page that shows the state, so a person sees that it worked", () => {
    const response = visitCountResponse("off", open());
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/count");
  });

  it("goes on to the page named in the address, so an agent can mark its browser and open the page it checks with one address and has no separate step to forget", () => {
    expect(visitCountResponse("off", open("/facilities?category=library")).headers.get("location")).toBe("/facilities?category=library");
    expect(visitCountResponse("off", open("/")).headers.get("location")).toBe("/");
  });

  it("keeps a page address with several conditions whole even when it is not encoded, since an agent that types it would otherwise check the wrong list without an error, and does so too after Next.js has encoded the first condition on the way in", () => {
    for (const address of [
      "https://example.org/count/off?to=/facilities?category=library&city=yokohama-naka",
      "https://example.org/count/off?to=%2Ffacilities%3Fcategory%3Dlibrary&city=yokohama-naka",
      "https://example.org/count/off?to=%2Ffacilities%3Fcategory%3Dlibrary%26city%3Dyokohama-naka",
    ]) {
      expect(visitCountResponse("off", new Request(address)).headers.get("location"), address).toBe("/facilities?category=library&city=yokohama-naka");
    }
  });

  it("does not mark a visitor who follows a link on another site, since such a link would drop ordinary visitors from the count unnoticed, and shows the page with the choice instead", () => {
    for (const site of ["cross-site", "same-site"]) {
      const response = visitCountResponse("off", open("/events", site));
      expect(response.headers.get("set-cookie"), site).toBeNull();
      expect(response.headers.get("location"), site).toBe("/count");
    }
  });

  it("marks the browser when the address is typed, bookmarked or opened from an app, when the link on the page itself is followed, and in an old browser that does not say where the visit came from", () => {
    for (const site of ["none", "same-origin", null]) {
      expect(cookieOf(visitCountResponse("off", open("/events", site))), String(site)).toMatch(/^visit_count=off;/);
    }
  });

  it("never sends anyone to another site, since the repository is public and the address could be put in a link that borrows this site's name", () => {
    for (const to of ["https://example.com/", "//example.com", "/\\example.com", "/.//example.com", "\\\\example.com", "javascript:alert(1)", "facilities", "", "/\t/example.com"]) {
      expect(visitCountResponse("off", open(to)).headers.get("location"), to).toBe("/count");
    }
  });

  it("is neither stored by a cache nor listed in search results", () => {
    const { headers } = visitCountResponse("off", open());
    expect(headers.get("cache-control")).toBe("no-store");
    expect(headers.get("x-robots-tag")).toBe("noindex");
  });
});
