import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => undefined }) }));

const { isAdminClaims } = await import("./session");

describe("admin claims", () => {
  it("accepts only the admin role set in app metadata by the server", () => {
    expect(isAdminClaims({ app_metadata: { role: "admin" } })).toBe(true);
  });

  it("ignores a role the user could write into their own user metadata", () => {
    expect(isAdminClaims({ user_metadata: { role: "admin" }, app_metadata: {} })).toBe(false);
  });

  it("rejects missing claims", () => {
    expect(isAdminClaims(null)).toBe(false);
  });
});
