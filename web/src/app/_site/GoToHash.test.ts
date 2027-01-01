import { describe, expect, it, vi } from "vitest";
import { goToHash } from "./GoToHash";

const place = () => ({ scrollIntoView: vi.fn() });

describe("going to the place in the address after the content has arrived", () => {
  it("brings the element with that id into view", () => {
    const day = place();
    const find = vi.fn(() => day);
    goToHash({ hash: "#d-2027-01-10", scrollY: 0 }, find);
    expect(find).toHaveBeenCalledWith("d-2027-01-10");
    expect(day.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("stays where the reader already is, when they scrolled while the page was loading or came back to it", () => {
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
