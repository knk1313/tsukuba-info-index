import { describe, expect, it } from "vitest";
import { gaMeasurementId } from "./analytics";

describe("GA4 measurement ID", () => {
  it("returns the ID when it has the GA4 form G- followed by letters and digits", () => {
    expect(gaMeasurementId({ GA_MEASUREMENT_ID: "G-AB12CD34EF" })).toBe("G-AB12CD34EF");
  });

  it("ignores surrounding spaces pasted into the Vercel dashboard", () => {
    expect(gaMeasurementId({ GA_MEASUREMENT_ID: "  G-AB12CD34EF\n" })).toBe("G-AB12CD34EF");
  });

  it("returns undefined when the variable is unset or empty, so local and preview builds send nothing", () => {
    expect(gaMeasurementId({})).toBeUndefined();
    expect(gaMeasurementId({ GA_MEASUREMENT_ID: "" })).toBeUndefined();
  });

  it("rejects anything that is not a GA4 ID, since the value is written into an inline script", () => {
    for (const value of ["UA-12345-1", "g-ab12cd34ef", "G-", "G-AB12'</script>", "AB12CD34EF"]) {
      expect(gaMeasurementId({ GA_MEASUREMENT_ID: value })).toBeUndefined();
    }
  });
});
