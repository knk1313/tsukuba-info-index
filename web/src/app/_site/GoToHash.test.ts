import { afterEach, describe, expect, it, vi } from "vitest";
import { goToHash, placeLeft, startPlace } from "./GoToHash";

const place = () => ({ scrollIntoView: vi.fn() });

describe("going to the place in the address after the content has arrived", () => {
  it("brings the element with that id into view", () => {
    const day = place();
    const find = vi.fn(() => day);
    goToHash({ hash: "#d-2027-01-10", scrollY: 0 }, find);
    expect(find).toHaveBeenCalledWith("d-2027-01-10");
    expect(day.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("stays where the reader already is, when they scrolled while the page was loading", () => {
    const day = place();
    goToHash({ hash: "#d-2027-01-10", scrollY: 400 }, () => day);
    expect(day.scrollIntoView).not.toHaveBeenCalled();
  });

  it("does nothing without a place in the address, or when no element has it, such as a day that is over", () => {
    const find = vi.fn(() => null);
    goToHash({ hash: "", scrollY: 0 }, find);
    expect(find).not.toHaveBeenCalled();
    expect(() => goToHash({ hash: "#d-2026-12-31", scrollY: 0 }, find)).not.toThrow();
  });

  it("does not fail on an address that cannot be decoded", () => {
    const find = vi.fn(() => null);
    expect(() => goToHash({ hash: "#%E3", scrollY: 0 }, find)).not.toThrow();
    expect(find).toHaveBeenCalledWith("%E3");
  });
});

describe("coming back to a long list whose content arrives after the page has loaded", () => {
  const back = { type: "back_forward", documentPath: "/calendar", path: "/calendar" };

  it("finds where the reader left the page, when they come back to it or load it again", () => {
    expect(placeLeft(back, "9400")).toBe(9400);
    expect(placeLeft({ ...back, type: "reload" }, "9400")).toBe(9400);
  });

  it("starts anew when the page is opened from a link or an address, even if it was read before", () => {
    expect(placeLeft({ ...back, type: "navigate" }, "9400")).toBeNull();
  });

  it("starts anew when the page was reached inside the site after coming back to another page, since the browser still calls that a way back", () => {
    expect(placeLeft({ ...back, documentPath: "/" }, "9400")).toBeNull();
  });

  it("starts anew when nothing was kept, or what was kept is not a number", () => {
    expect(placeLeft(back, null)).toBeNull();
    expect(placeLeft(back, "")).toBeNull();
    expect(placeLeft(back, "abc")).toBeNull();
  });

  it("goes back there rather than to the day in the address, and also when the browser could go only as far as the short loading page reached", () => {
    const day = place();
    const scrollTo = vi.fn();
    startPlace({ left: 9400, hash: "#d-2027-01-20", scrollY: 170 }, () => day, scrollTo);
    expect(scrollTo).toHaveBeenCalledWith(0, 9400);
    expect(day.scrollIntoView).not.toHaveBeenCalled();
  });

  it("goes to the top too, when the reader left the page there", () => {
    const day = place();
    const scrollTo = vi.fn();
    startPlace({ left: 0, hash: "#d-2027-01-20", scrollY: 0 }, () => day, scrollTo);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(day.scrollIntoView).not.toHaveBeenCalled();
  });

  it("goes to the day in the address when there is no place to go back to", () => {
    const day = place();
    const scrollTo = vi.fn();
    startPlace({ left: null, hash: "#d-2027-01-20", scrollY: 0 }, () => day, scrollTo);
    expect(day.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe("the part that runs in the browser", () => {
  const openPage = async ({ type, kept, blocked = false }: { type: string; kept: Record<string, string>; blocked?: boolean }) => {
    vi.resetModules();
    let effect: () => (() => void) | void = () => undefined;
    vi.doMock("react", () => ({ useEffect: (run: typeof effect) => (effect = run) }));
    const listeners = new Map<string, () => void>();
    const window = {
      location: { hash: "#d-2027-01-20", pathname: "/calendar", search: "" },
      scrollY: 170,
      scrollTo: vi.fn(),
      get sessionStorage() {
        if (blocked) throw new Error("blocked");
        return { getItem: (key: string) => kept[key] ?? null, setItem: (key: string, value: string) => void (kept[key] = value) };
      },
      addEventListener: (name: string, run: () => void) => void listeners.set(name, run),
      removeEventListener: (name: string) => void listeners.delete(name),
    };
    vi.stubGlobal("window", window);
    vi.stubGlobal("document", { getElementById: () => null });
    vi.stubGlobal("performance", { getEntriesByType: () => [{ type, name: "https://example.org/calendar#d-2027-01-20" }] });
    const { GoToHash } = await import("./GoToHash");
    GoToHash();
    const stop = effect();
    return { window, listeners, stop };
  };

  afterEach(() => {
    vi.doUnmock("react");
    vi.unstubAllGlobals();
  });

  it("keeps the place when the reader leaves and goes there when they come back, for each page apart", async () => {
    const kept: Record<string, string> = { "place:/facilities/all": "50" };
    const first = await openPage({ type: "navigate", kept });
    first.window.scrollY = 9400;
    first.listeners.get("pagehide")?.();
    expect(first.window.scrollTo).not.toHaveBeenCalled();
    const again = await openPage({ type: "back_forward", kept });
    expect(again.window.scrollTo).toHaveBeenCalledWith(0, 9400);
    expect(kept["place:/facilities/all"]).toBe("50");
  });

  it("stops listening when the page is taken away", async () => {
    const { listeners, stop } = await openPage({ type: "navigate", kept: {} });
    expect(listeners.has("pagehide")).toBe(true);
    stop?.();
    expect(listeners.has("pagehide")).toBe(false);
  });

  it("does not fail in a browser that does not let the site keep anything", async () => {
    const { window, listeners } = await openPage({ type: "back_forward", kept: {}, blocked: true });
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(() => listeners.get("pagehide")?.()).not.toThrow();
  });
});
