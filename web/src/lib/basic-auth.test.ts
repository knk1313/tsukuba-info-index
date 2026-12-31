import { describe, expect, it } from "vitest";
import { basicAuthConfig, isAuthorized } from "./basic-auth";

const config = { user: "visitor", password: "p@ss:word" };
const header = (value: string) => `Basic ${btoa(value)}`;

describe("basic auth", () => {
  it("is off unless both a user and a password are set", () => {
    expect(basicAuthConfig({})).toBeNull();
    expect(basicAuthConfig({ BASIC_AUTH_USER: "a" })).toBeNull();
    expect(basicAuthConfig({ BASIC_AUTH_USER: "", BASIC_AUTH_PASSWORD: "" })).toBeNull();
    expect(basicAuthConfig({ BASIC_AUTH_USER: "a", BASIC_AUTH_PASSWORD: "" })).toBeNull();
    expect(basicAuthConfig({ BASIC_AUTH_USER: "a", BASIC_AUTH_PASSWORD: "b" })).toEqual({ user: "a", password: "b" });
  });

  it("accepts the right credentials, including a colon inside the password", () => {
    expect(isAuthorized(header("visitor:p@ss:word"), config)).toBe(true);
  });

  it("rejects a wrong password, a wrong user, a missing header and broken encoding", () => {
    expect(isAuthorized(header("visitor:nope"), config)).toBe(false);
    expect(isAuthorized(header("other:p@ss:word"), config)).toBe(false);
    expect(isAuthorized(null, config)).toBe(false);
    expect(isAuthorized("Basic %%%", config)).toBe(false);
    expect(isAuthorized("Bearer token", config)).toBe(false);
  });
});
