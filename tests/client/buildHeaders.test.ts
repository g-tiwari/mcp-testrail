import { describe, it, expect } from "vitest";
import { buildHeaders, buildAuthHeader } from "../../src/client.js";
import type { TestRailConfig } from "../../src/types.js";

function makeConfig(overrides: Partial<TestRailConfig> = {}): TestRailConfig {
  return {
    baseUrl: "https://example.testrail.io",
    email: "user@example.com",
    credential: "abc123",
    cookiePath: null,
    ...overrides,
  };
}

describe("buildAuthHeader", () => {
  it("returns Base64-encoded Basic auth header", () => {
    const header = buildAuthHeader(makeConfig());
    const decoded = Buffer.from(header.replace("Basic ", ""), "base64").toString();
    expect(decoded).toBe("user@example.com:abc123");
  });

  it("handles special characters in credentials", () => {
    const header = buildAuthHeader(makeConfig({ email: "a@b.com", credential: "p@$$w0rd!" }));
    const decoded = Buffer.from(header.replace("Basic ", ""), "base64").toString();
    expect(decoded).toBe("a@b.com:p@$$w0rd!");
  });
});

describe("buildHeaders", () => {
  it("always includes Content-Type: application/json", () => {
    const headers = buildHeaders(makeConfig());
    expect(headers["Content-Type"]).toBe("application/json");
  });

  it("includes Authorization when email and credential are set", () => {
    const headers = buildHeaders(makeConfig());
    expect(headers.Authorization).toMatch(/^Basic /);
  });

  it("omits Authorization when email is empty", () => {
    const headers = buildHeaders(makeConfig({ email: "" }));
    expect(headers.Authorization).toBeUndefined();
  });

  it("omits Authorization when credential is empty", () => {
    const headers = buildHeaders(makeConfig({ credential: "" }));
    expect(headers.Authorization).toBeUndefined();
  });
});
